-- =====================================================================
-- Barber's Factory · 10 · Panel: agenda, citas, bloqueos, horarios,
-- clientes del mostrador, cobro de la visita, apertura de caja y equipo.
--
-- El panel llama estas funciones con la sesión del usuario (rol
-- authenticated). Corren como su dueño (security definer) y cada una
-- comprueba quién llama:
--   * el dueño actúa sobre todo su negocio;
--   * el barbero, solo sobre su agenda y sus cobros;
--   * un usuario inactivo, sin rol o con la contraseña temporal, sobre nada.
-- Los errores que quien usa el panel puede corregir se lanzan con el código
-- P0001 y un mensaje para mostrar tal cual, sin datos personales. Los de
-- permisos, con 42501.
--
-- Al barbero solo se le muestran el nombre y los últimos 4 dígitos del
-- celular de los clientes. El número completo solo sale en el enlace de
-- WhatsApp de las citas de su propia agenda, para recordarles la cita.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Precio cambiado en el cobro: se guarda el del catálogo y el motivo.
-- ---------------------------------------------------------------------

alter table public.lineas_venta
  add column precio_catalogo bigint check (precio_catalogo >= 0),
  add column motivo_precio text check (length(motivo_precio) <= 200);

alter table public.lineas_venta add constraint lineas_motivo_precio check (
  precio_catalogo is null
  or precio_unitario = precio_catalogo
  or length(btrim(coalesce(motivo_precio, ''))) >= 3
);

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------

create or replace function privado.a_uuid(p_texto text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_texto::uuid
  end
$$;

-- Entero de pesos o de cantidad: solo dígitos (sin signo ni decimales).
create or replace function privado.a_entero(p_texto text)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_texto ~ '^[0-9]{1,12}$' then p_texto::bigint end
$$;

-- Hora del día "HH:MM" (cada 5 minutos).
create or replace function privado.a_hora(p_texto text)
returns time
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and right(p_texto, 1) in ('0', '5') then p_texto::time
  end
$$;

-- Quién llama: negocio, roles y el día de hoy del negocio. Falla si la
-- sesión no da acceso al panel.
create or replace function privado.panel_contexto()
returns table (negocio uuid, dueno boolean, barbero uuid, usuario uuid, tz text, hoy date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_negocio uuid := privado.mi_negocio();
  v_dueno boolean;
  v_barbero uuid;
begin
  if v_negocio is null then
    raise exception 'Tu sesión no tiene acceso al panel.' using errcode = '42501';
  end if;
  v_dueno := privado.soy_dueno();
  v_barbero := privado.mi_barbero();
  if not v_dueno and v_barbero is null then
    raise exception 'Tu usuario no tiene un rol en el panel.' using errcode = '42501';
  end if;
  return query
    select v_negocio, v_dueno, v_barbero, auth.uid(), n.zona_horaria, (now() at time zone n.zona_horaria)::date
    from public.negocios n
    where n.id = v_negocio;
end
$$;

-- El barbero sobre el que se actúa: el pedido (si es dueño) o el propio.
create or replace function privado.panel_barbero(p_negocio uuid, p_dueno boolean, p_mio uuid, p_pedido uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_pedido, p_mio);
begin
  if v_id is null then
    raise exception 'Elige el barbero.' using errcode = 'P0001';
  end if;
  if not p_dueno and v_id is distinct from p_mio then
    raise exception 'Solo puedes trabajar con tu propia agenda.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.barberos b where b.id = v_id and b.negocio_id = p_negocio and b.activo) then
    raise exception 'Ese barbero no existe o está inactivo.' using errcode = 'P0001';
  end if;
  return v_id;
end
$$;

-- Servicios pedidos: de 1 a 5, del negocio y activos (en el panel también
-- los que no se ofrecen en la reserva en línea). Sin repetir, en orden.
create or replace function privado.panel_servicios(p_negocio uuid, p_servicios jsonb)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if jsonb_typeof(p_servicios) <> 'array' or jsonb_array_length(p_servicios) not between 1 and 5 then
    raise exception 'Elige entre 1 y 5 servicios.' using errcode = 'P0001';
  end if;
  select array_agg(x.id order by x.n) into v_ids
  from (
    select privado.a_uuid(e) as id, min(n) as n
    from jsonb_array_elements_text(p_servicios) with ordinality as t(e, n)
    group by 1
  ) x;
  if exists (select 1 from unnest(v_ids) i where i is null)
     or (select count(*) from public.servicios s
          where s.id = any (v_ids) and s.negocio_id = p_negocio and s.activo) <> cardinality(v_ids) then
    raise exception 'Alguno de los servicios ya no está disponible.' using errcode = 'P0001';
  end if;
  return v_ids;
end
$$;

-- Lo que el panel muestra de una cita.
create or replace function privado.panel_cita_json(p_cita uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', ci.id,
    'barberoId', ci.barbero_id,
    'inicio', ci.inicio,
    'fin', ci.inicio + make_interval(mins => ci.duracion_min),
    'duracionMin', ci.duracion_min,
    'estado', ci.estado,
    'origen', ci.origen,
    'notas', ci.notas,
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'precio', cs.precio) order by cs.orden, s.nombre)
      from public.cita_servicios cs
      join public.servicios s on s.id = cs.servicio_id
      where cs.cita_id = ci.id
    ), '[]'::jsonb),
    'total', (select coalesce(sum(cs.precio), 0) from public.cita_servicios cs where cs.cita_id = ci.id),
    'cliente', case when cl.id is not null then jsonb_build_object(
      'id', cl.id,
      'nombre', cl.nombre,
      'telefonoFinal', right(cl.telefono, 4),
      'whatsapp', case when cl.telefono_valido then '57' || cl.telefono end
    ) end,
    'venta', (
      select jsonb_build_object('numero', v.numero, 'total', v.total, 'estado', v.estado)
      from public.visitas v
      where v.cita_id = ci.id
    )
  )
  from public.citas ci
  left join public.clientes cl on cl.id = ci.cliente_id
  where ci.id = p_cita
$$;

