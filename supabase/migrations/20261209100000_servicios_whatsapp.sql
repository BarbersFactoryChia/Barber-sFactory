-- =====================================================================
-- Barber's Factory · 11 · WhatsApp de cada barbero y servicios en el panel.
--
-- La barbería no tiene un WhatsApp propio: cada barbero atiende a sus
-- clientes desde su número. El dueño lo anota (opcional) junto al horario
-- y el cliente lo ve en su cita para escribirle a su barbero.
--
-- El dueño administra desde el panel los servicios (precio, duración y si
-- se reservan en línea), lo que cambia por barbero (si lo hace, su precio,
-- su duración) y las temporadas con sus precios. Los precios son enteros
-- en pesos. Las citas ya reservadas guardan su precio y su duración: un
-- cambio aquí solo afecta lo que se reserve o se cobre después.
-- =====================================================================

alter table public.barberos
  add column whatsapp text check (whatsapp ~ '^3[0-9]{9}$');

-- Celular colombiano de 10 dígitos que empieza por 3; null si viene vacío.
-- Falla con un mensaje para el panel si viene algo que no lo es.
create or replace function privado.a_celular(p_texto text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_texto, ''), '[^0-9]', '', 'g');
begin
  if length(v) = 12 and left(v, 2) = '57' then
    v := substr(v, 3);
  end if;
  if v = '' then
    return null;
  end if;
  if v !~ '^3[0-9]{9}$' then
    raise exception 'El WhatsApp debe ser un celular de 10 dígitos que empiece por 3.' using errcode = 'P0001';
  end if;
  return v;
end
$$;

-- ---------------------------------------------------------------------
-- La cita que ve el cliente lleva el WhatsApp de su barbero (con el 57).
-- ---------------------------------------------------------------------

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
    'barbero', jsonb_build_object('slug', b.slug, 'nombre', b.nombre,
                                  'whatsapp', case when b.whatsapp is not null then '57' || b.whatsapp end),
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

-- ---------------------------------------------------------------------
-- Horarios: el WhatsApp se guarda con el horario y la reserva en línea.
--    p: { barberoId, aceptaReservas, whatsapp, franjas: [{ dia, inicio, fin }] }
-- ---------------------------------------------------------------------

create or replace function public.panel_horarios(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño configura los horarios.' using errcode = '42501';
  end if;
  return jsonb_build_object('barberos', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', b.id,
      'nombre', b.nombre,
      'slug', b.slug,
      'aceptaReservas', b.acepta_reservas,
      'whatsapp', b.whatsapp,
      'franjas', coalesce((
        select jsonb_agg(jsonb_build_object('dia', h.dia_semana, 'inicio', to_char(h.hora_inicio, 'HH24:MI'),
                                            'fin', to_char(h.hora_fin, 'HH24:MI')) order by h.dia_semana, h.hora_inicio)
        from public.horarios_barbero h where h.barbero_id = b.id
      ), '[]'::jsonb)
    ) order by b.orden, b.nombre)
    from public.barberos b
    where b.negocio_id = c.negocio and b.activo
  ), '[]'::jsonb));
end
$$;

