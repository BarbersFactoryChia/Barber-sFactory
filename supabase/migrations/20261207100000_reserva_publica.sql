-- =====================================================================
-- Barber's Factory · 09 · Reserva pública.
--
-- El navegador nunca llama estas funciones: las llama el servidor de la
-- aplicación con la llave secreta (service_role) después de validar el
-- formulario y el campo trampa. Aquí se hacen cumplir las reglas que no
-- pueden depender de la pantalla:
--   * solo se ofrecen y se aceptan horas dentro del horario del barbero,
--     sin cruzarse con citas ni bloqueos, con la antelación mínima y hasta
--     el máximo de días; la temporada decide precio y servicios del día;
--   * la cita se crea en una transacción que bloquea a los barberos, y la
--     restricción de exclusión de citas impide dos citas a la vez aunque
--     dos personas confirmen en el mismo instante;
--   * límite de peticiones por IP y por teléfono (los dos llegan en hash
--     desde el servidor) y de citas activas por teléfono;
--   * el cliente existente se reconoce en silencio (mismo teléfono y mismo
--     nombre); a quien reserva nunca se le devuelven datos de otros;
--   * el enlace para cancelar o mover se guarda solo como hash y es de un
--     solo uso: cancelar lo anula y mover entrega uno nuevo.
--
-- Los errores esperados (hora tomada, límite, plazo vencido) se devuelven
-- como {"ok": false, "error": "..."} en lugar de lanzarse, para que el
-- conteo de los límites de peticiones quede guardado.
--
-- Corren con los permisos de quien las llama (security invoker), igual que
-- el importador.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------

-- El negocio de la reserva: el indicado o, si no se indica, el único.
create or replace function privado.negocio_publico(p_negocio uuid)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_cuantos integer;
  v_id uuid;
begin
  if p_negocio is not null then
    if not exists (select 1 from public.negocios where id = p_negocio) then
      raise exception 'El negocio indicado no existe.' using errcode = 'P0001';
    end if;
    return p_negocio;
  end if;
  select count(*), (array_agg(id))[1] into v_cuantos, v_id from public.negocios;
  if v_cuantos <> 1 then
    raise exception 'Hay % negocios: indica cuál recibe las reservas.', v_cuantos using errcode = 'P0001';
  end if;
  return v_id;
end
$$;

