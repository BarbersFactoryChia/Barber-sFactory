-- =====================================================================
-- Barber's Factory · 15 · Fase 3: crecer.
--
--   * Campañas a mano por WhatsApp: cumpleaños de la semana y clientes que
--     no vuelven. Solo aparecen los clientes que autorizaron el uso de sus
--     datos (Ley 1581 de 2012) y tienen un celular válido; cada envío queda
--     registrado para no escribirle dos veces a la misma persona. No hay
--     envíos automáticos ni masivos.
--   * Fidelización: tarjeta de sellos. Cada N visitas cobradas desde que se
--     activó el programa, el cliente gana el premio que el dueño defina. El
--     panel avisa en el cobro y en la ficha, y el canje queda registrado.
--
-- Fuera de alcance por decisión del negocio: recordatorios automáticos y
-- fondo de ahorro de los barberos.
-- =====================================================================

alter table public.negocios
  add column fidelidad_visitas integer check (fidelidad_visitas between 2 and 50),
  add column fidelidad_premio text check (length(btrim(fidelidad_premio)) between 3 and 120),
  add column fidelidad_desde date,
  add column campana_dias_sin_volver integer not null default 45 check (campana_dias_sin_volver between 15 and 365),
  add constraint negocios_fidelidad_completa check ((fidelidad_visitas is null) = (fidelidad_premio is null));

create table public.fidelidad_canjes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  cliente_id uuid not null,
  visitas integer not null check (visitas > 0),
  premio text not null check (length(btrim(premio)) between 1 and 120),
  canjeado_en timestamptz not null default now(),
  canjeado_por uuid references public.usuarios (id) on delete set null,
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  unique (negocio_id, id),
  foreign key (negocio_id, cliente_id) references public.clientes (negocio_id, id),
  constraint fidelidad_anulacion_con_motivo check (
    anulado_en is null or length(btrim(coalesce(motivo_anulacion, ''))) >= 5
  )
);
alter table public.fidelidad_canjes enable row level security;
create index fidelidad_canjes_cliente on public.fidelidad_canjes (cliente_id, canjeado_en desc);
create trigger proteger before update or delete on public.fidelidad_canjes
  for each row execute function privado.proteger_registro('anulado_en,anulado_por,motivo_anulacion');
create trigger auditar after insert or update or delete on public.fidelidad_canjes
  for each row execute function privado.auditar();
create policy dueno_gestiona on public.fidelidad_canjes
  for all to authenticated
  using (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()))
  with check (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()));
revoke all on public.fidelidad_canjes from anon, authenticated;
grant select on public.fidelidad_canjes to authenticated;
revoke truncate on public.fidelidad_canjes from service_role;

-- La configuración nueva del negocio la cambia el dueño por función, no
-- editando la tabla.

-- ---------------------------------------------------------------------
-- Estado de la tarjeta de sellos de un cliente (con sus fusionados).
-- ---------------------------------------------------------------------