-- Horas libres de un barbero un día, para agendar o mover desde el panel.
-- Como en la reserva en línea (horario, citas con margen, bloqueos,
-- intervalo y temporada), pero sin antelación mínima ni máximo de días:
-- desde ahora en adelante.
create or replace function privado.panel_horas_libres(
  p_negocio uuid,
  p_barbero uuid,
  p_servicios uuid[],
  p_fecha date,
  p_ignorar_cita uuid default null
)
returns table (inicio timestamptz, duracion_min integer, precio bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with neg as (
    select n.zona_horaria as tz, n.reserva_margen_min as margen, n.reserva_intervalo_min as intervalo
    from public.negocios n
    where n.id = p_negocio
  ),
  oferta as (
    select sum(x.precio)::bigint as precio, sum(x.duracion_min)::integer as duracion_min,
           bool_and(x.ofrecido) as ofrecido, count(*) as servicios
    from unnest(p_servicios) as s(id)
    cross join lateral privado.servicio_en_fecha(s.id, p_barbero, p_fecha) as x
  ),
  candidatos as (
    select c.inicio, o.duracion_min, o.precio
    from oferta o
    cross join neg
    join public.horarios_barbero h
      on h.barbero_id = p_barbero and h.dia_semana = extract(dow from p_fecha)::integer
    cross join lateral generate_series(
      (p_fecha + h.hora_inicio) at time zone neg.tz,
      ((p_fecha + h.hora_fin) at time zone neg.tz) - make_interval(mins => o.duracion_min),
      make_interval(mins => neg.intervalo)
    ) as c(inicio)
    where o.ofrecido
      and o.servicios = cardinality(p_servicios)
      and o.duracion_min <= 600
  )
  select c.inicio, c.duracion_min, c.precio
  from candidatos c
  cross join neg
  where c.inicio >= now()
    and not exists (
      select 1 from public.citas ci
      where ci.barbero_id = p_barbero
        and ci.estado in ('reservada', 'en_curso')
        and ci.id is distinct from p_ignorar_cita
        and ci.ocupa && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min + neg.margen), '[)')
    )
    and not exists (
      select 1 from public.bloqueos bl
      where bl.negocio_id = p_negocio
        and (bl.barbero_id is null or bl.barbero_id = p_barbero)
        and tstzrange(bl.inicio, bl.fin, '[)') && tstzrange(c.inicio, c.inicio + make_interval(mins => c.duracion_min), '[)')
    )
  order by c.inicio
$$;

-- ---------------------------------------------------------------------
-- 1. Quién soy. Responde aunque la contraseña sea temporal, para poder
--    mostrar la pantalla de cambio. Null si el usuario no existe o está
--    inactivo.
-- ---------------------------------------------------------------------

create or replace function public.panel_yo()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', u.id,
    'nombre', u.nombre,
    'usuario', u.nombre_usuario,
    'debeCambiarContrasena', u.debe_cambiar_contrasena,
    'dueno', exists (select 1 from public.usuario_roles r where r.usuario_id = u.id and r.rol = 'dueno'),
    'barbero', (
      select jsonb_build_object('id', b.id, 'nombre', b.nombre)
      from public.barberos b
      join public.usuario_roles r on r.usuario_id = u.id and r.rol = 'barbero'
      where b.usuario_id = u.id and b.negocio_id = u.negocio_id and b.activo
    ),
    'negocio', jsonb_build_object('id', n.id, 'nombre', n.nombre)
  )
  from public.usuarios u
  join public.negocios n on n.id = u.negocio_id
  where u.id = auth.uid()
    and u.activo
$$;

-- ---------------------------------------------------------------------
-- 2. Agenda de un día: horario, bloqueos y citas de cada barbero. El
--    dueño ve a todos los barberos activos; el barbero, solo su agenda.
--    p: { fecha?: 'YYYY-MM-DD' }
-- ---------------------------------------------------------------------

create or replace function public.panel_agenda(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_fecha date;
  v_desde timestamptz;
  v_hasta timestamptz;
begin
  select * into c from privado.panel_contexto();
  v_fecha := coalesce(privado.a_fecha(p ->> 'fecha'), c.hoy);
  v_desde := v_fecha::timestamp at time zone c.tz;
  v_hasta := (v_fecha + 1)::timestamp at time zone c.tz;

  return jsonb_build_object(
    'fecha', v_fecha,
    'hoy', c.hoy,
    'ahora', now(),
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'nombre', b.nombre,
        'horario', coalesce((
          select jsonb_agg(jsonb_build_object('inicio', to_char(h.hora_inicio, 'HH24:MI'),
                                              'fin', to_char(h.hora_fin, 'HH24:MI')) order by h.hora_inicio)
          from public.horarios_barbero h
          where h.barbero_id = b.id and h.dia_semana = extract(dow from v_fecha)::integer
        ), '[]'::jsonb),
        'bloqueos', coalesce((
          select jsonb_agg(jsonb_build_object('id', bl.id, 'inicio', bl.inicio, 'fin', bl.fin, 'motivo', bl.motivo,
                                              'todoElNegocio', bl.barbero_id is null) order by bl.inicio)
          from public.bloqueos bl
          where bl.negocio_id = c.negocio
            and (bl.barbero_id is null or bl.barbero_id = b.id)
            and bl.inicio < v_hasta and bl.fin > v_desde
        ), '[]'::jsonb),
        'citas', coalesce((
          select jsonb_agg(privado.panel_cita_json(ci.id) order by ci.inicio)
          from public.citas ci
          where ci.barbero_id = b.id
            and ci.estado <> 'cancelada'
            and ci.inicio >= v_desde and ci.inicio < v_hasta
        ), '[]'::jsonb)
      ) order by b.orden, b.nombre)
      from public.barberos b
      where b.negocio_id = c.negocio
        and b.activo
        and (c.dueno or b.id = c.barbero)
    ), '[]'::jsonb)
  );
end
$$;

-- ---------------------------------------------------------------------
-- 3. Acciones sobre una cita: iniciar, no llegó, cancelar o deshacer
--    (vuelve a reservada lo que se marcó por error).
--    p: { citaId, accion, motivo? }
-- ---------------------------------------------------------------------