-- Texto a fecha o a instante; null si no es válido (en lugar de un error).
create or replace function privado.a_fecha(p_texto text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_texto is null or p_texto !~ '^\d{4}-\d{2}-\d{2}$' then
    return null;
  end if;
  return p_texto::date;
exception when others then
  return null;
end
$$;

create or replace function privado.a_instante(p_texto text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  -- Siempre con zona: "2026-12-10T15:30:00-05:00" o "...Z".
  if p_texto is null or p_texto !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$' then
    return null;
  end if;
  return p_texto::timestamptz;
exception when others then
  return null;
end
$$;

-- Hash de 256 bits en hexadecimal (token, IP o teléfono).
create or replace function privado.es_hash(p_texto text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_texto ~ '^[0-9a-f]{64}$', false)
$$;

create or replace function privado.reserva_error(p_codigo text, p_extra jsonb default '{}'::jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('ok', false, 'error', p_codigo) || coalesce(p_extra, '{}'::jsonb)
$$;

-- Servicios pedidos: de 1 a 5, del negocio, activos y visibles en la
-- reserva. Devuelve los ids sin repetir y en el orden pedido, o null.
create or replace function privado.reserva_servicios_validos(p_negocio uuid, p_servicios jsonb)
returns uuid[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_servicios is null or jsonb_typeof(p_servicios) <> 'array'
     or jsonb_array_length(p_servicios) not between 1 and 5 then
    return null;
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_servicios) x
    where jsonb_typeof(x) <> 'string'
       or (x #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    return null;
  end if;
  select array_agg(t.id order by t.n) into v_ids
  from (
    select (e.x #>> '{}')::uuid as id, min(e.n) as n
    from jsonb_array_elements(p_servicios) with ordinality as e(x, n)
    group by 1
  ) t;
  if (select count(*) from public.servicios s
       where s.id = any (v_ids) and s.negocio_id = p_negocio and s.activo and s.visible_en_reservas)
     <> cardinality(v_ids) then
    return null;
  end if;
  return v_ids;
end
$$;

-- Barberos que reciben reservas en línea: uno (por su dirección) o todos.
-- Activos, que aceptan reservas y con horario.
create or replace function privado.reserva_barberos(p_negocio uuid, p_slug text)
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(b.id order by b.orden, b.nombre, b.id), '{}')
  from public.barberos b
  where b.negocio_id = p_negocio
    and b.activo
    and b.acepta_reservas
    and exists (select 1 from public.horarios_barbero h where h.barbero_id = b.id)
    and (p_slug is null or b.slug = p_slug)
$$;

-- ---------------------------------------------------------------------
-- Disponibilidad
-- ---------------------------------------------------------------------

-- Horas libres: por barbero y día, los inicios donde caben los servicios
-- pedidos (con la duración de ese barbero ese día) dentro de su horario,
-- sin cruzarse con citas activas ni con bloqueos, desde la antelación
-- mínima y hasta el máximo de días. Es la misma regla de la restricción de
-- exclusión de citas: cada cita ocupa [inicio, fin + margen).
create or replace function privado.reserva_horas_libres(
  p_negocio uuid,
  p_barberos uuid[],
  p_servicios uuid[],
  p_desde date,
  p_hasta date,
  p_ignorar_cita uuid default null
)
returns table (barbero_id uuid, fecha date, inicio timestamptz, duracion_min integer, precio bigint)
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
  -- Precio y duración de lo pedido, por barbero y día (cuenta la temporada).
  oferta as (
    select b.id as barbero_id, d.fecha,
           sum(x.precio)::bigint as precio,
           sum(x.duracion_min)::integer as duracion_min,
           bool_and(x.ofrecido) as ofrecido,
           count(*) as servicios
    from public.barberos b
    cross join dias d
    cross join lateral unnest(p_servicios) as s(id)
    cross join lateral privado.servicio_en_fecha(s.id, b.id, d.fecha) as x
    where b.negocio_id = p_negocio and b.id = any (p_barberos)
    group by b.id, d.fecha
  ),
  candidatos as (
    select o.barbero_id, o.fecha, o.precio, o.duracion_min, c.inicio
    from oferta o
    cross join neg
    join public.horarios_barbero h
      on h.barbero_id = o.barbero_id and h.dia_semana = extract(dow from o.fecha)::integer
    cross join lateral generate_series(
      (o.fecha + h.hora_inicio) at time zone neg.tz,
      ((o.fecha + h.hora_fin) at time zone neg.tz) - make_interval(mins => o.duracion_min),
      make_interval(mins => neg.reserva_intervalo_min)
    ) as c(inicio)
    where o.ofrecido
      and o.servicios = cardinality(p_servicios)
      and o.duracion_min <= 600
  )
  select c.barbero_id, c.fecha, c.inicio, c.duracion_min, c.precio
  from candidatos c
  cross join neg
  where c.inicio >= now() + make_interval(mins => neg.reserva_antelacion_min)
    and not exists (
      select 1 from public.citas ci
      where ci.barbero_id = c.barbero_id
        and ci.estado in ('reservada', 'en_curso')
        and ci.id is distinct from p_ignorar_cita
        and ci.ocupa && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min + neg.reserva_margen_min), '[)')
    )
    and not exists (
      select 1 from public.bloqueos bl
      where bl.negocio_id = p_negocio
        and (bl.barbero_id is null or bl.barbero_id = c.barbero_id)
        and tstzrange(bl.inicio, bl.fin, '[)') && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min), '[)')
    )
$$;