create or replace function privado.fidelidad_estado(p_cliente uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cl as (
    select c.id, coalesce(c.fusionado_en_id, c.id) as raiz, c.negocio_id from public.clientes c where c.id = p_cliente
  ),
  n as (
    select ng.fidelidad_visitas as cada, ng.fidelidad_premio as premio, ng.fidelidad_desde as desde
    from public.negocios ng join cl on cl.negocio_id = ng.id
  ),
  ultimo as (
    select max(fc.canjeado_en) as en
    from public.fidelidad_canjes fc join cl on fc.cliente_id = cl.raiz
    where fc.anulado_en is null
  ),
  cuenta as (
    select count(*)::integer as visitas
    from public.visitas v, n, ultimo, cl
    where v.cliente_id in (select x.id from public.clientes x where x.id = cl.raiz or x.fusionado_en_id = cl.raiz)
      and v.estado = 'cobrada'
      and n.desde is not null and v.fecha >= n.desde
      and (ultimo.en is null or v.cobrada_en > ultimo.en)
  )
  select case when n.cada is null then jsonb_build_object('activa', false)
  else jsonb_build_object(
    'activa', true,
    'cada', n.cada,
    'premio', n.premio,
    'visitas', least(cuenta.visitas, n.cada),
    'faltan', greatest(n.cada - cuenta.visitas, 0),
    'leToca', cuenta.visitas >= n.cada,
    'canjes', (select count(*) from public.fidelidad_canjes fc, cl where fc.cliente_id = cl.raiz and fc.anulado_en is null)
  ) end
  from n, cuenta
$$;

-- ---------------------------------------------------------------------
-- 1. Lo que necesita la pantalla «Crecer» (solo el dueño).
--    p: {}
-- ---------------------------------------------------------------------

create or replace function public.panel_crecer(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_neg public.negocios;
  v_anio text;
  v_mes text;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona las campañas.' using errcode = '42501';
  end if;
  select * into v_neg from public.negocios where id = c.negocio;
  v_anio := to_char(c.hoy, 'YYYY');
  v_mes := to_char(c.hoy, 'YYYY-MM');

  return (
    with clientes as (
      select cl.*
      from public.clientes cl
      where cl.negocio_id = c.negocio and cl.fusionado_en_id is null
    ),
    agg as (
      select coalesce(cl.fusionado_en_id, cl.id) as raiz, count(*)::integer as visitas, max(v.fecha) as ultima,
             min(v.fecha) as primera
      from public.visitas v join public.clientes cl on cl.id = v.cliente_id
      where v.negocio_id = c.negocio and v.estado = 'cobrada'
      group by 1
    ),
    -- Cumpleaños de hoy a 6 días (el 29 de febrero cuenta el 28 en años no bisiestos).
    cumple as (
      select cl.*, d.dias as en_dias
      from clientes cl
      cross join lateral (
        select min(g)::integer as dias
        from generate_series(0, 6) g
        where extract(month from c.hoy + g) = cl.cumple_mes
          and (extract(day from c.hoy + g) = cl.cumple_dia
               or (cl.cumple_mes = 2 and cl.cumple_dia = 29 and extract(day from c.hoy + g) = 28
                   and extract(day from (make_date(extract(year from c.hoy + g)::integer, 3, 1) - 1)) = 28))
      ) d
      where cl.cumple_dia is not null and d.dias is not null
    ),
    sin_volver as (
      select cl.*, a.visitas, a.ultima, c.hoy - a.ultima as dias_sin_venir,
             case when a.visitas > 1 then round((a.ultima - a.primera)::numeric / (a.visitas - 1))::integer end as frecuencia
      from clientes cl join agg a on a.raiz = cl.id
      where a.visitas >= 2
        and c.hoy - a.ultima > v_neg.campana_dias_sin_volver
        and c.hoy - a.ultima <= 365
    )
    select jsonb_build_object(
      'hoy', c.hoy,
      'negocio', v_neg.nombre,
      'config', jsonb_build_object(
        'fidelidadVisitas', v_neg.fidelidad_visitas,
        'fidelidadPremio', v_neg.fidelidad_premio,
        'fidelidadDesde', v_neg.fidelidad_desde,
        'diasSinVolver', v_neg.campana_dias_sin_volver
      ),
      'cumpleanos', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', x.id, 'nombre', x.nombre, 'telefono', x.telefono, 'dia', x.cumple_dia, 'mes', x.cumple_mes,
                 'enDias', x.en_dias,
                 'visitas', coalesce((select a.visitas from agg a where a.raiz = x.id), 0),
                 'enviado', exists (select 1 from public.campanas_envios e
                                     where e.cliente_id = x.id and e.tipo = 'cumpleanos' and e.periodo = v_anio))
               order by x.en_dias, x.nombre)
        from cumple x
        where x.autorizacion_estado = 'otorgada' and x.telefono_valido
      ), '[]'::jsonb),
      'cumpleanosSinAutorizar', (select count(*) from cumple x where not (x.autorizacion_estado = 'otorgada' and x.telefono_valido)),
      'noVuelven', coalesce((
        select jsonb_agg(y.fila order by y.visitas desc, y.dias_sin_venir)
        from (
          select x.visitas, x.dias_sin_venir, jsonb_build_object(
                   'id', x.id, 'nombre', x.nombre, 'telefono', x.telefono, 'visitas', x.visitas,
                   'ultimaVisita', x.ultima, 'diasSinVenir', x.dias_sin_venir, 'frecuenciaDias', x.frecuencia,
                   'enviado', exists (select 1 from public.campanas_envios e
                                       where e.cliente_id = x.id and e.tipo = 'no_vuelve' and e.periodo = v_mes)) as fila
          from sin_volver x
          where x.autorizacion_estado = 'otorgada' and x.telefono_valido
          order by x.visitas desc, x.dias_sin_venir
          limit 100
        ) y
      ), '[]'::jsonb),
      'noVuelvenSinAutorizar', (select count(*) from sin_volver x where not (x.autorizacion_estado = 'otorgada' and x.telefono_valido)),
      'fidelidad', case when v_neg.fidelidad_visitas is null then '[]'::jsonb else coalesce((
        select jsonb_agg(z.fila order by z.nombre)
        from (
          select cl.nombre, jsonb_build_object('id', cl.id, 'nombre', cl.nombre, 'telefono', cl.telefono,
                                               'autorizacion', cl.autorizacion_estado) as fila
          from clientes cl
          join agg a on a.raiz = cl.id and a.ultima >= v_neg.fidelidad_desde
          where (privado.fidelidad_estado(cl.id) ->> 'leToca')::boolean
          limit 60
        ) z
      ), '[]'::jsonb) end
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- 2. Registrar que ya se le escribió (cumpleaños: una vez al año; no
--    vuelve: una vez al mes). p: { clienteId, tipo }
-- ---------------------------------------------------------------------

