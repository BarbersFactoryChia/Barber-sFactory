-- =====================================================================
-- Portada pública y concurso «Modo barbero».
--
-- La portada (/) muestra el horario del local y el ranking del mes del
-- juego. Quien juega deja un apodo (nunca nombre ni celular) y su puntaje;
-- el dueño escribe el premio del mes y puede ocultar un apodo desde el
-- panel. Como el resto de lo público, solo el servidor llama estas
-- funciones (con la llave secreta) y la tabla no se lee directamente.
-- =====================================================================

alter table public.negocios
  add column concurso_premio text
    check (concurso_premio is null or length(btrim(concurso_premio)) between 3 and 120);

create table public.concurso_puntajes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  -- Primer día del mes (en la zona del negocio) al que cuenta el puntaje.
  mes date not null check (extract(day from mes) = 1),
  apodo text not null check (length(apodo) between 2 and 16 and apodo = btrim(apodo)),
  puntaje integer not null check (puntaje between 0 and 1000),
  estrellas smallint not null check (estrellas between 0 and 3),
  pedido text not null check (pedido ~ '^[a-z]+(-[a-z]+)*$' and length(pedido) <= 30),
  -- sha256 de la ficha firmada de la partida: cada partida cuenta una sola vez.
  partida_hash text not null unique check (partida_hash ~ '^[0-9a-f]{64}$'),
  -- Código que solo ve quien jugó (y el dueño en el panel): con él se reclama el premio, porque
  -- el apodo del ranking es público y cualquiera podría decir que es suyo.
  codigo text not null check (codigo ~ '^[A-HJKMNP-Z2-9]{6}$'),
  oculto boolean not null default false,
  creado_en timestamptz not null default now()
);

create index concurso_puntajes_mes on public.concurso_puntajes (negocio_id, mes, puntaje desc);

alter table public.concurso_puntajes enable row level security;
revoke all on public.concurso_puntajes from public, anon, authenticated;
revoke truncate on public.concurso_puntajes from service_role;

-- El mejor puntaje de cada apodo en el mes (sin los ocultos), del mejor al peor.
create or replace function privado.concurso_ranking(p_negocio uuid, p_mes date, p_cuantos integer)
returns table (apodo text, puntaje integer, estrellas smallint)
language sql
stable
set search_path = ''
as $$
  select x.apodo, x.puntaje, x.estrellas
  from (
    select distinct on (lower(c.apodo)) c.apodo, c.puntaje, c.estrellas, c.creado_en
    from public.concurso_puntajes c
    where c.negocio_id = p_negocio and c.mes = p_mes and not c.oculto
    order by lower(c.apodo), c.puntaje desc, c.creado_en
  ) x
  order by x.puntaje desc, x.creado_en
  limit p_cuantos;
$$;

-- ---------------------------------------------------------------------
-- 1. Portada: horario del local, premio y ranking del mes.
--    p: { negocioId? }
-- ---------------------------------------------------------------------
-- El horario sale de los barberos que reciben reservas: por día, la
-- primera hora de entrada y la última de salida.
create or replace function public.sitio_portada(p jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with neg as (
    select n.id, n.concurso_premio, (now() at time zone n.zona_horaria)::date as hoy
    from public.negocios n
    where n.id = privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid)
  ),
  horario as (
    select h.dia_semana, min(h.hora_inicio) as abre, max(h.hora_fin) as cierra
    from neg
    join public.horarios_barbero h
      on h.negocio_id = neg.id and h.barbero_id = any (privado.reserva_barberos(neg.id, null))
    group by h.dia_semana
  )
  select jsonb_build_object(
    'ok', true,
    'hoy', neg.hoy,
    'mes', date_trunc('month', neg.hoy)::date,
    'premio', neg.concurso_premio,
    'horario', coalesce((
      select jsonb_agg(jsonb_build_object('dia', h.dia_semana, 'abre', to_char(h.abre, 'HH24:MI'),
                                          'cierra', to_char(h.cierra, 'HH24:MI')) order by h.dia_semana)
      from horario h), '[]'::jsonb),
    'ranking', coalesce((
      select jsonb_agg(jsonb_build_object('apodo', r.apodo, 'puntaje', r.puntaje, 'estrellas', r.estrellas))
      from privado.concurso_ranking(neg.id, date_trunc('month', neg.hoy)::date, 10) r), '[]'::jsonb)
  )
  from neg;
$$;