create or replace function public.panel_cita_accion(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cita public.citas;
  v_accion text := p ->> 'accion';
  v_motivo text := nullif(btrim(p ->> 'motivo'), '');
begin
  select * into c from privado.panel_contexto();
  select * into v_cita from public.citas
   where id = privado.a_uuid(p ->> 'citaId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Esa cita ya no existe.' using errcode = 'P0001';
  end if;
  if not (c.dueno or v_cita.barbero_id = c.barbero) then
    raise exception 'Solo puedes cambiar las citas de tu agenda.' using errcode = '42501';
  end if;
  if exists (select 1 from public.visitas v where v.cita_id = v_cita.id and v.estado <> 'anulada') then
    raise exception 'Esta cita ya se cobró: no se puede cambiar.' using errcode = 'P0001';
  end if;

  begin
    case v_accion
      when 'iniciar' then
        if v_cita.estado <> 'reservada' then
          raise exception 'Solo se puede iniciar una cita reservada.' using errcode = 'P0001';
        end if;
        update public.citas set estado = 'en_curso' where id = v_cita.id;
      when 'no_llego' then
        if v_cita.estado <> 'reservada' then
          raise exception 'Solo se marca «no llegó» en una cita reservada.' using errcode = 'P0001';
        end if;
        update public.citas set estado = 'no_llego' where id = v_cita.id;
      when 'cancelar' then
        if v_cita.estado not in ('reservada', 'en_curso') then
          raise exception 'Esta cita ya no está activa.' using errcode = 'P0001';
        end if;
        if length(v_motivo) > 300 then
          raise exception 'El motivo es muy largo: usa máximo 300 caracteres.' using errcode = 'P0001';
        end if;
        update public.citas
           set estado = 'cancelada', cancelada_en = now(), cancelada_por = 'negocio', motivo_cancelacion = v_motivo
         where id = v_cita.id;
      when 'deshacer' then
        if v_cita.estado not in ('en_curso', 'no_llego') then
          raise exception 'No hay nada que deshacer en esta cita.' using errcode = 'P0001';
        end if;
        update public.citas set estado = 'reservada' where id = v_cita.id;
      else
        raise exception 'Acción desconocida.' using errcode = 'P0001';
    end case;
  exception when exclusion_violation then
    raise exception 'Ese tramo ya lo ocupa otra cita.' using errcode = 'P0001';
  end;

  return jsonb_build_object('ok', true, 'cita', privado.panel_cita_json(v_cita.id));
end
$$;

-- ---------------------------------------------------------------------
-- 4. Horas libres de un barbero un día (agendar o mover).
--    p: { barberoId?, fecha?, servicios?: [uuid] | citaId? }
-- ---------------------------------------------------------------------

create or replace function public.panel_horas(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_cita public.citas;
  v_barbero uuid;
  v_servicios uuid[];
  v_fecha date;
begin
  select * into c from privado.panel_contexto();
  v_fecha := greatest(coalesce(privado.a_fecha(p ->> 'fecha'), c.hoy), c.hoy);

  if p ? 'citaId' then
    select * into v_cita from public.citas where id = privado.a_uuid(p ->> 'citaId') and negocio_id = c.negocio;
    if not found then
      raise exception 'Esa cita ya no existe.' using errcode = 'P0001';
    end if;
    if not (c.dueno or v_cita.barbero_id = c.barbero) then
      raise exception 'Solo puedes mover las citas de tu agenda.' using errcode = '42501';
    end if;
    select array_agg(cs.servicio_id order by cs.orden) into v_servicios
    from public.cita_servicios cs where cs.cita_id = v_cita.id;
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero,
                                       coalesce(privado.a_uuid(p ->> 'barberoId'), v_cita.barbero_id));
  else
    v_servicios := privado.panel_servicios(c.negocio, p -> 'servicios');
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
  end if;

  return jsonb_build_object(
    'fecha', v_fecha,
    'barberoId', v_barbero,
    'horas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'inicio', l.inicio,
               'hora', to_char(l.inicio at time zone c.tz, 'HH24:MI'),
               'duracionMin', l.duracion_min,
               'precio', l.precio) order by l.inicio)
      from privado.panel_horas_libres(c.negocio, v_barbero, v_servicios, v_fecha, v_cita.id) l
    ), '[]'::jsonb)
  );
end
$$;

-- ---------------------------------------------------------------------
-- 5. Agendar una cita desde el panel (pedida por WhatsApp o en persona).
--    p: { barberoId?, clienteId, servicios: [uuid], inicio, notas? }
-- ---------------------------------------------------------------------

create or replace function public.panel_cita_crear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero uuid;
  v_servicios uuid[];
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
  v_inicio timestamptz := privado.a_instante(p ->> 'inicio');
  v_notas text := nullif(btrim(p ->> 'notas'), '');
  v_hora record;
  v_cita uuid;
begin
  select * into c from privado.panel_contexto();
  v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
  v_servicios := privado.panel_servicios(c.negocio, p -> 'servicios');
  if not exists (select 1 from public.clientes cl
                  where cl.id = v_cliente and cl.negocio_id = c.negocio and cl.fusionado_en_id is null) then
    raise exception 'Elige el cliente de la cita.' using errcode = 'P0001';
  end if;
  if v_inicio is null then
    raise exception 'Elige la hora de la cita.' using errcode = 'P0001';
  end if;
  if length(v_notas) > 500 then
    raise exception 'Las notas son muy largas: usa máximo 500 caracteres.' using errcode = 'P0001';
  end if;

  perform 1 from public.barberos where id = v_barbero for no key update;
  select * into v_hora
  from privado.panel_horas_libres(c.negocio, v_barbero, v_servicios, (v_inicio at time zone c.tz)::date) l
  where l.inicio = v_inicio;
  if not found then
    raise exception 'Esa hora ya no está libre. Elige otra.' using errcode = 'P0001';
  end if;

  begin
    insert into public.citas (negocio_id, barbero_id, cliente_id, inicio, duracion_min, margen_min, origen, notas, creada_por)
    select c.negocio, v_barbero, v_cliente, v_inicio, v_hora.duracion_min, n.reserva_margen_min, 'panel', v_notas, c.usuario
    from public.negocios n where n.id = c.negocio
    returning id into v_cita;
  exception when exclusion_violation then
    raise exception 'Esa hora se acaba de ocupar. Elige otra.' using errcode = 'P0001';
  end;
  perform privado.reserva_guardar_servicios(v_cita, v_servicios);

  return jsonb_build_object('ok', true, 'cita', privado.panel_cita_json(v_cita));
end
$$;

-- ---------------------------------------------------------------------
-- 6. Mover una cita reservada a otra hora (y, el dueño, a otro barbero).
--    p: { citaId, inicio, barberoId? }
-- ---------------------------------------------------------------------

