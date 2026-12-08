-- =====================================================================
-- Barber's Factory · 13 · Caja diaria, ventas del día y clientes.
-- Cierra la Fase 1.
--
-- Caja: la abre cualquiera del mostrador con la base; las ventas en
-- efectivo entran solas; los vales, gastos, ingresos y entregas al dueño se
-- registran a mano con concepto y quedan con el nombre de quien lo hizo; al
-- cerrar se cuenta el efectivo y la diferencia queda explicada (o cargada al
-- barbero responsable como faltante).
--
-- Ventas del día: el dueño ve todas, el barbero las suyas. Solo el dueño
-- anula una venta, con motivo; las que ya entraron en una liquidación no se
-- anulan.
--
-- Clientes: ficha, historial y fusión de duplicados. El barbero solo ve a
-- los clientes que ha atendido, con nombre, los últimos 4 dígitos, las notas
-- y sus propias visitas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Cargos nuevos: productos que se lleva el barbero (Fase 2) y faltantes
-- de caja. El faltante guarda la caja de la que salió.
-- ---------------------------------------------------------------------

alter table public.cargos_barbero drop constraint cargos_barbero_tipo_check;
alter table public.cargos_barbero add constraint cargos_barbero_tipo_check
  check (tipo in ('vale', 'arriendo', 'producto', 'faltante', 'otro'));
alter table public.cargos_barbero add column caja_sesion_id uuid;
alter table public.cargos_barbero add constraint cargos_barbero_caja_fk
  foreign key (negocio_id, caja_sesion_id) references public.caja_sesiones (negocio_id, id);

-- El pago de una liquidación en efectivo sale de la caja con su propio tipo.
alter table public.caja_movimientos drop constraint caja_movimientos_tipo_check;
alter table public.caja_movimientos add constraint caja_movimientos_tipo_check
  check (tipo in ('ingreso', 'gasto', 'vale', 'retiro', 'pago_liquidacion'));

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------

-- Fecha corta para los conceptos: 2026-12-07 → "07/12".
create or replace function privado.dia_mes(p_fecha date)
returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p_fecha, 'DD/MM')
$$;