-- ---------------------------------------------------------------------
-- 2. Guardar un puntaje del juego.
--    p: { negocioId?, ipHash, partidaHash, apodo, puntaje, estrellas, pedido }
-- ---------------------------------------------------------------------
-- El servidor ya validó la forma, la firma de la partida y el apodo; aquí
-- se limitan los intentos por IP y cada partida entra una sola vez.
create or replace function public.concurso_registrar(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_negocio uuid;
  v_ip text := p ->> 'ipHash';
  v_partida text := p ->> 'partidaHash';
  v_apodo text := btrim(coalesce(p ->> 'apodo', ''));
  v_puntaje integer := case when p ->> 'puntaje' ~ '^[0-9]{1,4}$' then (p ->> 'puntaje')::integer end;
  v_estrellas integer := case when p ->> 'estrellas' ~ '^[0-3]$' then (p ->> 'estrellas')::integer end;
  v_pedido text := p ->> 'pedido';
  v_codigo text := p ->> 'codigo';
  v_mes date;
  v_posicion integer;
begin
  if not privado.es_hash(v_ip) or not privado.es_hash(v_partida) then
    return privado.reserva_error('datos_invalidos');
  end if;
  if not privado.consumir_limite('concurso:ip:' || v_ip, 12, 3600) then
    return privado.reserva_error('demasiados_intentos');
  end if;
  if length(v_apodo) not between 2 and 16 or v_puntaje is null or v_puntaje not between 0 and 1000
     or v_estrellas is null or v_estrellas not between 0 and 3
     or v_pedido is null or v_pedido !~ '^[a-z]+(-[a-z]+)*$' or length(v_pedido) > 30
     or v_codigo is null or v_codigo !~ '^[A-HJKMNP-Z2-9]{6}$' then
    return privado.reserva_error('datos_invalidos');
  end if;
  v_negocio := privado.negocio_publico(nullif(p ->> 'negocioId', '')::uuid);
  select date_trunc('month', (now() at time zone n.zona_horaria)::date)::date into v_mes
  from public.negocios n where n.id = v_negocio;

  insert into public.concurso_puntajes (negocio_id, mes, apodo, puntaje, estrellas, pedido, partida_hash, codigo)
  values (v_negocio, v_mes, v_apodo, v_puntaje, v_estrellas, v_pedido, v_partida, v_codigo)
  on conflict (partida_hash) do nothing;
  if not found then
    return privado.reserva_error('partida_usada');
  end if;

  -- Puesto del apodo en el ranking del mes (con su mejor puntaje).
  select r.n into v_posicion
  from (
    select x.apodo, row_number() over (order by x.puntaje desc, x.creado_en) as n
    from (
      select distinct on (lower(c.apodo)) c.apodo, c.puntaje, c.creado_en
      from public.concurso_puntajes c
      where c.negocio_id = v_negocio and c.mes = v_mes and not c.oculto
      order by lower(c.apodo), c.puntaje desc, c.creado_en
    ) x
  ) r
  where lower(r.apodo) = lower(v_apodo);

  return jsonb_build_object('ok', true, 'posicion', v_posicion);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Panel (solo el dueño): premio del mes y puntajes para revisar.
--    panel_concurso p: {}
--    panel_concurso_config p: { premio }
--    panel_concurso_ocultar p: { id, oculto }
-- ---------------------------------------------------------------------

create or replace function public.panel_concurso(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_mes date;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona el concurso.' using errcode = '42501';
  end if;
  v_mes := date_trunc('month', c.hoy)::date;
  return jsonb_build_object(
    'mes', v_mes,
    'premio', (select n.concurso_premio from public.negocios n where n.id = c.negocio),
    'puntajes', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'apodo', x.apodo, 'puntaje', x.puntaje,
                                          'estrellas', x.estrellas, 'codigo', x.codigo, 'oculto', x.oculto,
                                          'creadoEn', x.creado_en)
                       order by x.puntaje desc, x.creado_en)
      from (
        select cp.* from public.concurso_puntajes cp
        where cp.negocio_id = c.negocio and cp.mes = v_mes
        order by cp.puntaje desc, cp.creado_en
        limit 50
      ) x), '[]'::jsonb)
  );
end
$$;

create or replace function public.panel_concurso_config(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_premio text := privado.texto_opcional(p ->> 'premio', 120, 'El premio');
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona el concurso.' using errcode = '42501';
  end if;
  if v_premio is not null and length(v_premio) < 3 then
    raise exception 'Escribe el premio.' using errcode = 'P0001';
  end if;
  update public.negocios set concurso_premio = v_premio where id = c.negocio;
  return jsonb_build_object('ok', true);
end
$$;

create or replace function public.panel_concurso_ocultar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_id uuid := privado.a_uuid(p ->> 'id');
  v_oculto boolean := case p ->> 'oculto' when 'true' then true when 'false' then false end;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona el concurso.' using errcode = '42501';
  end if;
  if v_id is null or v_oculto is null then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;
  update public.concurso_puntajes set oculto = v_oculto where id = v_id and negocio_id = c.negocio;
  if not found then
    raise exception 'Ese puntaje ya no existe.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Permisos: lo público solo para el servidor; lo del panel, con sesión.
-- ---------------------------------------------------------------------

revoke all on function
  public.sitio_portada(jsonb),
  public.concurso_registrar(jsonb),
  public.panel_concurso(jsonb),
  public.panel_concurso_config(jsonb),
  public.panel_concurso_ocultar(jsonb),
  privado.concurso_ranking(uuid, date, integer)
from public, anon, authenticated;

grant execute on function
  public.sitio_portada(jsonb),
  public.concurso_registrar(jsonb),
  privado.concurso_ranking(uuid, date, integer)
to service_role;

grant execute on function
  public.panel_concurso(jsonb),
  public.panel_concurso_config(jsonb),
  public.panel_concurso_ocultar(jsonb)
to authenticated;