create or replace function public.panel_campana_marcar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_tipo text := p ->> 'tipo';
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona las campañas.' using errcode = '42501';
  end if;
  if v_tipo is null or v_tipo not in ('cumpleanos', 'no_vuelve') then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clientes where id = v_cliente and negocio_id = c.negocio and fusionado_en_id is null) then
    raise exception 'Ese cliente no existe.' using errcode = 'P0001';
  end if;
  insert into public.campanas_envios (negocio_id, cliente_id, tipo, periodo, enviado_por)
  values (c.negocio, v_cliente, v_tipo,
          case when v_tipo = 'cumpleanos' then to_char(c.hoy, 'YYYY') else to_char(c.hoy, 'YYYY-MM') end, c.usuario)
  on conflict (cliente_id, tipo, periodo) do nothing;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Configurar la fidelización y los días para «no vuelve» (solo el
--    dueño). Sin visitas ni premio, el programa queda apagado.
--    p: { visitas?, premio?, diasSinVolver }
-- ---------------------------------------------------------------------

create or replace function public.panel_crecer_config(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_visitas bigint := privado.a_entero(p ->> 'visitas');
  v_premio text := privado.texto_opcional(p ->> 'premio', 120, 'El premio');
  v_dias bigint := privado.a_entero(p ->> 'diasSinVolver');
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona las campañas.' using errcode = '42501';
  end if;
  if v_dias is null or v_dias not between 15 and 365 then
    raise exception 'Los días para «no vuelve» deben estar entre 15 y 365.' using errcode = 'P0001';
  end if;
  if (v_visitas is null) <> (v_premio is null) then
    raise exception 'Para la tarjeta de sellos escribe las visitas y el premio; para apagarla, deja los dos vacíos.'
      using errcode = 'P0001';
  end if;
  if v_visitas is not null and v_visitas not between 2 and 50 then
    raise exception 'Las visitas para el premio deben estar entre 2 y 50.' using errcode = 'P0001';
  end if;
  if v_premio is not null and length(v_premio) < 3 then
    raise exception 'Escribe el premio.' using errcode = 'P0001';
  end if;
  update public.negocios
     set fidelidad_visitas = v_visitas, fidelidad_premio = v_premio,
         fidelidad_desde = case when v_visitas is null then null else coalesce(fidelidad_desde, c.hoy) end,
         campana_dias_sin_volver = v_dias
   where id = c.negocio;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 4. Tarjeta de sellos de un cliente (desde el cobro o la ficha) y canje.
--    p: { clienteId }
-- ---------------------------------------------------------------------

create or replace function public.panel_fidelidad(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente uuid := privado.a_uuid(p ->> 'clienteId');
begin
  select * into c from privado.panel_contexto();
  if not exists (select 1 from public.clientes where id = v_cliente and negocio_id = c.negocio) then
    raise exception 'Ese cliente no existe.' using errcode = 'P0001';
  end if;
  return privado.fidelidad_estado(v_cliente);
end
$$;

create or replace function public.panel_fidelidad_canjear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente public.clientes;
  v_raiz uuid;
  v_estado jsonb;
begin
  select * into c from privado.panel_contexto();
  select * into v_cliente from public.clientes
   where id = privado.a_uuid(p ->> 'clienteId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese cliente no existe.' using errcode = 'P0001';
  end if;
  v_raiz := coalesce(v_cliente.fusionado_en_id, v_cliente.id);
  v_estado := privado.fidelidad_estado(v_raiz);
  if not coalesce((v_estado ->> 'leToca')::boolean, false) then
    raise exception 'Este cliente todavía no completa su tarjeta.' using errcode = 'P0001';
  end if;
  insert into public.fidelidad_canjes (negocio_id, cliente_id, visitas, premio, canjeado_por)
  values (c.negocio, v_raiz, (v_estado ->> 'cada')::integer, v_estado ->> 'premio', c.usuario);
  return jsonb_build_object('ok', true, 'premio', v_estado ->> 'premio');
end
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

revoke all on function
  public.panel_crecer(jsonb), public.panel_campana_marcar(jsonb), public.panel_crecer_config(jsonb),
  public.panel_fidelidad(jsonb), public.panel_fidelidad_canjear(jsonb), privado.fidelidad_estado(uuid)
from public, anon, authenticated;

grant execute on function
  public.panel_crecer(jsonb), public.panel_campana_marcar(jsonb), public.panel_crecer_config(jsonb),
  public.panel_fidelidad(jsonb), public.panel_fidelidad_canjear(jsonb)
to authenticated;
