-- =====================================================================
-- Concurso «Modo barbero»: el ranking es del corte del mes.
--
-- Cada día hay un corte distinto para practicar (no se guarda en la
-- base). El ranking es solo del corte del mes, más trabajado, y el premio
-- es siempre un corte gratis para el primero: ya no se escribe en el
-- panel. El servidor saca el puntaje repitiendo la jugada, así que lo que
-- llega aquí ya viene comprobado.
--
-- Al cerrar el mes, el dueño sigue viendo en el panel los primeros del
-- mes pasado con su código de reclamo, y la portada muestra al ganador.
-- =====================================================================

alter table public.concurso_puntajes
  drop constraint concurso_puntajes_pedido_check,
  add constraint concurso_puntajes_pedido_check
    check (pedido ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(pedido) <= 30);

-- Solo los puntajes del corte del mes («mes-N») cuentan; los de antes de
-- este cambio (cortes del día) quedan guardados pero fuera del ranking.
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
    where c.negocio_id = p_negocio and c.mes = p_mes and not c.oculto and c.pedido ~ '^mes-[0-9]+$'
    order by lower(c.apodo), c.puntaje desc, c.creado_en
  ) x
  order by x.puntaje desc, x.creado_en
  limit p_cuantos;
$$;

-- ---------------------------------------------------------------------
-- 1. Portada: horario, ranking del mes y ganador del mes pasado.
-- ---------------------------------------------------------------------
create or replace function public.sitio_portada(p jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with neg as (
    select n.id, (now() at time zone n.zona_horaria)::date as hoy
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
    'horario', coalesce((
      select jsonb_agg(jsonb_build_object('dia', h.dia_semana, 'abre', to_char(h.abre, 'HH24:MI'),
                                          'cierra', to_char(h.cierra, 'HH24:MI')) order by h.dia_semana)
      from horario h), '[]'::jsonb),
    'ranking', coalesce((
      select jsonb_agg(jsonb_build_object('apodo', r.apodo, 'puntaje', r.puntaje, 'estrellas', r.estrellas))
      from privado.concurso_ranking(neg.id, date_trunc('month', neg.hoy)::date, 10) r), '[]'::jsonb),
    'ganador', (
      select jsonb_build_object('mes', (date_trunc('month', neg.hoy) - interval '1 month')::date,
                                'apodo', r.apodo, 'puntaje', r.puntaje)
      from privado.concurso_ranking(neg.id, (date_trunc('month', neg.hoy) - interval '1 month')::date, 1) r)
  )
  from neg;
$$;

-- ---------------------------------------------------------------------
-- 2. Guardar un puntaje del corte del mes.
--    p: { negocioId?, ipHash, partidaHash, apodo, puntaje, estrellas, pedido, codigo }
-- ---------------------------------------------------------------------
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
     or v_pedido is null or v_pedido !~ '^mes-[0-9]+$'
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
      where c.negocio_id = v_negocio and c.mes = v_mes and not c.oculto and c.pedido ~ '^mes-[0-9]+$'
      order by lower(c.apodo), c.puntaje desc, c.creado_en
    ) x
  ) r
  where lower(r.apodo) = lower(v_apodo);

  return jsonb_build_object('ok', true, 'posicion', v_posicion);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Panel (solo el dueño): puntajes del mes y los primeros del mes
--    pasado con su código, para entregar el corte gratis.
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
  v_anterior date;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño gestiona el concurso.' using errcode = '42501';
  end if;
  v_mes := date_trunc('month', c.hoy)::date;
  v_anterior := (v_mes - interval '1 month')::date;
  return jsonb_build_object(
    'mes', v_mes,
    'puntajes', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'apodo', x.apodo, 'puntaje', x.puntaje,
                                          'estrellas', x.estrellas, 'codigo', x.codigo, 'oculto', x.oculto,
                                          'creadoEn', x.creado_en)
                       order by x.puntaje desc, x.creado_en)
      from (
        select cp.* from public.concurso_puntajes cp
        where cp.negocio_id = c.negocio and cp.mes = v_mes and cp.pedido ~ '^mes-[0-9]+$'
        order by cp.puntaje desc, cp.creado_en
        limit 50
      ) x), '[]'::jsonb),
    'anterior', jsonb_build_object(
      'mes', v_anterior,
      -- El mejor puntaje de cada apodo (sin los ocultos), los tres primeros: si el primero no
      -- reclama, el dueño sabe quién sigue.
      'puntajes', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'apodo', x.apodo, 'puntaje', x.puntaje,
                                            'estrellas', x.estrellas, 'codigo', x.codigo, 'oculto', x.oculto,
                                            'creadoEn', x.creado_en)
                         order by x.puntaje desc, x.creado_en)
        from (
          select y.* from (
            select distinct on (lower(cp.apodo)) cp.*
            from public.concurso_puntajes cp
            where cp.negocio_id = c.negocio and cp.mes = v_anterior and not cp.oculto and cp.pedido ~ '^mes-[0-9]+$'
            order by lower(cp.apodo), cp.puntaje desc, cp.creado_en
          ) y
          order by y.puntaje desc, y.creado_en
          limit 3
        ) x), '[]'::jsonb)
    )
  );
end
$$;

-- El premio ya no se escribe: siempre es un corte gratis.
drop function public.panel_concurso_config(jsonb);
alter table public.negocios drop column concurso_premio;