create or replace function public.panel_cita_mover(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cita public.citas;
  v_barbero uuid;
  v_servicios uuid[];
  v_inicio timestamptz := privado.a_instante(p ->> 'inicio');
  v_hora record;
begin
  select * into c from privado.panel_contexto();
  select * into v_cita from public.citas
   where id = privado.a_uuid(p ->> 'citaId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Esa cita ya no existe.' using errcode = 'P0001';
  end if;
  if not (c.dueno or v_cita.barbero_id = c.barbero) then
    raise exception 'Solo puedes mover las citas de tu agenda.' using errcode = '42501';
  end if;
  if v_cita.estado <> 'reservada' then
    raise exception 'Solo se mueve una cita reservada.' using errcode = 'P0001';
  end if;
  if v_inicio is null then
    raise exception 'Elige la nueva hora.' using errcode = 'P0001';
  end if;
  v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero,
                                     coalesce(privado.a_uuid(p ->> 'barberoId'), v_cita.barbero_id));
  select array_agg(cs.servicio_id order by cs.orden) into v_servicios
  from public.cita_servicios cs where cs.cita_id = v_cita.id;

  perform 1 from public.barberos where id in (v_barbero, v_cita.barbero_id) order by id for no key update;
  select * into v_hora
  from privado.panel_horas_libres(c.negocio, v_barbero, v_servicios, (v_inicio at time zone c.tz)::date, v_cita.id) l
  where l.inicio = v_inicio;
  if not found then
    raise exception 'Esa hora ya no está libre. Elige otra.' using errcode = 'P0001';
  end if;

  begin
    update public.citas
       set barbero_id = v_barbero, inicio = v_inicio, duracion_min = v_hora.duracion_min
     where id = v_cita.id;
  exception when exclusion_violation then
    raise exception 'Esa hora se acaba de ocupar. Elige otra.' using errcode = 'P0001';
  end;
  -- Precio y duración del nuevo día y del nuevo barbero.
  perform privado.reserva_guardar_servicios(v_cita.id, v_servicios);

  return jsonb_build_object('ok', true, 'cita', privado.panel_cita_json(v_cita.id));
end
$$;

-- ---------------------------------------------------------------------
-- 7. Bloqueos de agenda: almuerzo, ausencia, día libre. Sin barbero cierra
--    todo el negocio (solo el dueño). No se bloquea encima de citas.
--    p: { barberoId?, inicio, fin, motivo }      p: { bloqueoId }
-- ---------------------------------------------------------------------

create or replace function public.panel_bloqueo_crear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero uuid;
  v_inicio timestamptz := privado.a_instante(p ->> 'inicio');
  v_fin timestamptz := privado.a_instante(p ->> 'fin');
  v_motivo text := nullif(btrim(p ->> 'motivo'), '');
  v_citas integer;
  v_id uuid;
begin
  select * into c from privado.panel_contexto();
  if p ->> 'barberoId' is null then
    if not c.dueno then
      raise exception 'Solo el dueño puede cerrar todo el negocio.' using errcode = '42501';
    end if;
  else
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
  end if;
  if v_inicio is null or v_fin is null or v_fin <= v_inicio then
    raise exception 'La hora final debe ser después de la inicial.' using errcode = 'P0001';
  end if;
  if v_fin - v_inicio > interval '62 days' then
    raise exception 'Un bloqueo dura máximo 62 días.' using errcode = 'P0001';
  end if;
  if v_motivo is null or length(v_motivo) > 200 then
    raise exception 'Escribe el motivo del bloqueo (máximo 200 caracteres).' using errcode = 'P0001';
  end if;

  select count(*) into v_citas
  from public.citas ci
  where ci.negocio_id = c.negocio
    and (v_barbero is null or ci.barbero_id = v_barbero)
    and ci.estado in ('reservada', 'en_curso')
    and tstzrange(ci.inicio, ci.inicio + make_interval(mins => ci.duracion_min), '[)') && tstzrange(v_inicio, v_fin, '[)');
  if v_citas > 0 then
    raise exception 'Hay % % en ese tramo. Muévelas o cancélalas antes de bloquearlo.',
      v_citas, case when v_citas = 1 then 'cita' else 'citas' end
      using errcode = 'P0001';
  end if;

  insert into public.bloqueos (negocio_id, barbero_id, inicio, fin, motivo, creado_por)
  values (c.negocio, v_barbero, v_inicio, v_fin, v_motivo, c.usuario)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

create or replace function public.panel_bloqueo_quitar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_bloqueo public.bloqueos;
begin
  select * into c from privado.panel_contexto();
  select * into v_bloqueo from public.bloqueos
   where id = privado.a_uuid(p ->> 'bloqueoId') and negocio_id = c.negocio;
  if not found then
    raise exception 'Ese bloqueo ya no existe.' using errcode = 'P0001';
  end if;
  if not (c.dueno or (v_bloqueo.barbero_id is not null and v_bloqueo.barbero_id = c.barbero)) then
    raise exception 'Solo puedes quitar los bloqueos de tu agenda.' using errcode = '42501';
  end if;
  delete from public.bloqueos where id = v_bloqueo.id;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 8. Horario semanal de los barberos (solo el dueño).
--    p: { barberoId, aceptaReservas, franjas: [{ dia, inicio, fin }] }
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
  update public.barberos set acepta_reservas = (p ->> 'aceptaReservas')::boolean where id = v_barbero;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 9. Clientes en el mostrador: buscar por nombre o celular y crear en dos
--    campos. Del celular solo se devuelven los últimos 4 dígitos.
--    p: { q }      p: { nombre, telefono? }
-- ---------------------------------------------------------------------

create or replace function public.panel_clientes_buscar(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_q text := btrim(coalesce(p ->> 'q', ''));
  v_digitos text := regexp_replace(v_q, '[^0-9]', '', 'g');
  v_norm text := privado.normalizar_texto(v_q);
  v_por_telefono boolean;
begin
  select * into c from privado.panel_contexto();
  if length(v_q) > 80 then
    raise exception 'La búsqueda es muy larga.' using errcode = 'P0001';
  end if;
  v_por_telefono := length(v_digitos) >= 4 and v_digitos = regexp_replace(v_q, '[\s().+-]', '', 'g');
  if not v_por_telefono and length(v_norm) < 2 then
    return jsonb_build_object('clientes', '[]'::jsonb);
  end if;

  return jsonb_build_object('clientes', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nombre', x.nombre, 'telefonoFinal', x.final,
                                        'ultimaVisita', x.ultima, 'autorizacion', x.autorizacion)
                     order by x.rango, x.parecido desc, x.ultima desc nulls last, x.nombre)
    from (
      select cl.id, cl.nombre, right(cl.telefono, 4) as final, cl.autorizacion_estado as autorizacion,
             (select max(v.fecha) from public.visitas v where v.cliente_id = cl.id and v.estado = 'cobrada') as ultima,
             case
               when v_por_telefono then 0
               when cl.nombre_normalizado like v_norm || '%' then 1
               when cl.nombre_normalizado like '% ' || v_norm || '%' then 2
               else 3
             end as rango,
             case when v_por_telefono then 1 else extensions.similarity(cl.nombre_normalizado, v_norm) end as parecido
      from public.clientes cl
      where cl.negocio_id = c.negocio
        and cl.fusionado_en_id is null
        and (
          (v_por_telefono and cl.telefono like '%' || v_digitos || '%')
          or (not v_por_telefono and (cl.nombre_normalizado like '%' || v_norm || '%'
                                      or cl.nombre_normalizado operator(extensions.%) v_norm))
        )
      order by rango, parecido desc
      limit 10
    ) x
  ), '[]'::jsonb));
end
$$;