-- Una opción por hora: si a esa hora hay varios barberos libres, queda el
-- que tiene menos citas ese día ("el primero disponible") y, en empate, el
-- primero en el orden del negocio. Lo que se muestra es lo que se reserva.
create or replace function privado.reserva_opciones(
  p_negocio uuid,
  p_barberos uuid[],
  p_servicios uuid[],
  p_desde date,
  p_hasta date,
  p_ignorar_cita uuid default null
)
returns table (fecha date, inicio timestamptz, barbero_id uuid, precio bigint, duracion_min integer)
language sql
stable
set search_path = ''
as $$
  with neg as (select n.zona_horaria as tz from public.negocios n where n.id = p_negocio),
  carga as (
    select c.barbero_id, (c.inicio at time zone neg.tz)::date as fecha, count(*) as citas
    from public.citas c
    cross join neg
    where c.barbero_id = any (p_barberos)
      and c.estado in ('reservada', 'en_curso', 'completada')
      and c.id is distinct from p_ignorar_cita
      and c.inicio >= (p_desde::timestamp at time zone neg.tz)
      and c.inicio < ((p_hasta + 1)::timestamp at time zone neg.tz)
    group by 1, 2
  )
  select distinct on (l.inicio) l.fecha, l.inicio, l.barbero_id, l.precio, l.duracion_min
  from privado.reserva_horas_libres(p_negocio, p_barberos, p_servicios, p_desde, p_hasta, p_ignorar_cita) l
  join public.barberos b on b.id = l.barbero_id
  left join carga k on k.barbero_id = l.barbero_id and k.fecha = l.fecha
  order by l.inicio, coalesce(k.citas, 0), b.orden, b.nombre, b.id
$$;

-- La opción de una hora exacta (vacía si ya no está libre).
create or replace function privado.reserva_elegir(
  p_negocio uuid,
  p_barberos uuid[],
  p_servicios uuid[],
  p_inicio timestamptz,
  p_ignorar_cita uuid default null
)
returns table (barbero_id uuid, precio bigint, duracion_min integer)
language sql
stable
set search_path = ''
as $$
  select o.barbero_id, o.precio, o.duracion_min
  from public.negocios n
  cross join lateral privado.reserva_opciones(
    p_negocio, p_barberos, p_servicios,
    (p_inicio at time zone n.zona_horaria)::date,
    (p_inicio at time zone n.zona_horaria)::date,
    p_ignorar_cita
  ) o
  where n.id = p_negocio and o.inicio = p_inicio
$$;

-- Días de la ventana (con o sin horas libres) y las horas de un día. Si
-- el día pedido no está en la ventana, el primero con horas libres.
create or replace function privado.reserva_disponibilidad(
  p_negocio uuid,
  p_barberos uuid[],
  p_servicios uuid[],
  p_fecha date,
  p_ignorar_cita uuid default null
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with neg as (
    select n.zona_horaria as tz, (now() at time zone n.zona_horaria)::date as hoy, n.reserva_dias_max
    from public.negocios n
    where n.id = p_negocio
  ),
  op as (
    select o.*
    from neg
    cross join lateral privado.reserva_opciones(
      p_negocio, p_barberos, p_servicios, neg.hoy, neg.hoy + neg.reserva_dias_max - 1, p_ignorar_cita
    ) o
  ),
  dias as (
    select d::date as fecha, exists (select 1 from op where op.fecha = d::date) as libre
    from neg
    cross join lateral generate_series(neg.hoy::timestamp, (neg.hoy + neg.reserva_dias_max - 1)::timestamp,
                                       interval '1 day') as d
  ),
  elegida as (
    select coalesce(
      (select d.fecha from dias d where d.fecha = p_fecha),
      (select min(op.fecha) from op),
      (select neg.hoy from neg)
    ) as fecha
  )
  select jsonb_build_object(
    'fecha', e.fecha,
    'dias', coalesce((select jsonb_agg(jsonb_build_object('fecha', d.fecha, 'libre', d.libre) order by d.fecha)
                        from dias d), '[]'::jsonb),
    'horas', coalesce((select jsonb_agg(jsonb_build_object(
                                 'inicio', op.inicio,
                                 'hora', to_char(op.inicio at time zone neg.tz, 'HH24:MI'),
                                 'precio', op.precio,
                                 'duracionMin', op.duracion_min) order by op.inicio)
                         from op cross join neg
                        where op.fecha = e.fecha), '[]'::jsonb)
  )
  from elegida e
$$;

-- Lo que ve quien tiene el enlace de su cita. Sin datos del cliente.
create or replace function privado.reserva_resumen(p_cita uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'inicio', c.inicio,
    'fin', c.inicio + make_interval(mins => c.duracion_min),
    'duracionMin', c.duracion_min,
    'estado', c.estado,
    'barbero', jsonb_build_object('slug', b.slug, 'nombre', b.nombre),
    'servicios', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'precio', cs.precio,
                                                   'duracionMin', cs.duracion_min)
                                order by cs.orden, s.nombre), '[]'::jsonb)
      from public.cita_servicios cs
      join public.servicios s on s.id = cs.servicio_id
      where cs.cita_id = c.id
    ),
    'total', (select coalesce(sum(cs.precio), 0) from public.cita_servicios cs where cs.cita_id = c.id),
    'cambiosHasta', c.inicio - make_interval(mins => n.reserva_limite_cambios_min),
    'puedeCambiar', c.estado = 'reservada' and now() <= c.inicio - make_interval(mins => n.reserva_limite_cambios_min)
  )
  from public.citas c
  join public.barberos b on b.id = c.barbero_id
  join public.negocios n on n.id = c.negocio_id
  where c.id = p_cita