-- Lo que debería haber en el cajón: base + ventas en efectivo − propinas
-- entregadas en efectivo + ingresos − gastos − vales − entregas al dueño −
-- liquidaciones pagadas en efectivo.
create or replace function privado.caja_resumen(p_caja uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cs as (
    select * from public.caja_sesiones where id = p_caja
  ),
  ventas as (
    select coalesce(sum(pg.monto), 0)::bigint as efectivo,
           count(distinct pg.visita_id)::integer as cobros
    from public.pagos pg
    join public.visitas v on v.id = pg.visita_id and v.estado = 'cobrada'
    where pg.caja_sesion_id = p_caja
  ),
  propinas as (
    select coalesce(sum(pr.monto), 0)::bigint as efectivo
    from public.propinas pr
    join public.visitas v on v.id = pr.visita_id and v.estado = 'cobrada'
    where v.caja_sesion_id = p_caja and not pr.se_liquida and pr.anulado_en is null
  ),
  movs as (
    select
      coalesce(sum(monto) filter (where tipo = 'ingreso'), 0)::bigint as ingresos,
      coalesce(sum(monto) filter (where tipo = 'gasto'), 0)::bigint as gastos,
      coalesce(sum(monto) filter (where tipo = 'vale'), 0)::bigint as vales,
      coalesce(sum(monto) filter (where tipo = 'retiro'), 0)::bigint as retiros,
      coalesce(sum(monto) filter (where tipo = 'pago_liquidacion'), 0)::bigint as liquidaciones
    from public.caja_movimientos
    where caja_sesion_id = p_caja and anulado_en is null
  ),
  -- Lo cobrado por otros medios mientras la caja estuvo abierta (para cuadrar el datáfono).
  otros as (
    select coalesce(jsonb_agg(jsonb_build_object('metodo', x.nombre, 'total', x.total) order by x.orden, x.nombre), '[]'::jsonb) as lista
    from (
      select m.nombre, m.orden, sum(pg.monto)::bigint as total
      from cs
      join public.visitas v on v.negocio_id = cs.negocio_id and v.estado = 'cobrada'
        and v.cobrada_en >= cs.abierta_en and v.cobrada_en < coalesce(cs.cerrada_en, now())
      join public.pagos pg on pg.visita_id = v.id
      join public.metodos_pago m on m.id = pg.metodo_pago_id and not m.es_efectivo
      group by m.nombre, m.orden
    ) x
  )
  select jsonb_build_object(
    'base', cs.base_inicial,
    'ventasEfectivo', ventas.efectivo,
    'cobros', ventas.cobros,
    'propinasEfectivo', propinas.efectivo,
    'ingresos', movs.ingresos,
    'gastos', movs.gastos,
    'vales', movs.vales,
    'retiros', movs.retiros,
    'liquidaciones', movs.liquidaciones,
    'esperado', cs.base_inicial + ventas.efectivo - propinas.efectivo + movs.ingresos - movs.gastos - movs.vales
                - movs.retiros - movs.liquidaciones,
    'otrosMedios', otros.lista
  )
  from cs, ventas, propinas, movs, otros
$$;

-- ---------------------------------------------------------------------
-- 1. Caja de hoy (o una pasada, solo el dueño).
--    p: { id? }
-- ---------------------------------------------------------------------

create or replace function public.panel_caja(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_caja public.caja_sesiones;
  v_pedida uuid := privado.a_uuid(p ->> 'id');
begin
  select * into c from privado.panel_contexto();
  if (p ->> 'id') is not null then
    if not c.dueno then
      raise exception 'Solo el dueño ve las cajas pasadas.' using errcode = '42501';
    end if;
    select * into v_caja from public.caja_sesiones where id = v_pedida and negocio_id = c.negocio;
    if not found then
      raise exception 'Esa caja no existe.' using errcode = 'P0001';
    end if;
  else
    select * into v_caja from public.caja_sesiones where negocio_id = c.negocio and estado = 'abierta';
  end if;

  return jsonb_build_object(
    'hoy', c.hoy,
    'dueno', c.dueno,
    'caja', case when v_caja.id is not null then jsonb_build_object(
      'id', v_caja.id,
      'fecha', v_caja.fecha,
      'estado', v_caja.estado,
      'abiertaEn', v_caja.abierta_en,
      'abiertaPor', (select u.nombre from public.usuarios u where u.id = v_caja.abierta_por),
      'cerradaEn', v_caja.cerrada_en,
      'cerradaPor', (select u.nombre from public.usuarios u where u.id = v_caja.cerrada_por),
      'esperado', v_caja.efectivo_esperado,
      'contado', v_caja.efectivo_contado,
      'diferencia', v_caja.diferencia,
      'observaciones', v_caja.observaciones,
      'resumen', privado.caja_resumen(v_caja.id),
      'faltante', (
        select jsonb_build_object('barbero', b.nombre, 'monto', cb.monto)
        from public.cargos_barbero cb join public.barberos b on b.id = cb.barbero_id
        where cb.caja_sesion_id = v_caja.id and cb.tipo = 'faltante' and cb.anulado_en is null
        limit 1
      ),
      'movimientos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'tipo', m.tipo,
          'monto', m.monto,
          'concepto', m.concepto,
          -- Al barbero no se le muestra de qué otro barbero es un vale.
          'barbero', case when m.barbero_id is not null and (c.dueno or m.barbero_id = c.barbero) then
                       (select jsonb_build_object('id', b.id, 'nombre', b.nombre) from public.barberos b where b.id = m.barbero_id)
                     end,
          'creadoEn', m.creado_en,
          'creadoPor', (select u.nombre from public.usuarios u where u.id = m.creado_por),
          'anulado', m.anulado_en is not null,
          'motivoAnulacion', m.motivo_anulacion,
          'esPagoLiquidacion', exists (select 1 from public.liquidacion_pagos lp where lp.caja_movimiento_id = m.id),
          'puedeAnular', m.anulado_en is null and v_caja.estado = 'abierta'
                         and (c.dueno or coalesce(m.creado_por = c.usuario, false))
                         and not exists (select 1 from public.liquidacion_pagos lp where lp.caja_movimiento_id = m.id)
        ) order by m.creado_en desc)
        from public.caja_movimientos m
        where m.caja_sesion_id = v_caja.id
      ), '[]'::jsonb)
    ) end,
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
      from public.barberos b
      where b.negocio_id = c.negocio and b.activo and (c.dueno or b.id = c.barbero)
    ), '[]'::jsonb),
    'historial', case when c.dueno then coalesce((
      select jsonb_agg(x.fila order by x.abierta_en desc)
      from (
        select cs.abierta_en, jsonb_build_object(
          'id', cs.id, 'fecha', cs.fecha, 'estado', cs.estado, 'base', cs.base_inicial,
          'esperado', cs.efectivo_esperado, 'contado', cs.efectivo_contado, 'diferencia', cs.diferencia,
          'cerradaPor', (select u.nombre from public.usuarios u where u.id = cs.cerrada_por)
        ) as fila
        from public.caja_sesiones cs
        where cs.negocio_id = c.negocio and cs.estado = 'cerrada'
        order by cs.abierta_en desc
        limit 45
      ) x
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end
$$;

-- ---------------------------------------------------------------------
-- 2. Movimiento manual de la caja abierta.
--    p: { tipo: 'ingreso' | 'gasto' | 'vale' | 'retiro', monto, concepto?, barberoId? }
--    El vale queda también como cargo para la próxima liquidación.
-- ---------------------------------------------------------------------

create or replace function public.panel_caja_movimiento(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_caja uuid;
  v_tipo text := p ->> 'tipo';
  v_monto bigint := privado.a_entero(p ->> 'monto');
  v_concepto text := btrim(regexp_replace(coalesce(p ->> 'concepto', ''), '\s+', ' ', 'g'));
  v_barbero uuid;
  v_id uuid;
begin
  select * into c from privado.panel_contexto();
  if v_tipo is null or v_tipo not in ('ingreso', 'gasto', 'vale', 'retiro') then
    raise exception 'Elige qué movimiento vas a registrar.' using errcode = 'P0001';
  end if;
  if v_monto is null or v_monto <= 0 then
    raise exception 'Escribe el valor en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
  end if;
  if v_monto > 10000000 then
    raise exception 'Un movimiento de caja no puede pasar de $ 10.000.000.' using errcode = 'P0001';
  end if;
  if length(v_concepto) > 200 then
    raise exception 'El concepto es muy largo: máximo 200 caracteres.' using errcode = 'P0001';
  end if;

  select id into v_caja from public.caja_sesiones
   where negocio_id = c.negocio and estado = 'abierta'
   for update;
  if v_caja is null then
    raise exception 'La caja está cerrada. Ábrela para registrar movimientos.' using errcode = 'P0001';
  end if;

  if v_tipo = 'vale' then
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
    if v_monto > 2000000 then
      raise exception 'Un vale no puede pasar de $ 2.000.000.' using errcode = 'P0001';
    end if;
    v_concepto := coalesce(nullif(v_concepto, ''), 'Vale');
  elsif length(v_concepto) < 3 then
    raise exception 'Escribe el concepto: en qué se gastó, de dónde entró o a quién se le entregó.' using errcode = 'P0001';
  end if;

  insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto, barbero_id, creado_por)
  values (c.negocio, v_caja, v_tipo, v_monto, v_concepto, v_barbero, c.usuario)
  returning id into v_id;

  if v_tipo = 'vale' then
    insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, caja_movimiento_id, creado_por)
    values (c.negocio, v_barbero, 'vale', v_monto, c.hoy, v_concepto, v_id, c.usuario);
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Anular un movimiento de la caja abierta (el dueño o quien lo
--    registró). Un vale que ya entró en una liquidación no se anula.
--    p: { movimientoId, motivo }
-- ---------------------------------------------------------------------

create or replace function public.panel_caja_anular(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_mov public.caja_movimientos;
  v_motivo text := btrim(coalesce(p ->> 'motivo', ''));
  v_cargo public.cargos_barbero;
begin
  select * into c from privado.panel_contexto();
  select * into v_mov from public.caja_movimientos
   where id = privado.a_uuid(p ->> 'movimientoId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese movimiento no existe.' using errcode = 'P0001';
  end if;
  if not (c.dueno or coalesce(v_mov.creado_por = c.usuario, false)) then
    raise exception 'Solo el dueño o quien lo registró puede anular este movimiento.' using errcode = '42501';
  end if;
  if v_mov.anulado_en is not null then
    raise exception 'Este movimiento ya está anulado.' using errcode = 'P0001';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 200 then
    raise exception 'Escribe el motivo de la anulación (de 5 a 200 caracteres).' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.liquidacion_pagos lp where lp.caja_movimiento_id = v_mov.id) then
    raise exception 'Es el pago de una liquidación: no se anula desde la caja.' using errcode = 'P0001';
  end if;

  select * into v_cargo from public.cargos_barbero where caja_movimiento_id = v_mov.id for update;
  if v_cargo.id is not null then
    if v_cargo.liquidacion_id is not null then
      raise exception 'Ese vale ya está en una liquidación: quítalo de ahí antes de anularlo.' using errcode = 'P0001';
    end if;
    update public.cargos_barbero
       set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
     where id = v_cargo.id;
  end if;

  update public.caja_movimientos
     set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
   where id = v_mov.id;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 4. Cerrar la caja con el conteo del efectivo. Si no cuadra, la
--    diferencia se explica; un faltante se puede cargar a un barbero para
--    su próxima liquidación (el barbero solo se lo puede cargar a sí mismo).
--    p: { contado, observaciones?, faltanteBarberoId?, conteo? }
-- ---------------------------------------------------------------------

create or replace function public.panel_caja_cerrar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_caja public.caja_sesiones;
  v_contado bigint := privado.a_entero(p ->> 'contado');
  v_obs text := nullif(btrim(regexp_replace(coalesce(p ->> 'observaciones', ''), '\s+', ' ', 'g')), '');
  v_esperado bigint;
  v_diferencia bigint;
  v_barbero uuid;
begin
  select * into c from privado.panel_contexto();
  if v_contado is null then
    raise exception 'Escribe el efectivo contado en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
  end if;
  if v_contado > 100000000 then
    raise exception 'Revisa el efectivo contado: es demasiado alto.' using errcode = 'P0001';
  end if;
  if length(v_obs) > 500 then
    raise exception 'Las observaciones son muy largas: máximo 500 caracteres.' using errcode = 'P0001';
  end if;
  if (p -> 'conteo') is not null and jsonb_typeof(p -> 'conteo') <> 'object' then
    raise exception 'El conteo por billetes no es válido.' using errcode = 'P0001';
  end if;

  select * into v_caja from public.caja_sesiones
   where negocio_id = c.negocio and estado = 'abierta'
   for update;
  if not found then
    raise exception 'No hay una caja abierta para cerrar.' using errcode = 'P0001';
  end if;

  v_esperado := (privado.caja_resumen(v_caja.id) ->> 'esperado')::bigint;
  v_diferencia := v_contado - v_esperado;
  if v_diferencia <> 0 and length(coalesce(v_obs, '')) < 5 then
    raise exception 'La caja no cuadra por %: explica la diferencia en las observaciones antes de cerrar.',
      privado.pesos(abs(v_diferencia)) using errcode = 'P0001';
  end if;

  if (p ->> 'faltanteBarberoId') is not null then
    if v_diferencia >= 0 then
      raise exception 'No hay faltante para cargar: la caja no tiene menos efectivo del esperado.' using errcode = 'P0001';
    end if;
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'faltanteBarberoId'));
    insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, caja_sesion_id, creado_por)
    values (c.negocio, v_barbero, 'faltante', -v_diferencia, c.hoy,
            'Faltante de caja del ' || privado.dia_mes(v_caja.fecha), v_caja.id, c.usuario);
  end if;

  update public.caja_sesiones
     set estado = 'cerrada', efectivo_esperado = v_esperado, efectivo_contado = v_contado,
         conteo_detalle = p -> 'conteo', observaciones = v_obs,
         cerrada_en = now(), cerrada_por = c.usuario
   where id = v_caja.id;

  return jsonb_build_object('ok', true, 'esperado', v_esperado, 'contado', v_contado, 'diferencia', v_diferencia);