create or replace function public.panel_cliente_crear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_telefono text := nullif(privado.telefono_normalizado(p ->> 'telefono'), '');
  v_id uuid;
begin
  select * into c from privado.panel_contexto();
  if length(v_nombre) not between 2 and 80 or v_nombre !~ '[[:alpha:]]' then
    raise exception 'Escribe el nombre del cliente.' using errcode = 'P0001';
  end if;
  if v_telefono is not null and v_telefono !~ '^3[0-9]{9}$' then
    raise exception 'El celular debe tener 10 dígitos y empezar por 3.' using errcode = 'P0001';
  end if;
  insert into public.clientes (negocio_id, nombre, telefono, origen)
  values (c.negocio, v_nombre, v_telefono, 'mostrador')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'cliente', jsonb_build_object(
    'id', v_id, 'nombre', v_nombre, 'telefonoFinal', right(v_telefono, 4), 'autorizacion', 'pendiente'));
end
$$;

-- Autorización de datos dada o negada en el mostrador.
-- p: { clienteId, decision: 'otorgada' | 'denegada', politica: { version, texto } }
create or replace function public.panel_autorizacion(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
  v_decision text := p ->> 'decision';
  v_version text := btrim(coalesce(p -> 'politica' ->> 'version', ''));
  v_texto text := btrim(coalesce(p -> 'politica' ->> 'texto', ''));
  v_politica uuid;
begin
  select * into c from privado.panel_contexto();
  if not exists (select 1 from public.clientes cl where cl.id = v_cliente and cl.negocio_id = c.negocio) then
    raise exception 'Ese cliente ya no existe.' using errcode = 'P0001';
  end if;
  if v_decision not in ('otorgada', 'denegada') then
    raise exception 'Indica si el cliente autoriza o no.' using errcode = 'P0001';
  end if;
  if length(v_version) not between 1 and 20 or length(v_texto) = 0 then
    raise exception 'Falta el texto de la política de datos.' using errcode = 'P0001';
  end if;
  insert into public.politicas_datos (negocio_id, version, texto)
  values (c.negocio, v_version, v_texto)
  on conflict (negocio_id, version) do nothing;
  select id into v_politica from public.politicas_datos
   where negocio_id = c.negocio and version = v_version and texto = v_texto;
  if v_politica is null then
    raise exception 'La política de datos % ya existe con otro texto: cambia la versión.', v_version
      using errcode = 'P0001';
  end if;
  insert into public.consentimientos (negocio_id, cliente_id, politica_id, decision, canal, registrado_por)
  values (c.negocio, v_cliente, v_politica, v_decision, 'mostrador', c.usuario);
  return jsonb_build_object('ok', true, 'autorizacion', v_decision);
end
$$;

-- ---------------------------------------------------------------------
-- 10. Cobro de la visita.
-- ---------------------------------------------------------------------

-- Lo que necesita la pantalla de cobro: catálogo con el precio de hoy para
-- el barbero, productos, métodos de pago, si la caja está abierta y la cita.
-- p: { citaId? , barberoId?, clienteId? }
create or replace function public.panel_cobro_preparar(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_cita public.citas;
  v_barbero uuid;
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
begin
  select * into c from privado.panel_contexto();
  if p ? 'citaId' then
    select * into v_cita from public.citas where id = privado.a_uuid(p ->> 'citaId') and negocio_id = c.negocio;
    if not found then
      raise exception 'Esa cita ya no existe.' using errcode = 'P0001';
    end if;
    if not (c.dueno or v_cita.barbero_id = c.barbero) then
      raise exception 'Solo puedes cobrar las citas de tu agenda.' using errcode = '42501';
    end if;
    v_cliente := coalesce(v_cita.cliente_id, v_cliente);
  end if;
  v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero,
                                     coalesce(privado.a_uuid(p ->> 'barberoId'), v_cita.barbero_id));

  return jsonb_build_object(
    'fecha', c.hoy,
    'barbero', (select jsonb_build_object('id', b.id, 'nombre', b.nombre) from public.barberos b where b.id = v_barbero),
    'barberos', case when c.dueno then coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
      from public.barberos b where b.negocio_id = c.negocio and b.activo
    ), '[]'::jsonb) else '[]'::jsonb end,
    'cliente', (
      select jsonb_build_object('id', cl.id, 'nombre', cl.nombre, 'telefonoFinal', right(cl.telefono, 4),
                                'autorizacion', cl.autorizacion_estado)
      from public.clientes cl where cl.id = v_cliente and cl.negocio_id = c.negocio
    ),
    'cita', case when v_cita.id is not null then jsonb_build_object(
      'id', v_cita.id,
      'inicio', v_cita.inicio,
      'estado', v_cita.estado,
      'servicios', coalesce((
        select jsonb_agg(jsonb_build_object('id', cs.servicio_id, 'precio', cs.precio) order by cs.orden)
        from public.cita_servicios cs where cs.cita_id = v_cita.id
      ), '[]'::jsonb),
      'venta', (select jsonb_build_object('numero', v.numero, 'total', v.total)
                  from public.visitas v where v.cita_id = v_cita.id and v.estado <> 'anulada')
    ) end,
    'servicios', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'precio', x.precio,
                                          'duracionMin', x.duracion_min) order by s.orden, s.nombre)
      from public.servicios s
      cross join lateral privado.servicio_en_fecha(s.id, v_barbero, c.hoy) x
      where s.negocio_id = c.negocio and x.ofrecido
    ), '[]'::jsonb),
    'productos', coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'nombre', pr.nombre, 'precio', pr.precio) order by pr.orden, pr.nombre)
      from public.productos pr where pr.negocio_id = c.negocio and pr.activo
    ), '[]'::jsonb),
    'metodos', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'esEfectivo', m.es_efectivo)
                       order by m.orden, m.es_efectivo desc, m.nombre)
      from public.metodos_pago m where m.negocio_id = c.negocio and m.activo
    ), '[]'::jsonb),
    'cajaAbierta', exists (select 1 from public.caja_sesiones cs where cs.negocio_id = c.negocio and cs.estado = 'abierta')
  );
end
$$;