$$;

-- Servicios de la cita con el precio y la duración de su barbero y su día.
create or replace function privado.reserva_guardar_servicios(p_cita uuid, p_servicios uuid[])
returns void
language sql
set search_path = ''
as $$
  delete from public.cita_servicios where cita_id = p_cita;
  insert into public.cita_servicios (negocio_id, cita_id, servicio_id, precio, duracion_min, orden)
  select c.negocio_id, c.id, s.id, x.precio, x.duracion_min, (s.n - 1)::smallint
  from public.citas c
  join public.negocios n on n.id = c.negocio_id
  cross join lateral unnest(p_servicios) with ordinality as s(id, n)
  cross join lateral privado.servicio_en_fecha(s.id, c.barbero_id, (c.inicio at time zone n.zona_horaria)::date) as x
  where c.id = p_cita;
$$;

-- ---------------------------------------------------------------------
-- 1. Catálogo: servicios y barberos que se pueden reservar.
--    p: { negocioId? }
-- ---------------------------------------------------------------------
-- Precio y duración pueden cambiar por barbero y por temporada: se dan
-- como rango ("desde") en la ventana de reserva. Un servicio que ningún
-- barbero ofrece en la ventana no aparece.
create or replace function public.reserva_catalogo(p jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with neg as (
    select n.id, n.nombre, n.reserva_antelacion_min, n.reserva_dias_max, n.reserva_limite_cambios_min,
           n.reserva_intervalo_min, (now() at time zone n.zona_horaria)::date as hoy
    from public.negocios n
    where n.id = privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid)
  ),
  dias as (
    select d::date as fecha
    from neg
    cross join lateral generate_series(neg.hoy::timestamp, (neg.hoy + neg.reserva_dias_max - 1)::timestamp,
                                       interval '1 day') as d
  ),
  barb as (
    select b.*
    from public.barberos b
    cross join neg
    where b.id = any (privado.reserva_barberos(neg.id, null))
  ),
  serv as (
    select s.*
    from public.servicios s
    cross join neg
    where s.negocio_id = neg.id and s.activo and s.visible_en_reservas
  ),
  grilla as (
    select b.id as barbero_id, s.id as servicio_id, x.precio, x.duracion_min, x.ofrecido
    from barb b
    cross join serv s
    cross join dias d
    cross join lateral privado.servicio_en_fecha(s.id, b.id, d.fecha) as x
  ),
  por_servicio as (
    select g.servicio_id,
           min(g.precio) filter (where g.ofrecido) as precio_desde,
           max(g.precio) filter (where g.ofrecido) as precio_hasta,
           min(g.duracion_min) filter (where g.ofrecido) as minutos_desde,
           max(g.duracion_min) filter (where g.ofrecido) as minutos_hasta
    from grilla g
    group by g.servicio_id
    having bool_or(g.ofrecido)
  )
  select jsonb_build_object(
    'ok', true,
    'negocio', jsonb_build_object('nombre', neg.nombre),
    'hoy', neg.hoy,
    'reglas', jsonb_build_object(
      'antelacionMin', neg.reserva_antelacion_min,
      'diasMax', neg.reserva_dias_max,
      'limiteCambiosMin', neg.reserva_limite_cambios_min,
      'intervaloMin', neg.reserva_intervalo_min
    ),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'nombre', s.nombre,
               'descripcion', s.descripcion,
               'precio', jsonb_build_object('desde', ps.precio_desde, 'hasta', ps.precio_hasta),
               'minutos', jsonb_build_object('desde', ps.minutos_desde, 'hasta', ps.minutos_hasta)
             ) order by s.orden, s.nombre)
      from serv s
      join por_servicio ps on ps.servicio_id = s.id
    ), '[]'::jsonb),
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', b.slug,
               'nombre', b.nombre,
               'fotoPublicId', b.foto_public_id,
               'noHace', coalesce((
                 select jsonb_agg(t.servicio_id order by t.servicio_id)
                 from (select g.servicio_id from grilla g where g.barbero_id = b.id
                        group by g.servicio_id having not bool_or(g.ofrecido)) t
               ), '[]'::jsonb)
             ) order by b.orden, b.nombre)
      from barb b
    ), '[]'::jsonb)
  )
  from neg