end
$$;

-- ---------------------------------------------------------------------
-- 5. Ventas de un día. El dueño ve todas (puede filtrar por barbero) y la
--    utilidad bruta; el barbero, solo las suyas y su comisión.
--    p: { fecha?, barberoId? }
-- ---------------------------------------------------------------------

create or replace function public.panel_ventas(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_fecha date;
  v_filtro uuid;
begin
  select * into c from privado.panel_contexto();
  v_fecha := coalesce(privado.a_fecha(p ->> 'fecha'), c.hoy);
  if c.dueno then
    v_filtro := privado.a_uuid(p ->> 'barberoId');
  else
    v_filtro := c.barbero;
  end if;

  return (
    with ventas as (
      select v.*
      from public.visitas v
      where v.negocio_id = c.negocio
        and v.fecha = v_fecha
        and v.estado in ('cobrada', 'anulada')
        and (v_filtro is null or v.barbero_id = v_filtro)
    ),
    detalle as (
      select v.id,
             jsonb_build_object(
               'id', v.id,
               'numero', v.numero,
               'cobradaEn', v.cobrada_en,
               'estado', v.estado,
               'origen', v.origen,
               'motivoAnulacion', v.motivo_anulacion,
               'barbero', jsonb_build_object('id', b.id, 'nombre', b.nombre),
               'cliente', case when cl.id is not null then jsonb_build_object(
                  'id', coalesce(cl.fusionado_en_id, cl.id), 'nombre', cl.nombre, 'telefonoFinal', right(cl.telefono, 4)) end,
               'total', v.total,
               'comision', coalesce((select sum(l.comision_monto) from public.lineas_venta l where l.visita_id = v.id), 0),
               'propina', coalesce((select sum(pr.monto) from public.propinas pr where pr.visita_id = v.id and pr.anulado_en is null), 0),
               'lineas', coalesce((
                 select jsonb_agg(jsonb_build_object('descripcion', l.descripcion, 'cantidad', l.cantidad,
                                                     'subtotal', l.subtotal, 'tipo', l.tipo,
                                                     'precioCambiado', l.motivo_precio is not null)
                                  order by l.tipo desc, l.creado_en)
                 from public.lineas_venta l where l.visita_id = v.id
               ), '[]'::jsonb),
               'pagos', coalesce((
                 select jsonb_agg(jsonb_build_object('metodo', m.nombre, 'monto', pg.monto) order by pg.creado_en)
                 from public.pagos pg join public.metodos_pago m on m.id = pg.metodo_pago_id
                 where pg.visita_id = v.id
               ), '[]'::jsonb),
               'liquidada', exists (select 1 from public.lineas_venta l where l.visita_id = v.id and l.liquidacion_id is not null)
                            or exists (select 1 from public.propinas pr where pr.visita_id = v.id and pr.liquidacion_id is not null),
               'puedeAnular', c.dueno and v.estado = 'cobrada'
                 and not exists (select 1 from public.lineas_venta l where l.visita_id = v.id and l.liquidacion_id is not null)
                 and not exists (select 1 from public.propinas pr where pr.visita_id = v.id and pr.liquidacion_id is not null)
             ) as fila,
             coalesce(v.cobrada_en, v.creado_en) as orden
      from ventas v
      join public.barberos b on b.id = v.barbero_id
      left join public.clientes cl on cl.id = v.cliente_id
    ),
    totales as (
      select
        count(*) filter (where v.estado = 'cobrada')::integer as ventas,
        coalesce(sum(v.total) filter (where v.estado = 'cobrada'), 0)::bigint as vendido,
        coalesce((select sum(l.comision_monto) from public.lineas_venta l
                   join ventas x on x.id = l.visita_id and x.estado = 'cobrada'), 0)::bigint as comisiones,
        coalesce((select sum(pr.monto) from public.propinas pr
                   join ventas x on x.id = pr.visita_id and x.estado = 'cobrada'
                  where pr.anulado_en is null), 0)::bigint as propinas
      from ventas v
    )
    select jsonb_build_object(
      'fecha', v_fecha,
      'hoy', c.hoy,
      'dueno', c.dueno,
      'barberoId', v_filtro,
      'barberos', case when c.dueno then coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
        from public.barberos b where b.negocio_id = c.negocio and b.activo
      ), '[]'::jsonb) else '[]'::jsonb end,
      'totales', jsonb_build_object(
        'ventas', t.ventas,
        'vendido', t.vendido,
        'comisiones', t.comisiones,
        'propinas', t.propinas,
        'utilidadBruta', case when c.dueno then t.vendido - t.comisiones end
      ),
      'ventas', coalesce((select jsonb_agg(d.fila order by d.orden desc) from detalle d), '[]'::jsonb)
    )
    from totales t
  );