create or replace function public.panel_horario_guardar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero uuid;
  v_whatsapp text;
  f jsonb;
  v_dia integer;
  v_inicio time;
  v_fin time;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño configura los horarios.' using errcode = '42501';
  end if;
  v_barbero := privado.panel_barbero(c.negocio, true, null, privado.a_uuid(p ->> 'barberoId'));
  if jsonb_typeof(p -> 'franjas') <> 'array' or jsonb_array_length(p -> 'franjas') > 28 then
    raise exception 'El horario no es válido.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'aceptaReservas') <> 'boolean' then
    raise exception 'Indica si el barbero recibe reservas en línea.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'whatsapp') not in ('string', 'null') then
    raise exception 'El WhatsApp debe ser un celular de 10 dígitos que empiece por 3.' using errcode = 'P0001';
  end if;
  v_whatsapp := privado.a_celular(p ->> 'whatsapp');

  delete from public.horarios_barbero where barbero_id = v_barbero;
  begin
    for f in select * from jsonb_array_elements(p -> 'franjas') loop
      v_dia := case when (f ->> 'dia') ~ '^[0-6]$' then (f ->> 'dia')::integer end;
      v_inicio := privado.a_hora(f ->> 'inicio');
      v_fin := privado.a_hora(f ->> 'fin');
      if v_dia is null or v_inicio is null or v_fin is null then
        raise exception 'Revisa las horas: usa horas en punto o cada 5 minutos.' using errcode = 'P0001';
      end if;
      if v_fin <= v_inicio then
        raise exception 'En cada franja, la hora de salida debe ser después de la de entrada.' using errcode = 'P0001';
      end if;
      insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
      values (c.negocio, v_barbero, v_dia, v_inicio, v_fin);
    end loop;
  exception when exclusion_violation then
    raise exception 'Hay franjas que se cruzan el mismo día.' using errcode = 'P0001';
  end;
  update public.barberos
     set acepta_reservas = (p ->> 'aceptaReservas')::boolean, whatsapp = v_whatsapp
   where id = v_barbero;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Auxiliares para los servicios
-- ---------------------------------------------------------------------

-- Precio en pesos: entero de 0 a 100 millones. Null si no viene.
create or replace function privado.panel_precio(p_valor jsonb, p_obligatorio boolean)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v bigint;
begin
  if p_valor is null or jsonb_typeof(p_valor) = 'null' then
    if p_obligatorio then
      raise exception 'Escribe el precio.' using errcode = 'P0001';
    end if;
    return null;
  end if;
  v := case when jsonb_typeof(p_valor) = 'number' then privado.a_entero(p_valor #>> '{}') end;
  if v is null or v > 100000000 then
    raise exception 'Revisa el precio: va en pesos, sin decimales.' using errcode = 'P0001';
  end if;
  return v;
end
$$;

-- Duración en minutos: de 5 a 480, de 5 en 5. Null si no viene.
create or replace function privado.panel_duracion(p_valor jsonb, p_obligatoria boolean)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v bigint;
begin
  if p_valor is null or jsonb_typeof(p_valor) = 'null' then
    if p_obligatoria then
      raise exception 'Escribe la duración en minutos.' using errcode = 'P0001';
    end if;
    return null;
  end if;
  v := case when jsonb_typeof(p_valor) = 'number' then privado.a_entero(p_valor #>> '{}') end;
  if v is null or v not between 5 and 480 or v % 5 <> 0 then
    raise exception 'La duración va en minutos, de 5 a 480 y de 5 en 5.' using errcode = 'P0001';
  end if;
  return v::integer;
end
$$;

create or replace function privado.panel_bool(p jsonb, p_campo text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p -> p_campo) <> 'boolean' then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;
  return (p ->> p_campo)::boolean;
end
$$;

-- ---------------------------------------------------------------------
-- 13. Servicios, precios por barbero y temporadas (solo el dueño).
-- ---------------------------------------------------------------------

create or replace function public.panel_servicios(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra los servicios.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'hoy', c.hoy,
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
      from public.barberos b
      where b.negocio_id = c.negocio and b.activo
    ), '[]'::jsonb),
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'nombre', s.nombre,
        'descripcion', s.descripcion,
        'precio', s.precio,
        'duracionMin', s.duracion_min,
        'enReservas', s.visible_en_reservas,
        'soloEnTemporada', s.solo_en_temporada,
        'activo', s.activo,
        'barberos', coalesce((
          select jsonb_agg(jsonb_build_object('barberoId', bs.barbero_id, 'hace', bs.hace, 'precio', bs.precio,
                                              'duracionMin', bs.duracion_min))
          from public.barbero_servicios bs
          join public.barberos b on b.id = bs.barbero_id and b.activo
          where bs.servicio_id = s.id
        ), '[]'::jsonb)
      ) order by s.orden, s.nombre)
      from public.servicios s
      where s.negocio_id = c.negocio
    ), '[]'::jsonb),
    'temporadas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'nombre', t.nombre,
        'desde', t.desde,
        'hasta', t.hasta,
        'servicios', coalesce((
          select jsonb_agg(jsonb_build_object('servicioId', ts.servicio_id, 'precio', ts.precio, 'disponible', ts.disponible))
          from public.temporada_servicios ts
          where ts.temporada_id = t.id
        ), '[]'::jsonb)
      ) order by t.desde desc)
      from public.temporadas t
      where t.negocio_id = c.negocio
    ), '[]'::jsonb)
  );