$$;

-- ---------------------------------------------------------------------
-- 2. Horas libres.
--    p: { negocioId?, ipHash, servicios: [uuid], barbero: slug | null,
--         fecha?: 'YYYY-MM-DD', tokenHash? }
--    Con tokenHash (para mover una cita): los servicios son los de la
--    cita y su propia hora cuenta como libre.
-- ---------------------------------------------------------------------
create or replace function public.reserva_horas(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := p ->> 'ipHash';
  v_token text := p ->> 'tokenHash';
  v_negocio uuid;
  v_cita public.citas;
  v_servicios uuid[];
  v_barberos uuid[];
begin
  if not privado.es_hash(v_ip) or (v_token is not null and not privado.es_hash(v_token)) then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('reserva:horas:' || v_ip, 120, 600) then
    return privado.reserva_error('demasiados_intentos');
  end if;

  if v_token is not null then
    select * into v_cita from public.citas
     where token_gestion_hash = decode(v_token, 'hex') and estado = 'reservada';
    if not found then
      return privado.reserva_error('no_encontrada');
    end if;
    v_negocio := v_cita.negocio_id;
    select array_agg(cs.servicio_id order by cs.orden, cs.servicio_id) into v_servicios
      from public.cita_servicios cs where cs.cita_id = v_cita.id;
  else
    v_negocio := privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid);
    v_servicios := privado.reserva_servicios_validos(v_negocio, p -> 'servicios');
    if v_servicios is null then
      return privado.reserva_error('servicio_no_disponible');
    end if;
  end if;

  v_barberos := privado.reserva_barberos(v_negocio, nullif(p ->> 'barbero', ''));
  if cardinality(v_barberos) = 0 then
    return privado.reserva_error('barbero_no_disponible');
  end if;

  return jsonb_build_object('ok', true)
      || privado.reserva_disponibilidad(v_negocio, v_barberos, v_servicios,
                                        privado.a_fecha(p ->> 'fecha'), v_cita.id);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Crear la cita.
