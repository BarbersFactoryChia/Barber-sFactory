-- =====================================================================
-- Tablero de horas libres: lo primero que ve el cliente en /reservar.
--
-- La reserva empieza por la hora, no por el servicio: por cada barbero y
-- día, los inicios donde cabe al menos el servicio más corto que ese
-- barbero ofrece ese día, y cuántos minutos libres hay desde cada inicio
-- (hastaMin). Con eso la página solo ofrece los servicios que alcanzan.
-- Es la misma regla de reserva_horas_libres: la cita ocupa
-- [inicio, fin + margen), no se cruza con bloqueos, cabe en la franja del
-- horario y respeta la antelación y los días máximos. reserva_crear vuelve
-- a validar todo con la duración real de lo pedido.
-- =====================================================================

create or replace function privado.reserva_tablero_libres(
  p_negocio uuid,
  p_barberos uuid[],
  p_desde date,
  p_hasta date
)
returns table (barbero_id uuid, fecha date, inicio timestamptz, hasta_min integer)
language sql
stable
set search_path = ''
as $$
  with neg as (
    select n.zona_horaria as tz, n.reserva_antelacion_min, n.reserva_dias_max, n.reserva_margen_min,
           n.reserva_intervalo_min, (now() at time zone n.zona_horaria)::date as hoy
    from public.negocios n
    where n.id = p_negocio
  ),
  dias as (
    select d::date as fecha
    from neg
    cross join lateral generate_series(greatest(p_desde, neg.hoy)::timestamp,
                                       least(p_hasta, neg.hoy + neg.reserva_dias_max - 1)::timestamp,
                                       interval '1 day') as d
  ),
  -- El servicio más corto que cada barbero ofrece ese día (cuenta la temporada).
  minimo as (
    select b.id as barbero_id, d.fecha, min(x.duracion_min)::integer as duracion_min
    from public.barberos b
    cross join dias d
    join public.servicios s on s.negocio_id = p_negocio and s.activo and s.visible_en_reservas
    cross join lateral privado.servicio_en_fecha(s.id, b.id, d.fecha) as x
    where b.negocio_id = p_negocio and b.id = any (p_barberos) and x.ofrecido
    group by b.id, d.fecha
  ),
  candidatos as (
    select m.barbero_id, m.fecha, m.duracion_min, c.inicio,
           ((m.fecha + h.hora_fin) at time zone neg.tz) as fin_franja
    from minimo m
    cross join neg
    join public.horarios_barbero h
      on h.barbero_id = m.barbero_id and h.dia_semana = extract(dow from m.fecha)::integer
    cross join lateral generate_series(
      (m.fecha + h.hora_inicio) at time zone neg.tz,
      ((m.fecha + h.hora_fin) at time zone neg.tz) - make_interval(mins => m.duracion_min),
      make_interval(mins => neg.reserva_intervalo_min)
    ) as c(inicio)
  ),
  libres as (
    select c.*
    from candidatos c
    cross join neg
    where c.inicio >= now() + make_interval(mins => neg.reserva_antelacion_min)
      and not exists (
        select 1 from public.citas ci
        where ci.barbero_id = c.barbero_id
          and ci.estado in ('reservada', 'en_curso')
          and ci.ocupa && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min + neg.reserva_margen_min), '[)')
      )
      and not exists (
        select 1 from public.bloqueos bl
        where bl.negocio_id = p_negocio
          and (bl.barbero_id is null or bl.barbero_id = c.barbero_id)
          and tstzrange(bl.inicio, bl.fin, '[)') && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min), '[)')
      )
  )
  -- Minutos libres desde el inicio: hasta el fin de la franja, la próxima
  -- cita (dejando el margen) o el próximo bloqueo, lo que llegue primero.
  -- least() ignora los null de cuando no hay cita o bloqueo después.
  select l.barbero_id, l.fecha, l.inicio,
         max(floor(extract(epoch from least(
           l.fin_franja,
           (select min(lower(ci.ocupa)) from public.citas ci
             where ci.barbero_id = l.barbero_id
               and ci.estado in ('reservada', 'en_curso')
               and lower(ci.ocupa) >= l.inicio) - make_interval(mins => neg.reserva_margen_min),
           (select min(bl.inicio) from public.bloqueos bl
             where bl.negocio_id = p_negocio
               and (bl.barbero_id is null or bl.barbero_id = l.barbero_id)
               and bl.inicio >= l.inicio)
         ) - l.inicio) / 60))::integer as hasta_min
  from libres l
  cross join neg
  group by l.barbero_id, l.fecha, l.inicio