-- Cobra la visita en una sola transacción: crea la venta con sus líneas
-- (precio y comisión congelados), descuenta el inventario, registra la
-- propina, los pagos (el efectivo entra a la caja abierta) y el vale, y
-- cierra la cita. Los disparadores comprueban que los pagos cubran
-- exactamente el total más la propina.
-- p: {
--   citaId?, barberoId?, clienteId?,
--   lineas: [{ tipo: 'servicio', servicioId, precio, motivoPrecio? }
--          | { tipo: 'producto', productoId, cantidad, precio?, motivoPrecio? }],
--   propina?: { monto, metodoPagoId },
--   pagos: [{ metodoPagoId, monto }],
--   vale?: { monto }
-- }
create or replace function public.panel_cobrar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cita public.citas;
  v_barbero uuid;
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
  v_caja uuid;
  v_visita uuid;
  v_numero bigint;
  v_total bigint := 0;
  v_propina bigint := coalesce(privado.a_entero(p -> 'propina' ->> 'monto'), 0);
  v_metodo_propina public.metodos_pago;
  v_vale bigint := coalesce(privado.a_entero(p -> 'vale' ->> 'monto'), 0);
  v_pagado bigint := 0;
  v_efectivo bigint := 0;
  v_hay_efectivo boolean := false;
  l jsonb;
  pg jsonb;
  v_servicio uuid;
  v_producto public.productos;
  v_metodo public.metodos_pago;
  v_cantidad bigint;
  v_precio bigint;
  v_referencia bigint;
  v_motivo text;
  v_nombre text;
  v_pct numeric(5,2);
  v_ofrecido boolean;
  v_linea uuid;
  v_costo bigint;
  v_comision_tipo text;
  v_comision_pct numeric(5,2);
  v_comision bigint;
  v_movimiento uuid;