end
$$;

-- ---------------------------------------------------------------------
-- 6. Anular una venta cobrada (solo el dueño, con motivo). Devuelve al
--    inventario los productos y anula la propina. Si algo de la venta ya
--    está en una liquidación, primero hay que sacarlo de ahí.
--    p: { visitaId, motivo }
-- ---------------------------------------------------------------------

create or replace function public.panel_venta_anular(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_visita public.visitas;
  v_motivo text := btrim(regexp_replace(coalesce(p ->> 'motivo', ''), '\s+', ' ', 'g'));
  v_efectivo bigint;
  v_caja_abierta boolean;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño anula ventas.' using errcode = '42501';
  end if;
  select * into v_visita from public.visitas
   where id = privado.a_uuid(p ->> 'visitaId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Esa venta no existe.' using errcode = 'P0001';
  end if;
  if v_visita.estado <> 'cobrada' then
    raise exception 'La venta % no está cobrada: no hay nada que anular.', v_visita.numero using errcode = 'P0001';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 300 then
    raise exception 'Escribe el motivo de la anulación (de 5 a 300 caracteres).' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.lineas_venta l where l.visita_id = v_visita.id and l.liquidacion_id is not null)
     or exists (select 1 from public.propinas pr where pr.visita_id = v_visita.id and pr.liquidacion_id is not null) then
    raise exception 'La venta % ya está en una liquidación del barbero: descarta o anula esa liquidación primero.',
      v_visita.numero using errcode = 'P0001';
  end if;

  update public.movimientos_inventario
     set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = 'Venta ' || v_visita.numero || ' anulada: ' || left(v_motivo, 150)
   where linea_venta_id in (select l.id from public.lineas_venta l where l.visita_id = v_visita.id)
     and anulado_en is null;
  update public.propinas
     set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
   where visita_id = v_visita.id and anulado_en is null;
  update public.visitas
     set estado = 'anulada', anulada_en = now(), anulada_por = c.usuario, motivo_anulacion = v_motivo
   where id = v_visita.id;

  select coalesce(sum(pg.monto), 0) into v_efectivo
    from public.pagos pg join public.metodos_pago m on m.id = pg.metodo_pago_id and m.es_efectivo
   where pg.visita_id = v_visita.id;
  select exists (select 1 from public.caja_sesiones cs where cs.id = v_visita.caja_sesion_id and cs.estado = 'abierta')
    into v_caja_abierta;

  return jsonb_build_object('ok', true, 'numero', v_visita.numero, 'efectivo', v_efectivo,
                            'cajaCerrada', v_efectivo > 0 and not coalesce(v_caja_abierta, false));
end
$$;

-- ---------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------

create index clientes_fusionado_en on public.clientes (fusionado_en_id) where fusionado_en_id is not null;

-- Un cliente que se fusionó apunta al que quedó; las fusiones se aplanan,
-- así que la raíz es siempre fusionado_en_id o el propio id.
create or replace function privado.cliente_y_fusionados(p_cliente uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.clientes where id = p_cliente or fusionado_en_id = p_cliente
$$;

-- ¿El barbero ha atendido (o tiene cita) con este cliente?
create or replace function privado.barbero_atendio(p_barbero uuid, p_cliente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.visitas v
    where v.barbero_id = p_barbero and v.cliente_id in (select privado.cliente_y_fusionados(p_cliente))
  ) or exists (
    select 1 from public.citas ci
    where ci.barbero_id = p_barbero and ci.cliente_id in (select privado.cliente_y_fusionados(p_cliente))
  )
$$;

-- ---------------------------------------------------------------------
-- 7. Lista de clientes. El dueño ve a todos; el barbero, a los que ha
--    atendido (nombre y últimos 4 dígitos).
--    p: { q?, orden?: 'recientes' | 'nombre' | 'visitas', pagina? }
-- ---------------------------------------------------------------------

create or replace function public.panel_clientes(p jsonb)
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
  v_orden text := coalesce(p ->> 'orden', 'recientes');
  v_pagina integer := greatest(coalesce(privado.a_entero(p ->> 'pagina'), 1), 1)::integer;
  v_por_pagina constant integer := 40;
begin
  select * into c from privado.panel_contexto();
  if length(v_q) > 80 then
    raise exception 'La búsqueda es muy larga.' using errcode = 'P0001';
  end if;
  if v_orden not in ('recientes', 'nombre', 'visitas') then
    v_orden := 'recientes';
  end if;
  v_por_telefono := length(v_digitos) >= 4 and v_digitos = regexp_replace(v_q, '[\s().+-]', '', 'g');

  return (
    with agg as (
      select coalesce(cl.fusionado_en_id, cl.id) as raiz, count(*)::integer as visitas, max(v.fecha) as ultima
      from public.visitas v
      join public.clientes cl on cl.id = v.cliente_id
      where v.negocio_id = c.negocio and v.estado = 'cobrada'
        and (c.dueno or v.barbero_id = c.barbero)
      group by 1
    ),
    atendidos as (
      select raiz from agg
      union
      select coalesce(cl.fusionado_en_id, cl.id)
      from public.citas ci join public.clientes cl on cl.id = ci.cliente_id
      where not c.dueno and ci.barbero_id = c.barbero
    ),
    base as (
      select cl.*
      from public.clientes cl
      where cl.negocio_id = c.negocio
        and cl.fusionado_en_id is null
        and (c.dueno or cl.id in (select raiz from atendidos))
        and (
          v_q = ''
          or (v_por_telefono and c.dueno and cl.telefono like '%' || v_digitos || '%')
          or (v_por_telefono and not c.dueno and right(cl.telefono, 4) = right(v_digitos, 4))
          or (not v_por_telefono and length(v_norm) >= 2
              and (cl.nombre_normalizado like '%' || v_norm || '%' or cl.nombre_normalizado operator(extensions.%) v_norm))
        )
    ),
    con_visitas as (
      select b.id, b.nombre, b.telefono, b.telefono_valido, b.cumple_dia, b.cumple_mes, b.autorizacion_estado,
             coalesce(x.visitas, 0) as visitas, x.ultima
      from base b
      left join agg x on x.raiz = b.id
    )
    select jsonb_build_object(
      'dueno', c.dueno,
      'total', (select count(*) from con_visitas),
      'pagina', v_pagina,
      'porPagina', v_por_pagina,
      'duplicados', case when c.dueno then (
        select count(*) from public.clientes_sugerencias_fusion s
        join public.clientes a on a.id = s.cliente_a_id and a.fusionado_en_id is null
        join public.clientes b on b.id = s.cliente_b_id and b.fusionado_en_id is null
        where s.negocio_id = c.negocio and s.estado = 'pendiente'
      ) else 0 end,
      'clientes', coalesce((
        select jsonb_agg(y.fila order by y.n)
        from (
          select row_number() over (order by
                   case when v_orden = 'recientes' then cv.ultima end desc nulls last,
                   case when v_orden = 'visitas' then cv.visitas end desc,
                   cv.nombre) as n,
                 jsonb_build_object(
                   'id', cv.id,
                   'nombre', cv.nombre,
                   'telefono', case when c.dueno then cv.telefono end,
                   'telefonoFinal', right(cv.telefono, 4),
                   'telefonoValido', cv.telefono_valido,
                   'cumple', case when c.dueno and cv.cumple_dia is not null
                                  then jsonb_build_object('dia', cv.cumple_dia, 'mes', cv.cumple_mes) end,
                   'autorizacion', case when c.dueno then cv.autorizacion_estado end,
                   'visitas', cv.visitas,
                   'ultimaVisita', cv.ultima
                 ) as fila
          from con_visitas cv
          order by 1
          offset (v_pagina - 1) * v_por_pagina
          limit v_por_pagina
        ) y
      ), '[]'::jsonb)
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- 8. Ficha de un cliente.
--    p: { id }
-- ---------------------------------------------------------------------

create or replace function public.panel_cliente(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente public.clientes;
begin
  select * into c from privado.panel_contexto();
  select * into v_cliente from public.clientes
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio;
  if not found then
    raise exception 'Ese cliente no existe.' using errcode = 'P0001';
  end if;
  if v_cliente.fusionado_en_id is not null then
    return jsonb_build_object('fusionadoEn', v_cliente.fusionado_en_id);
  end if;
  if not c.dueno and not privado.barbero_atendio(c.barbero, v_cliente.id) then
    raise exception 'Solo ves a los clientes que has atendido.' using errcode = '42501';
  end if;

  return (
    with visitas as (
      select v.*
      from public.visitas v
      where v.cliente_id in (select privado.cliente_y_fusionados(v_cliente.id))
        and v.estado in ('cobrada', 'anulada')
        and (c.dueno or v.barbero_id = c.barbero)
    ),
    cobradas as (
      select * from visitas where estado = 'cobrada'
    ),
    dias as (
      select distinct fecha from cobradas
    ),
    intervalos as (
      select fecha - lag(fecha) over (order by fecha) as dias from dias
    )
    select jsonb_build_object(
      'dueno', c.dueno,
      'cliente', jsonb_build_object(
        'id', v_cliente.id,
        'nombre', v_cliente.nombre,
        'telefono', case when c.dueno then v_cliente.telefono end,
        'telefonoFinal', right(v_cliente.telefono, 4),
        'telefonoValido', v_cliente.telefono_valido,
        'cumpleDia', case when c.dueno then v_cliente.cumple_dia end,
        'cumpleMes', case when c.dueno then v_cliente.cumple_mes end,
        'notas', v_cliente.notas,
        'autorizacion', case when c.dueno then v_cliente.autorizacion_estado end,
        'autorizacionEn', case when c.dueno then v_cliente.autorizacion_actualizada_en end,
        'origen', case when c.dueno then v_cliente.origen end,
        'creadoEn', v_cliente.creado_en,
        'fusionados', case when c.dueno then (select count(*) from public.clientes x where x.fusionado_en_id = v_cliente.id) else 0 end
      ),
      'resumen', jsonb_build_object(
        'visitas', (select count(*) from cobradas),
        'gastoTotal', case when c.dueno then (select coalesce(sum(total), 0) from cobradas) end,
        'ticketPromedio', case when c.dueno then (select coalesce(round(avg(total)), 0)::bigint from cobradas) end,
        'primeraVisita', (select min(fecha) from cobradas),
        'ultimaVisita', (select max(fecha) from cobradas),
        'frecuenciaDias', (select round(avg(dias))::integer from intervalos where dias is not null),
        'diasSinVenir', (select c.hoy - max(fecha) from cobradas)
      ),
      'servicios', coalesce((
        select jsonb_agg(jsonb_build_object('nombre', x.descripcion, 'veces', x.veces) order by x.veces desc, x.descripcion)
        from (
          select l.descripcion, sum(l.cantidad)::integer as veces
          from public.lineas_venta l join cobradas v on v.id = l.visita_id
          where l.tipo = 'servicio'
          group by l.descripcion
          order by 2 desc
          limit 6
        ) x
      ), '[]'::jsonb),
      'barberos', case when c.dueno then coalesce((
        select jsonb_agg(jsonb_build_object('nombre', x.nombre, 'visitas', x.n) order by x.n desc)
        from (
          select b.nombre, count(*)::integer as n
          from cobradas v join public.barberos b on b.id = v.barbero_id
          group by b.nombre
        ) x
      ), '[]'::jsonb) else '[]'::jsonb end,
      'visitas', coalesce((
        select jsonb_agg(x.fila order by x.orden desc)
        from (
          select coalesce(v.cobrada_en, v.creado_en) as orden,
                 jsonb_build_object(
                   'id', v.id, 'numero', v.numero, 'fecha', v.fecha, 'estado', v.estado,
                   'barbero', (select b.nombre from public.barberos b where b.id = v.barbero_id),
                   'total', v.total,
                   'detalle', (select string_agg(l.descripcion || case when l.cantidad > 1 then ' ×' || l.cantidad else '' end, ' · '
                                                 order by l.tipo desc, l.creado_en)
                                 from public.lineas_venta l where l.visita_id = v.id)
                 ) as fila
          from visitas v
          order by coalesce(v.cobrada_en, v.creado_en) desc
          limit 40
        ) x
      ), '[]'::jsonb),
      'citas', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', ci.id, 'inicio', ci.inicio, 'estado', ci.estado,
                 'barbero', (select b.nombre from public.barberos b where b.id = ci.barbero_id)) order by ci.inicio)
        from public.citas ci
        where ci.cliente_id in (select privado.cliente_y_fusionados(v_cliente.id))
          and ci.estado in ('reservada', 'en_curso')
          and ci.inicio >= now() - interval '2 hours'
          and (c.dueno or ci.barbero_id = c.barbero)
      ), '[]'::jsonb),
      'duplicados', case when c.dueno then coalesce((
        select jsonb_agg(jsonb_build_object(
                 'sugerenciaId', s.id, 'motivo', s.motivo,
                 'otro', jsonb_build_object('id', o.id, 'nombre', o.nombre, 'telefonoFinal', right(o.telefono, 4))))
        from public.clientes_sugerencias_fusion s
        join public.clientes o on o.id = case when s.cliente_a_id = v_cliente.id then s.cliente_b_id else s.cliente_a_id end
        where s.estado = 'pendiente'
          and v_cliente.id in (s.cliente_a_id, s.cliente_b_id)
          and o.fusionado_en_id is null
      ), '[]'::jsonb) else '[]'::jsonb end
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- 9. Guardar la ficha. El dueño cambia nombre, celular, cumpleaños y
--    notas; el barbero, solo las notas de los clientes que ha atendido.
--    p: { id, nombre?, telefono?, cumpleDia?, cumpleMes?, notas? }
-- ---------------------------------------------------------------------

create or replace function public.panel_cliente_guardar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente public.clientes;
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_telefono text := nullif(privado.telefono_normalizado(p ->> 'telefono'), '');
  v_notas text := nullif(btrim(coalesce(p ->> 'notas', '')), '');
  v_dia smallint;
  v_mes smallint;
begin
  select * into c from privado.panel_contexto();
  select * into v_cliente from public.clientes
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio and fusionado_en_id is null
   for update;
  if not found then
    raise exception 'Ese cliente no existe.' using errcode = 'P0001';
  end if;
  if length(v_notas) > 1000 then
    raise exception 'Las notas son muy largas: máximo 1.000 caracteres.' using errcode = 'P0001';
  end if;

  if not c.dueno then
    if not privado.barbero_atendio(c.barbero, v_cliente.id) then
      raise exception 'Solo ves a los clientes que has atendido.' using errcode = '42501';
    end if;
    update public.clientes set notas = v_notas where id = v_cliente.id;
    return jsonb_build_object('ok', true);
  end if;

  if length(v_nombre) not between 2 and 80 or v_nombre !~ '[[:alpha:]]' then
    raise exception 'Escribe el nombre del cliente.' using errcode = 'P0001';
  end if;
  if v_telefono is not null and v_telefono !~ '^3[0-9]{9}$' then
    raise exception 'El celular debe tener 10 dígitos y empezar por 3.' using errcode = 'P0001';
  end if;
  if (p ->> 'cumpleDia') is not null or (p ->> 'cumpleMes') is not null then
    v_dia := privado.a_entero(p ->> 'cumpleDia');
    v_mes := privado.a_entero(p ->> 'cumpleMes');
    if v_dia is null or v_mes is null or v_mes not between 1 and 12
       or v_dia not between 1 and (case v_mes when 2 then 29 when 4 then 30 when 6 then 30
                                              when 9 then 30 when 11 then 30 else 31 end) then
      raise exception 'Revisa el cumpleaños: el día no existe en ese mes.' using errcode = 'P0001';
    end if;
  end if;

  update public.clientes
     set nombre = v_nombre, telefono = v_telefono, cumple_dia = v_dia, cumple_mes = v_mes, notas = v_notas
   where id = v_cliente.id;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- 10. Posibles duplicados para revisar (solo el dueño).
--     p: {}
-- ---------------------------------------------------------------------

create or replace function privado.cliente_para_comparar(p_cliente uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', cl.id,
    'nombre', cl.nombre,
    'telefono', cl.telefono,
    'cumple', case when cl.cumple_dia is not null then jsonb_build_object('dia', cl.cumple_dia, 'mes', cl.cumple_mes) end,
    'autorizacion', cl.autorizacion_estado,
    'origen', cl.origen,
    'visitas', (select count(*) from public.visitas v
                 where v.cliente_id in (select privado.cliente_y_fusionados(cl.id)) and v.estado = 'cobrada'),
    'ultimaVisita', (select max(v.fecha) from public.visitas v
                      where v.cliente_id in (select privado.cliente_y_fusionados(cl.id)) and v.estado = 'cobrada'),
    'barberos', (select string_agg(distinct b.nombre, ', ')
                   from public.visitas v join public.barberos b on b.id = v.barbero_id
                  where v.cliente_id in (select privado.cliente_y_fusionados(cl.id)) and v.estado = 'cobrada')
  )
  from public.clientes cl
  where cl.id = p_cliente
$$;

create or replace function public.panel_duplicados(p jsonb)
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
    raise exception 'Solo el dueño revisa los duplicados.' using errcode = '42501';
  end if;
  return (
    with pendientes as (
      select s.*
      from public.clientes_sugerencias_fusion s
      join public.clientes a on a.id = s.cliente_a_id and a.fusionado_en_id is null
      join public.clientes b on b.id = s.cliente_b_id and b.fusionado_en_id is null
      where s.negocio_id = c.negocio and s.estado = 'pendiente'
    )
    select jsonb_build_object(
      'total', (select count(*) from pendientes),
      'sugerencias', coalesce((
        select jsonb_agg(x.fila order by x.puntaje desc, x.creado_en)
        from (
          select s.puntaje, s.creado_en, jsonb_build_object(
                   'id', s.id, 'motivo', s.motivo, 'puntaje', s.puntaje,
                   'a', privado.cliente_para_comparar(s.cliente_a_id),
                   'b', privado.cliente_para_comparar(s.cliente_b_id)) as fila
          from pendientes s
          order by s.puntaje desc, s.creado_en
          limit 30
        ) x
      ), '[]'::jsonb)
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- 11. Fusionar dos clientes (solo el dueño). El que se fusiona queda
--     apuntando al que se conserva; sus ventas no se tocan (una venta
--     cobrada no cambia) y la ficha las suma. Sus citas activas pasan al que
--     queda, y los datos que le falten a este se completan con los del otro.
--     p: { conservarId, fusionarId, sugerenciaId? }
-- ---------------------------------------------------------------------

create or replace function public.panel_fusionar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_queda public.clientes;
  v_sale public.clientes;
  s record;
  v_par_a uuid;
  v_par_b uuid;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño fusiona clientes.' using errcode = '42501';
  end if;
  select * into v_queda from public.clientes
   where id = privado.a_uuid(p ->> 'conservarId') and negocio_id = c.negocio and fusionado_en_id is null
   for update;
  select * into v_sale from public.clientes
   where id = privado.a_uuid(p ->> 'fusionarId') and negocio_id = c.negocio and fusionado_en_id is null
   for update;
  if v_queda.id is null or v_sale.id is null then
    raise exception 'Alguno de los dos clientes ya no existe o ya se fusionó.' using errcode = 'P0001';
  end if;
  if v_queda.id = v_sale.id then
    raise exception 'Elige dos clientes distintos.' using errcode = 'P0001';
  end if;

  update public.clientes
     set telefono = coalesce(v_queda.telefono, v_sale.telefono),
         cumple_dia = case when v_queda.cumple_dia is null then v_sale.cumple_dia else v_queda.cumple_dia end,
         cumple_mes = case when v_queda.cumple_dia is null then v_sale.cumple_mes else v_queda.cumple_mes end,
         notas = case
           when v_sale.notas is null then v_queda.notas
           when v_queda.notas is null then v_sale.notas
           else left(v_queda.notas || E'\n' || v_sale.notas, 1000)
         end
   where id = v_queda.id;
  update public.clientes set fusionado_en_id = v_queda.id where id = v_sale.id;
  update public.clientes set fusionado_en_id = v_queda.id where fusionado_en_id = v_sale.id;
  update public.citas set cliente_id = v_queda.id
   where cliente_id = v_sale.id and estado in ('reservada', 'en_curso');

  -- Sugerencias: la de esta pareja queda resuelta; las del que sale con un
  -- tercero pasan al que queda (o se descartan si esa pareja ya existe).
  update public.clientes_sugerencias_fusion
     set estado = 'fusionada', resuelta_por = c.usuario, resuelta_en = now()
   where estado = 'pendiente'
     and cliente_a_id = least(v_queda.id, v_sale.id) and cliente_b_id = greatest(v_queda.id, v_sale.id);
  for s in
    select * from public.clientes_sugerencias_fusion
     where estado = 'pendiente' and v_sale.id in (cliente_a_id, cliente_b_id)
  loop
    v_par_a := least(v_queda.id, case when s.cliente_a_id = v_sale.id then s.cliente_b_id else s.cliente_a_id end);
    v_par_b := greatest(v_queda.id, case when s.cliente_a_id = v_sale.id then s.cliente_b_id else s.cliente_a_id end);
    if v_par_a = v_par_b or exists (
      select 1 from public.clientes_sugerencias_fusion x where x.cliente_a_id = v_par_a and x.cliente_b_id = v_par_b
    ) then
      update public.clientes_sugerencias_fusion
         set estado = 'descartada', resuelta_por = c.usuario, resuelta_en = now()
       where id = s.id;
    else
      update public.clientes_sugerencias_fusion
         set cliente_a_id = v_par_a, cliente_b_id = v_par_b
       where id = s.id;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'id', v_queda.id);
end
$$;

-- No son la misma persona: la sugerencia se descarta.
-- p: { sugerenciaId }
create or replace function public.panel_descartar_duplicado(p jsonb)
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
    raise exception 'Solo el dueño revisa los duplicados.' using errcode = '42501';
  end if;
  update public.clientes_sugerencias_fusion
     set estado = 'descartada', resuelta_por = c.usuario, resuelta_en = now()
   where id = privado.a_uuid(p ->> 'sugerenciaId') and negocio_id = c.negocio and estado = 'pendiente';
  if not found then
    raise exception 'Esa sugerencia ya se resolvió.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

revoke all on function
  public.panel_caja(jsonb), public.panel_caja_movimiento(jsonb), public.panel_caja_anular(jsonb),
  public.panel_caja_cerrar(jsonb), public.panel_ventas(jsonb), public.panel_venta_anular(jsonb),
  public.panel_clientes(jsonb), public.panel_cliente(jsonb), public.panel_cliente_guardar(jsonb),
  public.panel_duplicados(jsonb), public.panel_fusionar(jsonb), public.panel_descartar_duplicado(jsonb),
  privado.dia_mes(date), privado.caja_resumen(uuid), privado.cliente_y_fusionados(uuid),
  privado.barbero_atendio(uuid, uuid), privado.cliente_para_comparar(uuid)
from public, anon, authenticated;

grant execute on function
  public.panel_caja(jsonb), public.panel_caja_movimiento(jsonb), public.panel_caja_anular(jsonb),
  public.panel_caja_cerrar(jsonb), public.panel_ventas(jsonb), public.panel_venta_anular(jsonb),
  public.panel_clientes(jsonb), public.panel_cliente(jsonb), public.panel_cliente_guardar(jsonb),
  public.panel_duplicados(jsonb), public.panel_fusionar(jsonb), public.panel_descartar_duplicado(jsonb)
to authenticated;