end
$$;

-- Crea o cambia un servicio y lo que cambia por barbero.
-- p: { id: uuid | null, nombre, descripcion, precio, duracionMin, enReservas, soloEnTemporada, activo,
--      barberos: [{ barberoId, hace, precio: número | null, duracionMin: número | null }] }
-- Un precio o una duración por barbero igual al general se guarda como el general (null).
create or replace function public.panel_servicio_guardar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_id uuid := privado.a_uuid(p ->> 'id');
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_descripcion text := nullif(btrim(coalesce(p ->> 'descripcion', '')), '');
  v_precio bigint;
  v_duracion integer;
  v_en_reservas boolean;
  v_solo_temporada boolean;
  v_activo boolean;
  e jsonb;
  v_barbero uuid;
  v_hace boolean;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra los servicios.' using errcode = '42501';
  end if;
  if (p ->> 'id') is not null and v_id is null then
    raise exception 'Ese servicio ya no existe.' using errcode = 'P0001';
  end if;
  if length(v_nombre) not between 2 and 80 then
    raise exception 'Escribe el nombre del servicio.' using errcode = 'P0001';
  end if;
  if length(v_descripcion) > 300 then
    raise exception 'La descripción puede tener máximo 300 caracteres.' using errcode = 'P0001';
  end if;
  v_precio := privado.panel_precio(p -> 'precio', true);
  v_duracion := privado.panel_duracion(p -> 'duracionMin', true);
  v_en_reservas := privado.panel_bool(p, 'enReservas');
  v_solo_temporada := privado.panel_bool(p, 'soloEnTemporada');
  v_activo := privado.panel_bool(p, 'activo');
  if jsonb_typeof(p -> 'barberos') <> 'array' or jsonb_array_length(p -> 'barberos') > 50 then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;

  begin
    if v_id is null then
      insert into public.servicios (negocio_id, nombre, descripcion, precio, duracion_min, visible_en_reservas,
                                    solo_en_temporada, activo, orden)
      values (c.negocio, v_nombre, v_descripcion, v_precio, v_duracion, v_en_reservas, v_solo_temporada, v_activo,
              (select coalesce(max(orden), 0) + 1 from public.servicios where negocio_id = c.negocio))
      returning id into v_id;
    else
      update public.servicios
         set nombre = v_nombre, descripcion = v_descripcion, precio = v_precio, duracion_min = v_duracion,
             visible_en_reservas = v_en_reservas, solo_en_temporada = v_solo_temporada, activo = v_activo
       where id = v_id and negocio_id = c.negocio;
      if not found then
        raise exception 'Ese servicio ya no existe.' using errcode = 'P0001';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'Ya hay un servicio con ese nombre.' using errcode = 'P0001';
  end;

  for e in select * from jsonb_array_elements(p -> 'barberos') loop
    v_barbero := privado.a_uuid(e ->> 'barberoId');
    if not exists (select 1 from public.barberos b where b.id = v_barbero and b.negocio_id = c.negocio and b.activo) then
      raise exception 'Uno de los barberos ya no está activo. Recarga la página.' using errcode = 'P0001';
    end if;
    v_hace := privado.panel_bool(e, 'hace');
    insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, hace, precio, duracion_min)
    values (c.negocio, v_barbero, v_id, v_hace,
            nullif(privado.panel_precio(e -> 'precio', false), v_precio),
            nullif(privado.panel_duracion(e -> 'duracionMin', false), v_duracion))
    on conflict (barbero_id, servicio_id) do update
      set hace = excluded.hace, precio = excluded.precio, duracion_min = excluded.duracion_min;
  end loop;
  -- Sin nada distinto del general, la fila sobra.
  delete from public.barbero_servicios
   where servicio_id = v_id and hace and precio is null and duracion_min is null and comision_pct is null;

  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- Crea o cambia una temporada y lo que cambia en ella.