--    p: { negocioId?, ipHash, telefonoHash, tokenHash, servicios: [uuid],
--         barbero: slug | null, inicio, nombre, telefono,
--         politica: { version, texto } }
--    tokenHash es el hash del enlace para cancelar o mover; el enlace en
--    claro solo lo conoce quien reserva.
-- ---------------------------------------------------------------------
create or replace function public.reserva_crear(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := p ->> 'ipHash';
  v_clave_telefono text := p ->> 'telefonoHash';
  v_token text := p ->> 'tokenHash';
  v_telefono text := privado.telefono_normalizado(p ->> 'telefono');
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_inicio timestamptz := privado.a_instante(p ->> 'inicio');
  v_version text := btrim(coalesce(p #>> '{politica,version}', ''));
  v_texto text := p #>> '{politica,texto}';
  v_negocio uuid;
  v_neg public.negocios;
  v_servicios uuid[];
  v_barberos uuid[];
  v_eleccion record;
  v_politica uuid;
  v_cliente uuid;
  v_cita uuid;
begin
  v_negocio := privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid);
  select * into v_neg from public.negocios where id = v_negocio;

  if not privado.es_hash(v_ip) or not privado.es_hash(v_clave_telefono) or not privado.es_hash(v_token) then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('reserva:crear:ip:' || v_ip, 10, 3600) then
    return privado.reserva_error('demasiados_intentos');
  end if;
  if v_telefono !~ '^3[0-9]{9}$' then
    return privado.reserva_error('datos_invalidos', '{"campo": "telefono"}');
  end if;
  if not privado.consumir_limite('reserva:crear:tel:' || v_clave_telefono, 5, 3600) then
    return privado.reserva_error('demasiados_intentos');
  end if;
  if length(v_nombre) not between 2 and 80
     or v_nombre ~ '[[:cntrl:]]'
     or v_nombre ~ '^[0-9[:punct:][:space:]]+$' then
    return privado.reserva_error('datos_invalidos', '{"campo": "nombre"}');
  end if;
  if v_inicio is null then
    return privado.reserva_error('datos_invalidos', '{"campo": "inicio"}');
  end if;
  if v_version = '' or length(v_version) > 20 or coalesce(btrim(v_texto), '') = '' then
    return privado.reserva_error('datos_invalidos', '{"campo": "autorizacion"}');
  end if;

  v_servicios := privado.reserva_servicios_validos(v_negocio, p -> 'servicios');
  if v_servicios is null then
    return privado.reserva_error('servicio_no_disponible');
  end if;
  v_barberos := privado.reserva_barberos(v_negocio, nullif(p ->> 'barbero', ''));
  if cardinality(v_barberos) = 0 then
    return privado.reserva_error('barbero_no_disponible');
  end if;

  -- Citas activas por teléfono (cuenta todas las fichas con ese número).
  if (select count(*)
        from public.citas c
        join public.clientes cl on cl.id = c.cliente_id
       where c.negocio_id = v_negocio
         and cl.telefono = v_telefono
         and c.estado = 'reservada'
         and c.inicio > now()) >= v_neg.reserva_max_activas_por_telefono then
    return privado.reserva_error('limite_citas',
      jsonb_build_object('maximo', v_neg.reserva_max_activas_por_telefono));
  end if;

  -- Versión del texto aceptado. Una versión no se reescribe: si el texto
  -- cambia, cambia la versión.
  insert into public.politicas_datos (negocio_id, version, texto)
  values (v_negocio, v_version, v_texto)
  on conflict (negocio_id, version) do nothing;
  select id into v_politica from public.politicas_datos
   where negocio_id = v_negocio and version = v_version and texto = v_texto;
  if v_politica is null then
    raise exception 'La política de datos % ya existe con otro texto: cambia la versión.', v_version
      using errcode = 'P0001';
  end if;

  -- Una reserva a la vez por barbero: quien llega segundo espera aquí y
  -- después ve la cita del primero.
  perform 1 from public.barberos where id = any (v_barberos) order by id for no key update;

  select * into v_eleccion from privado.reserva_elegir(v_negocio, v_barberos, v_servicios, v_inicio);
  if v_eleccion.barbero_id is null then
    return privado.reserva_error('hora_no_disponible',
      privado.reserva_disponibilidad(v_negocio, v_barberos, v_servicios,
                                     (v_inicio at time zone v_neg.zona_horaria)::date));
  end if;

  begin
    -- Cliente: mismo teléfono y mismo nombre es la misma persona. Si no,
    -- ficha nueva y, si el teléfono ya estaba, una sugerencia de fusión
    -- para que decida el dueño (las familias comparten número).
    select id into v_cliente
      from public.clientes
     where negocio_id = v_negocio
       and telefono = v_telefono
       and nombre_normalizado = privado.normalizar_texto(v_nombre)
       and fusionado_en_id is null
     order by creado_en, id
     limit 1;
    if v_cliente is null then
      insert into public.clientes (negocio_id, nombre, telefono, origen)
      values (v_negocio, v_nombre, v_telefono, 'reserva')
      returning id into v_cliente;
      insert into public.clientes_sugerencias_fusion (negocio_id, cliente_a_id, cliente_b_id, motivo, puntaje)
      select v_negocio, least(v_cliente, o.id), greatest(v_cliente, o.id), 'mismo_telefono', 50
        from public.clientes o
       where o.negocio_id = v_negocio
         and o.telefono = v_telefono
         and o.id <> v_cliente
         and o.fusionado_en_id is null
      on conflict (cliente_a_id, cliente_b_id) do nothing;
    end if;

    insert into public.consentimientos (negocio_id, cliente_id, politica_id, decision, canal)
    values (v_negocio, v_cliente, v_politica, 'otorgada', 'reserva_web');

    insert into public.citas (negocio_id, barbero_id, cliente_id, inicio, duracion_min, margen_min, origen,
                              token_gestion_hash)
    values (v_negocio, v_eleccion.barbero_id, v_cliente, v_inicio, v_eleccion.duracion_min,
            v_neg.reserva_margen_min, 'web', decode(v_token, 'hex'))
    returning id into v_cita;

    perform privado.reserva_guardar_servicios(v_cita, v_servicios);
  exception when exclusion_violation then
    return privado.reserva_error('hora_no_disponible',
      privado.reserva_disponibilidad(v_negocio, v_barberos, v_servicios,
                                     (v_inicio at time zone v_neg.zona_horaria)::date));
  end;

  return jsonb_build_object('ok', true, 'cita', privado.reserva_resumen(v_cita));
end
$$;

-- ---------------------------------------------------------------------
-- 4. Consultar la cita con el enlace.  p: { tokenHash }
-- ---------------------------------------------------------------------
create or replace function public.reserva_consultar(p jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_token text := p ->> 'tokenHash';
  v_cita uuid;
begin
  if not privado.es_hash(v_token) then
    return privado.reserva_error('no_encontrada');
  end if;
  select id into v_cita from public.citas where token_gestion_hash = decode(v_token, 'hex');
  if v_cita is null then
    return privado.reserva_error('no_encontrada');
  end if;
  return jsonb_build_object('ok', true, 'cita', privado.reserva_resumen(v_cita));
end
$$;

-- ---------------------------------------------------------------------
-- 5. Cancelar. El enlace queda anulado.  p: { ipHash, tokenHash }
-- ---------------------------------------------------------------------
create or replace function public.reserva_cancelar(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := p ->> 'ipHash';
  v_token text := p ->> 'tokenHash';
  v_cita public.citas;
  v_limite integer;
begin
  if not privado.es_hash(v_ip) or not privado.es_hash(v_token) then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('reserva:gestion:' || v_ip, 20, 3600) then
    return privado.reserva_error('demasiados_intentos');
  end if;

  select * into v_cita from public.citas where token_gestion_hash = decode(v_token, 'hex') for update;
  if not found or v_cita.estado <> 'reservada' then
    return privado.reserva_error('no_encontrada');
  end if;
  select reserva_limite_cambios_min into v_limite from public.negocios where id = v_cita.negocio_id;
  if now() > v_cita.inicio - make_interval(mins => v_limite) then
    return privado.reserva_error('fuera_de_plazo', jsonb_build_object('cita', privado.reserva_resumen(v_cita.id)));
  end if;

  update public.citas
     set estado = 'cancelada',
         cancelada_en = now(),
         cancelada_por = 'cliente',
         token_gestion_hash = null
   where id = v_cita.id;

  return jsonb_build_object('ok', true, 'cita', privado.reserva_resumen(v_cita.id));
end
$$;

-- ---------------------------------------------------------------------
-- 6. Mover a otra hora (y quizá otro barbero). El enlace anterior queda
--    anulado y vale el nuevo.
--    p: { ipHash, tokenHash, nuevoTokenHash, barbero: slug | null, inicio }
-- ---------------------------------------------------------------------
create or replace function public.reserva_mover(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := p ->> 'ipHash';
  v_token text := p ->> 'tokenHash';
  v_nuevo text := p ->> 'nuevoTokenHash';
  v_inicio timestamptz := privado.a_instante(p ->> 'inicio');
  v_cita public.citas;
  v_neg public.negocios;
  v_servicios uuid[];
  v_barberos uuid[];
  v_eleccion record;
begin
  if not privado.es_hash(v_ip) or not privado.es_hash(v_token) or not privado.es_hash(v_nuevo)
     or v_token = v_nuevo then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('reserva:gestion:' || v_ip, 20, 3600) then
    return privado.reserva_error('demasiados_intentos');
  end if;

  select * into v_cita from public.citas where token_gestion_hash = decode(v_token, 'hex') for update;
  if not found or v_cita.estado <> 'reservada' then
    return privado.reserva_error('no_encontrada');
  end if;
  select * into v_neg from public.negocios where id = v_cita.negocio_id;
  if now() > v_cita.inicio - make_interval(mins => v_neg.reserva_limite_cambios_min) then
    return privado.reserva_error('fuera_de_plazo', jsonb_build_object('cita', privado.reserva_resumen(v_cita.id)));
  end if;
  if v_inicio is null then
    return privado.reserva_error('datos_invalidos', '{"campo": "inicio"}');
  end if;

  v_barberos := privado.reserva_barberos(v_cita.negocio_id, nullif(p ->> 'barbero', ''));
  if cardinality(v_barberos) = 0 then
    return privado.reserva_error('barbero_no_disponible');
  end if;
  select array_agg(cs.servicio_id order by cs.orden, cs.servicio_id) into v_servicios
    from public.cita_servicios cs where cs.cita_id = v_cita.id;

  perform 1 from public.barberos where id = any (v_barberos || v_cita.barbero_id) order by id for no key update;

  select * into v_eleccion from privado.reserva_elegir(v_neg.id, v_barberos, v_servicios, v_inicio, v_cita.id);
  if v_eleccion.barbero_id is null then
    return privado.reserva_error('hora_no_disponible',
      privado.reserva_disponibilidad(v_neg.id, v_barberos, v_servicios,
                                     (v_inicio at time zone v_neg.zona_horaria)::date, v_cita.id));
  end if;

  begin
    update public.citas
       set barbero_id = v_eleccion.barbero_id,
           inicio = v_inicio,
           duracion_min = v_eleccion.duracion_min,
           margen_min = v_neg.reserva_margen_min,
           token_gestion_hash = decode(v_nuevo, 'hex')
     where id = v_cita.id;
    perform privado.reserva_guardar_servicios(v_cita.id, v_servicios);
  exception when exclusion_violation then
    return privado.reserva_error('hora_no_disponible',
      privado.reserva_disponibilidad(v_neg.id, v_barberos, v_servicios,
                                     (v_inicio at time zone v_neg.zona_horaria)::date, v_cita.id));
  end;

  return jsonb_build_object('ok', true, 'cita', privado.reserva_resumen(v_cita.id));
end
$$;

-- ---------------------------------------------------------------------
-- Permisos: solo el servidor.
-- ---------------------------------------------------------------------

revoke all on function
  public.reserva_catalogo(jsonb),
  public.reserva_horas(jsonb),
  public.reserva_crear(jsonb),
  public.reserva_consultar(jsonb),
  public.reserva_cancelar(jsonb),
  public.reserva_mover(jsonb),
  privado.negocio_publico(uuid),
  privado.a_fecha(text),
  privado.a_instante(text),
  privado.es_hash(text),
  privado.reserva_error(text, jsonb),
  privado.reserva_servicios_validos(uuid, jsonb),
  privado.reserva_barberos(uuid, text),
  privado.reserva_horas_libres(uuid, uuid[], uuid[], date, date, uuid),
  privado.reserva_opciones(uuid, uuid[], uuid[], date, date, uuid),
  privado.reserva_elegir(uuid, uuid[], uuid[], timestamptz, uuid),
  privado.reserva_disponibilidad(uuid, uuid[], uuid[], date, uuid),
  privado.reserva_resumen(uuid),
  privado.reserva_guardar_servicios(uuid, uuid[])
from public, anon, authenticated;

grant execute on function
  public.reserva_catalogo(jsonb),
  public.reserva_horas(jsonb),
  public.reserva_crear(jsonb),
  public.reserva_consultar(jsonb),
  public.reserva_cancelar(jsonb),
  public.reserva_mover(jsonb),
  privado.negocio_publico(uuid),
  privado.a_fecha(text),
  privado.a_instante(text),
  privado.es_hash(text),
  privado.reserva_error(text, jsonb),
  privado.reserva_servicios_validos(uuid, jsonb),
  privado.reserva_barberos(uuid, text),
  privado.reserva_horas_libres(uuid, uuid[], uuid[], date, date, uuid),
  privado.reserva_opciones(uuid, uuid[], uuid[], date, date, uuid),
  privado.reserva_elegir(uuid, uuid[], uuid[], timestamptz, uuid),
  privado.reserva_disponibilidad(uuid, uuid[], uuid[], date, uuid),
  privado.reserva_resumen(uuid),
  privado.reserva_guardar_servicios(uuid, uuid[])
to service_role;