begin
  select * into c from privado.panel_contexto();

  if p ? 'citaId' then
    select * into v_cita from public.citas
     where id = privado.a_uuid(p ->> 'citaId') and negocio_id = c.negocio
     for update;
    if not found then
      raise exception 'Esa cita ya no existe.' using errcode = 'P0001';
    end if;
    if not (c.dueno or v_cita.barbero_id = c.barbero) then
      raise exception 'Solo puedes cobrar las citas de tu agenda.' using errcode = '42501';
    end if;
    -- Una cita tiene a lo sumo una venta (aunque se haya anulado).
    if exists (select 1 from public.visitas v where v.cita_id = v_cita.id) then
      raise exception 'Esta cita ya se cobró.' using errcode = 'P0001';
    end if;
    if v_cita.estado not in ('reservada', 'en_curso') then
      raise exception 'Esta cita ya no está activa: cóbrala con «Atender ahora».' using errcode = 'P0001';
    end if;
    v_cliente := coalesce(v_cita.cliente_id, v_cliente);
  end if;
  v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero,
                                     coalesce(privado.a_uuid(p ->> 'barberoId'), v_cita.barbero_id));
  if v_cliente is not null and not exists (
    select 1 from public.clientes cl where cl.id = v_cliente and cl.negocio_id = c.negocio and cl.fusionado_en_id is null
  ) then
    raise exception 'Ese cliente ya no existe.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'lineas') <> 'array' or jsonb_array_length(p -> 'lineas') not between 1 and 30 then
    raise exception 'Agrega al menos un servicio o producto.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'pagos') <> 'array' or jsonb_array_length(p -> 'pagos') not between 1 and 4 then
    raise exception 'Indica cómo paga el cliente.' using errcode = 'P0001';
  end if;
  if (p -> 'propina' ->> 'monto') is not null and privado.a_entero(p -> 'propina' ->> 'monto') is null
     or (p -> 'vale' ->> 'monto') is not null and privado.a_entero(p -> 'vale' ->> 'monto') is null then
    raise exception 'Los valores deben ser pesos enteros, sin decimales.' using errcode = 'P0001';
  end if;

  select id into v_caja from public.caja_sesiones
   where negocio_id = c.negocio and estado = 'abierta'
   for share;

  insert into public.visitas (negocio_id, fecha, barbero_id, cliente_id, cita_id, creado_por, observaciones)
  values (c.negocio, c.hoy, v_barbero, v_cliente, v_cita.id, c.usuario, nullif(btrim(p ->> 'observaciones'), ''))
  returning id, numero into v_visita, v_numero;

  -- Líneas de la venta
  for l in select * from jsonb_array_elements(p -> 'lineas') loop
    v_motivo := nullif(btrim(l ->> 'motivoPrecio'), '');
    if length(v_motivo) > 200 then
      raise exception 'El motivo del cambio de precio es muy largo.' using errcode = 'P0001';
    end if;

    if l ->> 'tipo' = 'servicio' then
      v_servicio := privado.a_uuid(l ->> 'servicioId');
      select s.nombre, x.precio, x.ofrecido, coalesce(bs.comision_pct, s.comision_pct, b.comision_servicios_pct)
        into v_nombre, v_referencia, v_ofrecido, v_pct
      from public.servicios s
      join public.barberos b on b.id = v_barbero
      left join public.barbero_servicios bs on bs.barbero_id = b.id and bs.servicio_id = s.id
      cross join lateral privado.servicio_en_fecha(s.id, v_barbero, c.hoy) x
      where s.id = v_servicio and s.negocio_id = c.negocio;
      if not coalesce(v_ofrecido, false) then
        raise exception 'Uno de los servicios no se ofrece hoy con este barbero.' using errcode = 'P0001';
      end if;
      -- El precio de referencia de un servicio de la cita es el que se le dio al cliente al reservar.
      select coalesce((select cs.precio from public.cita_servicios cs
                        where cs.cita_id = v_cita.id and cs.servicio_id = v_servicio), v_referencia)
        into v_referencia;
      v_cantidad := 1;
      v_precio := coalesce(privado.a_entero(l ->> 'precio'), v_referencia);
      if (l ->> 'precio') is not null and privado.a_entero(l ->> 'precio') is null then
        raise exception 'Los precios deben ser pesos enteros, sin decimales.' using errcode = 'P0001';
      end if;
      if v_pct = 0 then
        v_comision_tipo := 'ninguna'; v_comision_pct := null; v_comision := 0;
      else
        v_comision_tipo := 'porcentaje'; v_comision_pct := v_pct; v_comision := round(v_precio * v_pct / 100);
      end if;
      if v_precio <> v_referencia and length(coalesce(v_motivo, '')) < 3 then
        raise exception 'Escribe el motivo del cambio de precio de %.', v_nombre using errcode = 'P0001';
      end if;
      insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, cantidad,
                                       precio_unitario, precio_catalogo, motivo_precio,
                                       comision_tipo, comision_pct, comision_monto)
      values (c.negocio, v_visita, 'servicio', v_servicio, v_nombre, v_barbero, 1,
              v_precio, v_referencia, case when v_precio <> v_referencia then v_motivo end,
              v_comision_tipo, v_comision_pct, v_comision);

    elsif l ->> 'tipo' = 'producto' then
      select * into v_producto from public.productos
       where id = privado.a_uuid(l ->> 'productoId') and negocio_id = c.negocio and activo;
      if not found then
        raise exception 'Uno de los productos ya no está disponible.' using errcode = 'P0001';
      end if;
      v_cantidad := coalesce(privado.a_entero(l ->> 'cantidad'), 0);
      if v_cantidad not between 1 and 100 then
        raise exception 'La cantidad de % debe estar entre 1 y 100.', v_producto.nombre using errcode = 'P0001';
      end if;
      if (l ->> 'precio') is not null and privado.a_entero(l ->> 'precio') is null then
        raise exception 'Los precios deben ser pesos enteros, sin decimales.' using errcode = 'P0001';
      end if;
      v_referencia := v_producto.precio;
      v_precio := coalesce(privado.a_entero(l ->> 'precio'), v_referencia);
      if v_precio <> v_referencia and length(coalesce(v_motivo, '')) < 3 then
        raise exception 'Escribe el motivo del cambio de precio de %.', v_producto.nombre using errcode = 'P0001';
      end if;
      case v_producto.comision_tipo
        when 'porcentaje' then
          v_comision_tipo := 'porcentaje'; v_comision_pct := v_producto.comision_pct;
          v_comision := round(v_cantidad * v_precio * v_producto.comision_pct / 100);
        when 'monto_fijo' then
          v_comision_tipo := 'monto_fijo'; v_comision_pct := null; v_comision := v_producto.comision_monto * v_cantidad;
        else
          v_comision_tipo := 'ninguna'; v_comision_pct := null; v_comision := 0;
      end case;
      insert into public.lineas_venta (negocio_id, visita_id, tipo, producto_id, descripcion, barbero_id, cantidad,
                                       precio_unitario, precio_catalogo, motivo_precio,
                                       comision_tipo, comision_pct, comision_monto)
      values (c.negocio, v_visita, 'producto', v_producto.id, v_producto.nombre, v_barbero, v_cantidad,
              v_precio, v_referencia, case when v_precio <> v_referencia then v_motivo end,
              v_comision_tipo, v_comision_pct, v_comision)
      returning id into v_linea;
      select pc.costo into v_costo from public.productos_costos pc where pc.producto_id = v_producto.id;
      if v_costo is not null then
        insert into public.lineas_venta_costos (linea_id, negocio_id, costo_unitario) values (v_linea, c.negocio, v_costo);
      end if;
      if v_producto.controla_inventario then
        insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, costo_unitario, linea_venta_id, creado_por)
        values (c.negocio, v_producto.id, 'venta', -v_cantidad, v_costo, v_linea, c.usuario);
      end if;
    else
      raise exception 'Hay una línea de la venta que no es servicio ni producto.' using errcode = 'P0001';
    end if;
    v_total := v_total + v_cantidad * v_precio;
  end loop;

  -- Pagos
  for pg in select * from jsonb_array_elements(p -> 'pagos') loop
    select * into v_metodo from public.metodos_pago
     where id = privado.a_uuid(pg ->> 'metodoPagoId') and negocio_id = c.negocio and activo;
    if not found then
      raise exception 'Ese medio de pago ya no está disponible.' using errcode = 'P0001';
    end if;
    if coalesce(privado.a_entero(pg ->> 'monto'), 0) <= 0 then
      raise exception 'Cada pago debe ser mayor que cero, en pesos enteros.' using errcode = 'P0001';
    end if;
    if v_metodo.es_efectivo then
      if v_caja is null then
        raise exception 'La caja está cerrada. Ábrela para recibir efectivo.' using errcode = 'P0001';
      end if;
      v_hay_efectivo := true;
      v_efectivo := v_efectivo + (pg ->> 'monto')::bigint;
    end if;
    insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto, caja_sesion_id, creado_por)
    values (c.negocio, v_visita, v_metodo.id, (pg ->> 'monto')::bigint,
            case when v_metodo.es_efectivo then v_caja end, c.usuario);
    v_pagado := v_pagado + (pg ->> 'monto')::bigint;
  end loop;

  -- Propina: la de efectivo se entrega en mano y no pasa por la liquidación;
  -- la que llega por otro medio se le paga al barbero al liquidar.
  if v_propina > 0 then
    select * into v_metodo_propina from public.metodos_pago
     where id = privado.a_uuid(p -> 'propina' ->> 'metodoPagoId') and negocio_id = c.negocio and activo;
    if not found then
      raise exception 'Indica con qué medio pagó la propina.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from jsonb_array_elements(p -> 'pagos') x
                    where privado.a_uuid(x ->> 'metodoPagoId') = v_metodo_propina.id) then
      raise exception 'La propina debe ir en uno de los medios con los que paga el cliente.' using errcode = 'P0001';
    end if;
    insert into public.propinas (negocio_id, visita_id, barbero_id, fecha, monto, metodo_pago_id, se_liquida, creado_por)
    values (c.negocio, v_visita, v_barbero, c.hoy, v_propina, v_metodo_propina.id, not v_metodo_propina.es_efectivo, c.usuario);
  end if;

  if v_pagado <> v_total + v_propina then
    raise exception 'Los pagos suman % y deberían sumar % (venta % más propina %).',
      privado.pesos(v_pagado), privado.pesos(v_total + v_propina), privado.pesos(v_total), privado.pesos(v_propina)
      using errcode = 'P0001';
  end if;

  -- Vale: efectivo que el barbero saca de la caja y se le descuenta al liquidar.
  if v_vale > 0 then
    if v_caja is null then
      raise exception 'La caja está cerrada: ábrela para entregar un vale.' using errcode = 'P0001';
    end if;
    if v_vale > 2000000 then
      raise exception 'Un vale no puede pasar de $ 2.000.000.' using errcode = 'P0001';
    end if;
    insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto, barbero_id, creado_por)
    values (c.negocio, v_caja, 'vale', v_vale, 'Vale', v_barbero, c.usuario)
    returning id into v_movimiento;
    insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, caja_movimiento_id, creado_por)
    values (c.negocio, v_barbero, 'vale', v_vale, c.hoy, 'Vale', v_movimiento, c.usuario);
  end if;

  update public.visitas
     set estado = 'cobrada', total = v_total, cobrada_en = now(), cobrada_por = c.usuario,
         caja_sesion_id = case when v_hay_efectivo then v_caja end
   where id = v_visita;

  if v_cita.id is not null then
    update public.citas set estado = 'completada' where id = v_cita.id;
  end if;

  return jsonb_build_object('ok', true, 'venta', jsonb_build_object(
    'id', v_visita, 'numero', v_numero, 'total', v_total, 'propina', v_propina, 'pagado', v_pagado,
    'efectivo', v_efectivo, 'vale', v_vale));
end
$$;