-- p: { id: uuid | null, nombre, desde, hasta, servicios: [{ servicioId, disponible, precio: número | null }] }
-- Solo se guardan los servicios que cambian: otro precio, o que se ofrecen
-- distinto de lo normal (los de "solo en temporada" se ofrecen si se marcan).
create or replace function public.panel_temporada_guardar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_id uuid := privado.a_uuid(p ->> 'id');
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_desde date := privado.a_fecha(p ->> 'desde');
  v_hasta date := privado.a_fecha(p ->> 'hasta');
  e jsonb;
  s record;
  v_disponible boolean;
  v_precio bigint;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra las temporadas.' using errcode = '42501';
  end if;
  if (p ->> 'id') is not null and v_id is null then
    raise exception 'Esa temporada ya no existe.' using errcode = 'P0001';
  end if;
  if length(v_nombre) not between 2 and 60 then
    raise exception 'Escribe el nombre de la temporada.' using errcode = 'P0001';
  end if;
  if v_desde is null or v_hasta is null then
    raise exception 'Elige las fechas de inicio y fin.' using errcode = 'P0001';
  end if;
  if v_hasta < v_desde then
    raise exception 'La fecha final debe ser igual o posterior a la de inicio.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'servicios') <> 'array' or jsonb_array_length(p -> 'servicios') > 200 then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;

  begin
    if v_id is null then
      insert into public.temporadas (negocio_id, nombre, desde, hasta)
      values (c.negocio, v_nombre, v_desde, v_hasta)
      returning id into v_id;
    else
      update public.temporadas set nombre = v_nombre, desde = v_desde, hasta = v_hasta
       where id = v_id and negocio_id = c.negocio;
      if not found then
        raise exception 'Esa temporada ya no existe.' using errcode = 'P0001';
      end if;
    end if;
  exception when exclusion_violation then
    raise exception 'Esas fechas se cruzan con otra temporada.' using errcode = 'P0001';
  end;

  delete from public.temporada_servicios where temporada_id = v_id;
  for e in select * from jsonb_array_elements(p -> 'servicios') loop
    select sv.id, sv.precio, sv.solo_en_temporada into s
      from public.servicios sv
     where sv.id = privado.a_uuid(e ->> 'servicioId') and sv.negocio_id = c.negocio;
    if not found then
      raise exception 'Uno de los servicios ya no existe. Recarga la página.' using errcode = 'P0001';
    end if;
    v_disponible := privado.panel_bool(e, 'disponible');
    v_precio := nullif(privado.panel_precio(e -> 'precio', false), s.precio);
    if v_precio is not null or v_disponible is distinct from (not s.solo_en_temporada) then
      insert into public.temporada_servicios (negocio_id, temporada_id, servicio_id, precio, disponible)
      values (c.negocio, v_id, s.id, v_precio, v_disponible)
      on conflict (temporada_id, servicio_id) do update set precio = excluded.precio, disponible = excluded.disponible;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

create or replace function public.panel_temporada_borrar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra las temporadas.' using errcode = '42501';
  end if;
  delete from public.temporadas where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio;
  if not found then
    raise exception 'Esa temporada ya no existe.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

revoke all on function
  privado.a_celular(text), privado.panel_precio(jsonb, boolean), privado.panel_duracion(jsonb, boolean),
  privado.panel_bool(jsonb, text),
  public.panel_servicios(jsonb), public.panel_servicio_guardar(jsonb), public.panel_temporada_guardar(jsonb),
  public.panel_temporada_borrar(jsonb)
from public, anon, authenticated;

grant execute on function
  public.panel_servicios(jsonb), public.panel_servicio_guardar(jsonb), public.panel_temporada_guardar(jsonb),
  public.panel_temporada_borrar(jsonb)
to authenticated;