$$;

-- p: { negocioId?, ipHash, barbero: slug | null, fecha: 'AAAA-MM-DD' | null }
-- Devuelve los días de la ventana (con o sin horas), el día elegido (o el
-- primero con horas) y por barbero: sus horas ese día con hastaMin, su
-- próxima hora en un día posterior y sus servicios ese día con precio y
-- duración propios. Sin datos de clientes.
create or replace function public.reserva_tablero(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := p ->> 'ipHash';
  v_negocio uuid;
  v_barberos uuid[];
  v_tz text;
  v_hoy date;
  v_dias integer;
begin
  if not privado.es_hash(v_ip) then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('reserva:horas:' || v_ip, 120, 600) then
    return privado.reserva_error('demasiados_intentos');
  end if;

  v_negocio := privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid);
  v_barberos := privado.reserva_barberos(v_negocio, nullif(p ->> 'barbero', ''));
  if cardinality(v_barberos) = 0 then
    return privado.reserva_error('barbero_no_disponible');
  end if;

  select n.zona_horaria, (now() at time zone n.zona_horaria)::date, n.reserva_dias_max
    into v_tz, v_hoy, v_dias
    from public.negocios n
   where n.id = v_negocio;

  return (
    with l as (
      select * from privado.reserva_tablero_libres(v_negocio, v_barberos, v_hoy, v_hoy + v_dias - 1)
    ),
    dias as (
      select d::date as fecha, exists (select 1 from l where l.fecha = d::date) as libre
      from generate_series(v_hoy::timestamp, (v_hoy + v_dias - 1)::timestamp, interval '1 day') as d
    ),
    elegida as (
      select coalesce(
        (select d.fecha from dias d where d.fecha = privado.a_fecha(p ->> 'fecha')),
        (select min(l.fecha) from l),
        v_hoy
      ) as fecha
    )
    select jsonb_build_object(
      'ok', true,
      'fecha', e.fecha,
      'dias', coalesce((select jsonb_agg(jsonb_build_object('fecha', d.fecha, 'libre', d.libre) order by d.fecha)
                          from dias d), '[]'::jsonb),
      'barberos', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'slug', b.slug,
                 'nombre', b.nombre,
                 'horas', coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'inicio', l.inicio,
                            'hora', to_char(l.inicio at time zone v_tz, 'HH24:MI'),
                            'hastaMin', l.hasta_min) order by l.inicio)
                   from l
                   where l.barbero_id = b.id and l.fecha = e.fecha), '[]'::jsonb),
                 'proxima', (select min(l.inicio) from l where l.barbero_id = b.id and l.fecha > e.fecha),
                 'servicios', coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'id', s.id,
                            'precio', x.precio,
                            'duracionMin', x.duracion_min) order by s.orden, s.nombre, s.id)
                   from public.servicios s
                   cross join lateral privado.servicio_en_fecha(s.id, b.id, e.fecha) as x
                   where s.negocio_id = v_negocio and s.activo and s.visible_en_reservas and x.ofrecido), '[]'::jsonb)
               ) order by b.orden, b.nombre, b.id)
        from public.barberos b
        where b.id = any (v_barberos)), '[]'::jsonb)
    )
    from elegida e
  );
end
$$;

-- Permisos: solo el servidor.
revoke all on function
  public.reserva_tablero(jsonb),
  privado.reserva_tablero_libres(uuid, uuid[], date, date)
from public, anon, authenticated;

grant execute on function
  public.reserva_tablero(jsonb),
  privado.reserva_tablero_libres(uuid, uuid[], date, date)
to service_role;