-- Pesos con separador de miles para los mensajes: 35000 → "$ 35.000".
create or replace function privado.pesos(p_valor bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select '$ ' || replace(to_char(p_valor, 'FM999G999G999G999'), ',', '.')
$$;

-- ---------------------------------------------------------------------
-- 11. Caja: abrir con la base. El cierre y los movimientos manuales
--     llegan en el paso de la caja diaria.
--     p: { base }
-- ---------------------------------------------------------------------

create or replace function public.panel_caja_abrir(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_base bigint := privado.a_entero(p ->> 'base');
  v_id uuid;
begin
  select * into c from privado.panel_contexto();
  if v_base is null or v_base > 10000000 then
    raise exception 'Escribe la base en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
  end if;
  begin
    insert into public.caja_sesiones (negocio_id, fecha, base_inicial, abierta_por)
    values (c.negocio, c.hoy, v_base, c.usuario)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'La caja ya está abierta.' using errcode = 'P0001';
  end;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- ---------------------------------------------------------------------
-- 12. Equipo: usuarios del panel (solo el dueño los ve). Las cuentas y
--     las contraseñas las crea el servidor con la llave secreta y después
--     llama equipo_registrar, que solo puede usar el servidor.
-- ---------------------------------------------------------------------

create or replace function public.panel_equipo(p jsonb)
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
    raise exception 'Solo el dueño administra el equipo.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'usuarios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id,
        'nombre', u.nombre,
        'usuario', u.nombre_usuario,
        'activo', u.activo,
        'debeCambiarContrasena', u.debe_cambiar_contrasena,
        'dueno', exists (select 1 from public.usuario_roles r where r.usuario_id = u.id and r.rol = 'dueno'),
        'barbero', (select jsonb_build_object('id', b.id, 'nombre', b.nombre)
                      from public.barberos b
                      join public.usuario_roles r on r.usuario_id = u.id and r.rol = 'barbero'
                     where b.usuario_id = u.id),
        'soyYo', u.id = c.usuario
      ) order by u.activo desc, u.nombre)
      from public.usuarios u
      where u.negocio_id = c.negocio
    ), '[]'::jsonb),
    'barberosSinUsuario', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
      from public.barberos b
      where b.negocio_id = c.negocio and b.activo and b.usuario_id is null
    ), '[]'::jsonb)
  );
end
$$;

-- Registra en el negocio un usuario ya creado en Supabase Auth.
-- p: { negocioId, usuarioId, nombre, usuario, dueno, barbero: null | { id } | { nombre, slug } }
create or replace function public.equipo_registrar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_negocio uuid := privado.a_uuid(p ->> 'negocioId');
  v_usuario uuid := privado.a_uuid(p ->> 'usuarioId');
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_login text := lower(btrim(coalesce(p ->> 'usuario', '')));
  v_dueno boolean := coalesce((p ->> 'dueno')::boolean, false);
  v_barbero uuid;
begin
  if not exists (select 1 from public.negocios where id = v_negocio) then
    raise exception 'El negocio no existe.' using errcode = 'P0001';
  end if;
  if length(v_nombre) not between 2 and 80 then
    raise exception 'Escribe el nombre de la persona.' using errcode = 'P0001';
  end if;
  if v_login !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'El usuario debe tener de 3 a 30 letras sin tildes, números, punto o guion.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.usuarios where nombre_usuario = v_login) then
    raise exception 'Ese usuario ya existe: elige otro.' using errcode = 'P0001';
  end if;
  if not v_dueno and jsonb_typeof(p -> 'barbero') is distinct from 'object' then
    raise exception 'Elige al menos un rol: dueño o barbero.' using errcode = 'P0001';
  end if;

  insert into public.usuarios (id, negocio_id, nombre, nombre_usuario, debe_cambiar_contrasena)
  values (v_usuario, v_negocio, v_nombre, v_login, true);
  if v_dueno then
    insert into public.usuario_roles (negocio_id, usuario_id, rol) values (v_negocio, v_usuario, 'dueno');
  end if;

  if jsonb_typeof(p -> 'barbero') = 'object' then
    if p -> 'barbero' ? 'id' then
      update public.barberos set usuario_id = v_usuario
       where id = privado.a_uuid(p -> 'barbero' ->> 'id') and negocio_id = v_negocio and usuario_id is null
      returning id into v_barbero;
      if v_barbero is null then
        raise exception 'Ese barbero ya tiene usuario o no existe.' using errcode = 'P0001';
      end if;
    else
      begin
        insert into public.barberos (negocio_id, usuario_id, nombre, slug, orden)
        values (v_negocio, v_usuario, btrim(p -> 'barbero' ->> 'nombre'), p -> 'barbero' ->> 'slug',
                (select coalesce(max(orden), 0) + 1 from public.barberos where negocio_id = v_negocio))
        returning id into v_barbero;
      exception when unique_violation then
        raise exception 'Ya hay un barbero con esa dirección de reservas.' using errcode = 'P0001';
      when check_violation then
        raise exception 'Revisa el nombre del barbero.' using errcode = 'P0001';
      end;
    end if;
    insert into public.usuario_roles (negocio_id, usuario_id, rol) values (v_negocio, v_usuario, 'barbero');
  end if;
  return jsonb_build_object('ok', true, 'barberoId', v_barbero);
end
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

revoke all on function
  public.panel_yo(), public.panel_agenda(jsonb), public.panel_cita_accion(jsonb), public.panel_horas(jsonb),
  public.panel_cita_crear(jsonb), public.panel_cita_mover(jsonb), public.panel_bloqueo_crear(jsonb),
  public.panel_bloqueo_quitar(jsonb), public.panel_horarios(jsonb), public.panel_horario_guardar(jsonb),
  public.panel_clientes_buscar(jsonb), public.panel_cliente_crear(jsonb), public.panel_autorizacion(jsonb),
  public.panel_cobro_preparar(jsonb), public.panel_cobrar(jsonb), public.panel_caja_abrir(jsonb),
  public.panel_equipo(jsonb), public.equipo_registrar(jsonb)
from public, anon, authenticated;

grant execute on function
  public.panel_yo(), public.panel_agenda(jsonb), public.panel_cita_accion(jsonb), public.panel_horas(jsonb),
  public.panel_cita_crear(jsonb), public.panel_cita_mover(jsonb), public.panel_bloqueo_crear(jsonb),
  public.panel_bloqueo_quitar(jsonb), public.panel_horarios(jsonb), public.panel_horario_guardar(jsonb),
  public.panel_clientes_buscar(jsonb), public.panel_cliente_crear(jsonb), public.panel_autorizacion(jsonb),
  public.panel_cobro_preparar(jsonb), public.panel_cobrar(jsonb), public.panel_caja_abrir(jsonb),
  public.panel_equipo(jsonb)
to authenticated;

grant execute on function public.equipo_registrar(jsonb) to service_role;
