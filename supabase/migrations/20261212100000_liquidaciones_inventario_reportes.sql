-- =====================================================================
-- Barber's Factory · 14 · Fase 2: control del dinero y la mercancía.
--
--   * Inventario: ficha completa del producto (código, marca, referencia,
--     color, presentación, precio barbero), entradas con costo promedio,
--     conteos, consumo interno y productos que se lleva un barbero (quedan
--     como cargo para su liquidación). El stock sale de los movimientos.
--   * Cargos a barberos: vales, productos, faltantes, arriendo y otros.
--   * Liquidaciones: reúnen las ventas sin liquidar, las propinas que no
--     se entregaron en mano y los cargos; se agregan conceptos con signo; se
--     aprueban (quedan congeladas) y se pagan en uno o varios medios.
--   * Reportes del dueño, equivalentes a la hoja Reportes y algunos más.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Esquema
-- ---------------------------------------------------------------------

alter table public.productos
  add column codigo text check (length(btrim(codigo)) between 1 and 40),
  add column marca text check (length(marca) <= 60),
  add column referencia text check (length(referencia) <= 80),
  add column color text check (length(color) <= 40),
  add column presentacion text check (length(presentacion) <= 60),
  add column precio_barbero bigint check (precio_barbero >= 0);
create unique index productos_codigo on public.productos (negocio_id, codigo) where codigo is not null;

alter table public.movimientos_inventario drop constraint movimientos_inventario_tipo_check;
alter table public.movimientos_inventario add constraint movimientos_inventario_tipo_check
  check (tipo in ('entrada', 'venta', 'devolucion', 'consumo_interno', 'salida_barbero', 'ajuste'));
alter table public.movimientos_inventario drop constraint inventario_signo;
alter table public.movimientos_inventario add constraint inventario_signo check (
  (tipo in ('entrada', 'devolucion') and cantidad > 0)
  or (tipo in ('venta', 'consumo_interno', 'salida_barbero') and cantidad < 0)
  or tipo = 'ajuste'
);
alter table public.movimientos_inventario add column barbero_id uuid;
alter table public.movimientos_inventario add constraint movimientos_inventario_barbero_fk
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id);
alter table public.movimientos_inventario add constraint inventario_salida_con_barbero
  check (tipo <> 'salida_barbero' or barbero_id is not null);

alter table public.cargos_barbero add column movimiento_inventario_id uuid unique
  references public.movimientos_inventario (id);

alter table public.liquidacion_conceptos drop constraint liquidacion_conceptos_tipo_check;
alter table public.liquidacion_conceptos add constraint liquidacion_conceptos_tipo_check check (tipo in (
  'comision_servicios', 'comision_productos', 'propinas',
  'vale', 'arriendo', 'producto', 'faltante', 'otro', 'saldo', 'ajuste'
));

-- Lo que se suma a favor del barbero fuera de comisiones y propinas
-- (ajustes positivos y el saldo que pasa a la siguiente liquidación).
alter table public.liquidaciones drop column neto;
alter table public.liquidaciones add column total_a_favor bigint not null default 0 check (total_a_favor >= 0);
alter table public.liquidaciones add column neto bigint generated always as
  (total_servicios + total_productos + total_propinas + total_a_favor - total_descuentos) stored;

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------

create or replace function privado.stock(p_producto uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(cantidad), 0)::integer
  from public.movimientos_inventario
  where producto_id = p_producto and anulado_en is null
$$;

-- Texto corto opcional: null si llega vacío; error si es muy largo.
create or replace function privado.texto_opcional(p_valor text, p_max integer, p_campo text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(btrim(regexp_replace(coalesce(p_valor, ''), '\s+', ' ', 'g')), '');
begin
  if length(v) > p_max then
    raise exception '% es muy largo: máximo % caracteres.', p_campo, p_max using errcode = 'P0001';
  end if;
  return v;
end
$$;

-- ---------------------------------------------------------------------
-- 1. Inventario (solo el dueño: ve costos).
--    p: {}
-- ---------------------------------------------------------------------

create or replace function public.panel_inventario(p jsonb)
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
    raise exception 'Solo el dueño administra el inventario.' using errcode = '42501';
  end if;
  return (
    with prod as (
      select pr.*, pc.costo,
             case when pr.controla_inventario then privado.stock(pr.id) end as stock,
             (select coalesce(-sum(m.cantidad), 0)::integer from public.movimientos_inventario m
               where m.producto_id = pr.id and m.tipo = 'venta' and m.anulado_en is null
                 and m.ocurrido_en >= now() - interval '30 days') as vendidos30
      from public.productos pr
      left join public.productos_costos pc on pc.producto_id = pr.id
      where pr.negocio_id = c.negocio
    )
    select jsonb_build_object(
      'productos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'nombre', x.nombre, 'codigo', x.codigo, 'marca', x.marca, 'referencia', x.referencia,
          'color', x.color, 'presentacion', x.presentacion,
          'precio', x.precio, 'precioBarbero', x.precio_barbero, 'costo', x.costo,
          'comisionTipo', x.comision_tipo, 'comisionPct', x.comision_pct, 'comisionMonto', x.comision_monto,
          'stock', x.stock, 'stockMinimo', x.stock_minimo, 'controlaInventario', x.controla_inventario,
          'activo', x.activo, 'bajo', x.controla_inventario and x.activo and x.stock <= x.stock_minimo,
          'vendidos30', x.vendidos30
        ) order by x.activo desc, x.orden, x.nombre)
        from prod x
      ), '[]'::jsonb),
      'valorInventario', (select coalesce(sum(greatest(x.stock, 0) * x.costo), 0)::bigint from prod x where x.activo),
      'barberos', coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.nombre) order by b.orden, b.nombre)
        from public.barberos b where b.negocio_id = c.negocio and b.activo
      ), '[]'::jsonb),
      'movimientos', coalesce((
        select jsonb_agg(y.fila order by y.ocurrido_en desc)
        from (
          select m.ocurrido_en, jsonb_build_object(
            'id', m.id, 'tipo', m.tipo, 'cantidad', m.cantidad, 'costoUnitario', m.costo_unitario,
            'motivo', m.motivo, 'ocurridoEn', m.ocurrido_en,
            'producto', (select pr.nombre from public.productos pr where pr.id = m.producto_id),
            'barbero', (select b.nombre from public.barberos b where b.id = m.barbero_id),
            'creadoPor', (select u.nombre from public.usuarios u where u.id = m.creado_por),
            'anulado', m.anulado_en is not null,
            'puedeAnular', m.anulado_en is null and m.tipo <> 'venta'
              and not exists (select 1 from public.cargos_barbero cb
                               where cb.movimiento_inventario_id = m.id and cb.liquidacion_id is not null)
          ) as fila
          from public.movimientos_inventario m
          where m.negocio_id = c.negocio and m.tipo <> 'venta'
          order by m.ocurrido_en desc
          limit 40
        ) y
      ), '[]'::jsonb)
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- 2. Crear o editar un producto (solo el dueño).
--    p: { id?, nombre, codigo?, marca?, referencia?, color?, presentacion?,
--         precio, precioBarbero?, costo?, stockMinimo?, controlaInventario?,
--         activo?, comisionTipo, comisionPct?, comisionMonto? }
-- ---------------------------------------------------------------------

create or replace function public.panel_producto_guardar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_id uuid := privado.a_uuid(p ->> 'id');
  v_nombre text := btrim(regexp_replace(coalesce(p ->> 'nombre', ''), '\s+', ' ', 'g'));
  v_codigo text := privado.texto_opcional(p ->> 'codigo', 40, 'El código');
  v_marca text := privado.texto_opcional(p ->> 'marca', 60, 'La marca');
  v_referencia text := privado.texto_opcional(p ->> 'referencia', 80, 'La referencia');
  v_color text := privado.texto_opcional(p ->> 'color', 40, 'El color');
  v_presentacion text := privado.texto_opcional(p ->> 'presentacion', 60, 'La presentación');
  v_precio bigint := privado.a_entero(p ->> 'precio');
  v_precio_barbero bigint := privado.a_entero(p ->> 'precioBarbero');
  v_costo bigint := privado.a_entero(p ->> 'costo');
  v_minimo bigint := coalesce(privado.a_entero(p ->> 'stockMinimo'), 0);
  v_controla boolean := coalesce((p ->> 'controlaInventario')::boolean, true);
  v_activo boolean := coalesce((p ->> 'activo')::boolean, true);
  v_tipo text := coalesce(p ->> 'comisionTipo', 'ninguna');
  v_pct numeric;
  v_monto bigint;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra el inventario.' using errcode = '42501';
  end if;
  if length(v_nombre) not between 2 and 80 then
    raise exception 'Escribe el nombre del producto.' using errcode = 'P0001';
  end if;
  if v_precio is null or v_precio > 10000000 then
    raise exception 'Escribe el precio público en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
  end if;
  if (p ->> 'precioBarbero') is not null and btrim(p ->> 'precioBarbero') <> '' and v_precio_barbero is null then
    raise exception 'El precio barbero debe ser en pesos enteros.' using errcode = 'P0001';
  end if;
  if (p ->> 'costo') is not null and btrim(p ->> 'costo') <> '' and v_costo is null then
    raise exception 'El costo debe ser en pesos enteros.' using errcode = 'P0001';
  end if;
  if v_minimo > 100000 then
    raise exception 'Revisa el stock mínimo.' using errcode = 'P0001';
  end if;
  if v_tipo not in ('ninguna', 'porcentaje', 'monto_fijo') then
    raise exception 'Elige el tipo de comisión del producto.' using errcode = 'P0001';
  end if;
  if v_tipo = 'porcentaje' then
    v_pct := privado.a_entero(p ->> 'comisionPct');
    if v_pct is null or v_pct > 100 then
      raise exception 'La comisión debe ser un porcentaje entero entre 0 y 100.' using errcode = 'P0001';
    end if;
  elsif v_tipo = 'monto_fijo' then
    v_monto := privado.a_entero(p ->> 'comisionMonto');
    if v_monto is null or v_monto > v_precio then
      raise exception 'La comisión fija debe ser en pesos enteros y no pasar del precio.' using errcode = 'P0001';
    end if;
  end if;

  begin
    if v_id is null then
      insert into public.productos (negocio_id, nombre, codigo, marca, referencia, color, presentacion, precio,
                                    precio_barbero, comision_tipo, comision_pct, comision_monto, stock_minimo,
                                    controla_inventario, activo,
                                    orden)
      values (c.negocio, v_nombre, v_codigo, v_marca, v_referencia, v_color, v_presentacion, v_precio,
              v_precio_barbero, v_tipo, v_pct, v_monto, v_minimo, v_controla, v_activo,
              (select coalesce(max(orden), 0) + 1 from public.productos where negocio_id = c.negocio))
      returning id into v_id;
    else
      update public.productos
         set nombre = v_nombre, codigo = v_codigo, marca = v_marca, referencia = v_referencia, color = v_color,
             presentacion = v_presentacion, precio = v_precio, precio_barbero = v_precio_barbero,
             comision_tipo = v_tipo, comision_pct = v_pct, comision_monto = v_monto, stock_minimo = v_minimo,
             controla_inventario = v_controla, activo = v_activo
       where id = v_id and negocio_id = c.negocio;
      if not found then
        raise exception 'Ese producto no existe.' using errcode = 'P0001';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'Ya hay un producto con ese nombre o con ese código.' using errcode = 'P0001';
  end;

  if v_costo is not null then
    insert into public.productos_costos (producto_id, negocio_id, costo)
    values (v_id, c.negocio, v_costo)
    on conflict (producto_id) do update set costo = excluded.costo
      where public.productos_costos.costo is distinct from excluded.costo;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Movimiento de inventario (solo el dueño).
--    p: { productoId, tipo: 'entrada' | 'ajuste' | 'consumo_interno' | 'salida_barbero' | 'devolucion',
--         cantidad?, conteo? (ajuste), costoUnitario? (entrada), barberoId? (salida), motivo? }
--    Una entrada con costo recalcula el costo promedio. Lo que se lleva un
--    barbero queda como cargo a precio barbero (o al público si no tiene).
-- ---------------------------------------------------------------------

create or replace function public.panel_inventario_movimiento(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_producto public.productos;
  v_tipo text := p ->> 'tipo';
  v_cantidad bigint := privado.a_entero(p ->> 'cantidad');
  v_costo bigint := privado.a_entero(p ->> 'costoUnitario');
  v_motivo text := privado.texto_opcional(p ->> 'motivo', 200, 'El motivo');
  v_stock integer;
  v_costo_actual bigint;
  v_barbero uuid;
  v_mov uuid;
  v_precio bigint;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra el inventario.' using errcode = '42501';
  end if;
  select * into v_producto from public.productos
   where id = privado.a_uuid(p ->> 'productoId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese producto no existe.' using errcode = 'P0001';
  end if;
  if not v_producto.controla_inventario then
    raise exception '% no lleva inventario.', v_producto.nombre using errcode = 'P0001';
  end if;
  if v_tipo is null or v_tipo not in ('entrada', 'ajuste', 'consumo_interno', 'salida_barbero', 'devolucion') then
    raise exception 'Elige qué movimiento vas a registrar.' using errcode = 'P0001';
  end if;
  v_stock := privado.stock(v_producto.id);

  if v_tipo = 'ajuste' then
    v_cantidad := privado.a_entero(p ->> 'conteo');
    if v_cantidad is null or v_cantidad > 100000 then
      raise exception 'Escribe cuántas unidades contaste, en números enteros.' using errcode = 'P0001';
    end if;
    v_cantidad := v_cantidad - v_stock;
    if v_cantidad = 0 then
      raise exception 'El conteo coincide con el stock: no hay nada que ajustar.' using errcode = 'P0001';
    end if;
    v_motivo := coalesce(v_motivo, 'Conteo físico');
  else
    if v_cantidad is null or v_cantidad not between 1 and 10000 then
      raise exception 'Escribe la cantidad en unidades enteras (de 1 a 10.000).' using errcode = 'P0001';
    end if;
  end if;

  if v_tipo = 'entrada' then
    if (p ->> 'costoUnitario') is not null and btrim(p ->> 'costoUnitario') <> '' and v_costo is null then
      raise exception 'El costo debe ser en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
    end if;
    if v_costo is not null then
      select costo into v_costo_actual from public.productos_costos where producto_id = v_producto.id;
      insert into public.productos_costos (producto_id, negocio_id, costo)
      values (v_producto.id, c.negocio,
              case when v_costo_actual is null or v_stock <= 0 then v_costo
                   else round((v_stock * v_costo_actual + v_cantidad * v_costo)::numeric / (v_stock + v_cantidad))::bigint end)
      on conflict (producto_id) do update set costo = excluded.costo;
    end if;
  elsif v_tipo = 'consumo_interno' then
    if v_motivo is null or length(v_motivo) < 3 then
      raise exception 'Escribe en qué se usó.' using errcode = 'P0001';
    end if;
    v_cantidad := -v_cantidad;
  elsif v_tipo = 'salida_barbero' then
    v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
    v_cantidad := -v_cantidad;
  elsif v_tipo = 'devolucion' then
    if v_motivo is null or length(v_motivo) < 3 then
      raise exception 'Escribe el motivo de la devolución.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, costo_unitario, motivo, barbero_id, creado_por)
  values (c.negocio, v_producto.id, v_tipo, v_cantidad,
          coalesce(v_costo, (select pc.costo from public.productos_costos pc where pc.producto_id = v_producto.id)),
          v_motivo, v_barbero, c.usuario)
  returning id into v_mov;

  if v_tipo = 'salida_barbero' then
    v_precio := coalesce(v_producto.precio_barbero, v_producto.precio);
    if v_precio > 0 then
      insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, movimiento_inventario_id, creado_por)
      values (c.negocio, v_barbero, 'producto', v_precio * (-v_cantidad), c.hoy,
              v_producto.nombre || case when v_cantidad < -1 then ' ×' || (-v_cantidad) else '' end, v_mov, c.usuario);
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_mov, 'stock', privado.stock(v_producto.id));
end
$$;

-- Anular un movimiento de inventario (no las ventas: esas se anulan con la venta).
-- p: { movimientoId, motivo }
create or replace function public.panel_inventario_anular(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_mov public.movimientos_inventario;
  v_motivo text := btrim(coalesce(p ->> 'motivo', ''));
  v_cargo public.cargos_barbero;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño administra el inventario.' using errcode = '42501';
  end if;
  select * into v_mov from public.movimientos_inventario
   where id = privado.a_uuid(p ->> 'movimientoId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese movimiento no existe.' using errcode = 'P0001';
  end if;
  if v_mov.anulado_en is not null then
    raise exception 'Este movimiento ya está anulado.' using errcode = 'P0001';
  end if;
  if v_mov.tipo = 'venta' then
    raise exception 'Es una venta: anúlala desde Ventas.' using errcode = 'P0001';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 200 then
    raise exception 'Escribe el motivo de la anulación (de 5 a 200 caracteres).' using errcode = 'P0001';
  end if;
  select * into v_cargo from public.cargos_barbero where movimiento_inventario_id = v_mov.id for update;
  if v_cargo.id is not null then
    if v_cargo.liquidacion_id is not null then
      raise exception 'Ese producto ya se le descontó al barbero en una liquidación.' using errcode = 'P0001';
    end if;
    if v_cargo.anulado_en is null then
      update public.cargos_barbero set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
       where id = v_cargo.id;
    end if;
  end if;
  update public.movimientos_inventario set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
   where id = v_mov.id;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Cargos a barberos
-- ---------------------------------------------------------------------

create or replace function privado.cargo_json(p_cargo uuid, p_dueno boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', cb.id,
    'barbero', jsonb_build_object('id', b.id, 'nombre', b.nombre),
    'tipo', cb.tipo,
    'fecha', cb.fecha,
    'concepto', cb.concepto,
    'monto', cb.monto,
    'origen', case when cb.caja_movimiento_id is not null or cb.caja_sesion_id is not null then 'caja'
                   when cb.movimiento_inventario_id is not null then 'inventario'
                   else 'manual' end,
    'puedeAnular', p_dueno and cb.anulado_en is null and cb.liquidacion_id is null
                   and cb.caja_movimiento_id is null
  )
  from public.cargos_barbero cb
  join public.barberos b on b.id = cb.barbero_id
  where cb.id = p_cargo
$$;

-- Pendientes por descontar. p: { barberoId? }
create or replace function public.panel_cargos(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_filtro uuid;
begin
  select * into c from privado.panel_contexto();
  v_filtro := case when c.dueno then privado.a_uuid(p ->> 'barberoId') else c.barbero end;
  return jsonb_build_object(
    'cargos', coalesce((
      select jsonb_agg(privado.cargo_json(cb.id, c.dueno) order by cb.fecha desc, cb.creado_en desc)
      from public.cargos_barbero cb
      join public.barberos b on b.id = cb.barbero_id
      where cb.negocio_id = c.negocio and cb.anulado_en is null and cb.liquidacion_id is null
        and (v_filtro is null or cb.barbero_id = v_filtro)
        and cb.fecha >= coalesce(b.liquidar_desde, '-infinity'::date)
    ), '[]'::jsonb)
  );
end
$$;

-- Cargo manual (anticipo, retardo, arriendo, faltante...). Solo el dueño.
-- p: { barberoId, tipo: 'arriendo' | 'faltante' | 'otro', monto, concepto, fecha? }
create or replace function public.panel_cargo_crear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero uuid;
  v_tipo text := p ->> 'tipo';
  v_monto bigint := privado.a_entero(p ->> 'monto');
  v_concepto text := privado.texto_opcional(p ->> 'concepto', 200, 'El concepto');
  v_fecha date;
  v_id uuid;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño registra cargos a los barberos.' using errcode = '42501';
  end if;
  v_barbero := privado.panel_barbero(c.negocio, c.dueno, c.barbero, privado.a_uuid(p ->> 'barberoId'));
  if v_tipo is null or v_tipo not in ('arriendo', 'faltante', 'otro') then
    raise exception 'Elige el tipo de cargo.' using errcode = 'P0001';
  end if;
  if v_monto is null or v_monto <= 0 or v_monto > 20000000 then
    raise exception 'Escribe el valor en pesos enteros, sin puntos ni decimales.' using errcode = 'P0001';
  end if;
  if v_concepto is null or length(v_concepto) < 3 then
    raise exception 'Escribe el concepto del cargo.' using errcode = 'P0001';
  end if;
  v_fecha := coalesce(privado.a_fecha(p ->> 'fecha'), c.hoy);
  if v_fecha > c.hoy + 31 then
    raise exception 'La fecha del cargo es muy lejana.' using errcode = 'P0001';
  end if;
  if v_fecha < (select liquidar_desde from public.barberos where id = v_barbero) then
    raise exception 'Esa fecha es anterior al corte de liquidación del barbero.' using errcode = 'P0001';
  end if;
  insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, creado_por)
  values (c.negocio, v_barbero, v_tipo, v_monto, v_fecha, v_concepto, c.usuario)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- p: { cargoId, motivo }
create or replace function public.panel_cargo_anular(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cargo public.cargos_barbero;
  v_motivo text := btrim(coalesce(p ->> 'motivo', ''));
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño anula cargos.' using errcode = '42501';
  end if;
  select * into v_cargo from public.cargos_barbero
   where id = privado.a_uuid(p ->> 'cargoId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese cargo no existe.' using errcode = 'P0001';
  end if;
  if v_cargo.anulado_en is not null then
    raise exception 'Este cargo ya está anulado.' using errcode = 'P0001';
  end if;
  if v_cargo.liquidacion_id is not null then
    raise exception 'Ese cargo ya está en una liquidación.' using errcode = 'P0001';
  end if;
  if v_cargo.caja_movimiento_id is not null then
    raise exception 'Es un vale de la caja: anúlalo desde la caja.' using errcode = 'P0001';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 200 then
    raise exception 'Escribe el motivo de la anulación (de 5 a 200 caracteres).' using errcode = 'P0001';
  end if;
  update public.cargos_barbero set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
   where id = v_cargo.id;
  if v_cargo.movimiento_inventario_id is not null then
    update public.movimientos_inventario set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = v_motivo
     where id = v_cargo.movimiento_inventario_id and anulado_en is null;
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Liquidaciones
-- ---------------------------------------------------------------------

-- Periodo sugerido para la próxima liquidación de un barbero: desde el día
-- siguiente a la última (o desde su corte), por el periodo del negocio,
-- sin pasar de hoy.
create or replace function privado.liquidacion_sugerida(p_barbero uuid, p_hoy date)
returns table (desde date, hasta date)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select bb.id, bb.liquidar_desde, n.liquidacion_periodo_dias as periodo
    from public.barberos bb join public.negocios n on n.id = bb.negocio_id
    where bb.id = p_barbero
  ),
  ultima as (
    select max(l.hasta) as hasta from public.liquidaciones l
    where l.barbero_id = p_barbero and l.estado <> 'anulada'
  ),
  primera_venta as (
    select min(v.fecha) as fecha
    from public.lineas_venta lv join public.visitas v on v.id = lv.visita_id and v.estado = 'cobrada'
    where lv.barbero_id = p_barbero and lv.liquidacion_id is null
  ),
  d as (
    select coalesce(u.hasta + 1, b.liquidar_desde, pv.fecha, p_hoy) as desde, b.periodo
    from b, ultima u, primera_venta pv
  )
  select d.desde, least(p_hoy, d.desde + d.periodo - 1)
  from d
$$;

-- Lo pendiente de un barbero hasta una fecha: ventas cobradas sin liquidar,
-- propinas que no recibió en mano y cargos.
create or replace function privado.liquidacion_pendiente(p_barbero uuid, p_hasta date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select coalesce(liquidar_desde, '-infinity'::date) as corte, arriendo_por_periodo from public.barberos where id = p_barbero
  ),
  lineas as (
    select lv.*, v.fecha, v.numero
    from public.lineas_venta lv
    join public.visitas v on v.id = lv.visita_id and v.estado = 'cobrada'
    cross join b
    where lv.barbero_id = p_barbero and lv.liquidacion_id is null
      and v.fecha >= b.corte and v.fecha <= p_hasta
  ),
  propinas as (
    select pr.*
    from public.propinas pr
    left join public.visitas v on v.id = pr.visita_id
    cross join b
    where pr.barbero_id = p_barbero and pr.liquidacion_id is null and pr.anulado_en is null and pr.se_liquida
      and (pr.visita_id is null or v.estado = 'cobrada')
      and pr.fecha >= b.corte and pr.fecha <= p_hasta
  ),
  cargos as (
    select cb.*
    from public.cargos_barbero cb cross join b
    where cb.barbero_id = p_barbero and cb.liquidacion_id is null and cb.anulado_en is null
      and cb.fecha >= b.corte and cb.fecha <= p_hasta
  )
  select jsonb_build_object(
    'servicios', (select coalesce(sum(comision_monto), 0) from lineas where tipo = 'servicio'),
    'productos', (select coalesce(sum(comision_monto), 0) from lineas where tipo = 'producto'),
    'vendido', (select coalesce(sum(subtotal), 0) from lineas),
    'ventas', (select count(distinct visita_id) from lineas),
    'propinas', (select coalesce(sum(monto), 0) from propinas),
    'cargos', (select coalesce(sum(monto), 0) from cargos),
    'arriendo', (select arriendo_por_periodo from b),
    'detalleVentas', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', l.fecha, 'numero', l.numero, 'descripcion', l.descripcion,
                                          'cantidad', l.cantidad, 'subtotal', l.subtotal, 'comision', l.comision_monto,
                                          'tipo', l.tipo) order by l.fecha, l.numero)
      from lineas l
    ), '[]'::jsonb),
    'detallePropinas', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', pr.fecha, 'monto', pr.monto) order by pr.fecha) from propinas pr
    ), '[]'::jsonb),
    'detalleCargos', coalesce((
      select jsonb_agg(jsonb_build_object('id', cg.id, 'tipo', cg.tipo, 'fecha', cg.fecha, 'concepto', cg.concepto,
                                          'monto', cg.monto) order by cg.fecha, cg.creado_en)
      from cargos cg
    ), '[]'::jsonb)
  )
$$;

-- p: {}  El dueño ve a todos los barberos; el barbero, lo suyo.
create or replace function public.panel_liquidaciones(p jsonb)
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
  return jsonb_build_object(
    'dueno', c.dueno,
    'hoy', c.hoy,
    'barberos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'nombre', b.nombre,
        'arriendo', b.arriendo_por_periodo,
        'sugerida', (select jsonb_build_object('desde', s.desde, 'hasta', s.hasta)
                       from privado.liquidacion_sugerida(b.id, c.hoy) s),
        'pendiente', (select privado.liquidacion_pendiente(b.id, c.hoy) - 'detalleVentas' - 'detallePropinas')
      ) order by b.orden, b.nombre)
      from public.barberos b
      where b.negocio_id = c.negocio and b.activo and (c.dueno or b.id = c.barbero)
    ), '[]'::jsonb),
    'liquidaciones', coalesce((
      select jsonb_agg(x.fila order by x.hasta desc, x.creado_en desc)
      from (
        select l.hasta, l.creado_en, jsonb_build_object(
          'id', l.id, 'barbero', b.nombre, 'barberoId', b.id, 'desde', l.desde, 'hasta', l.hasta,
          'estado', l.estado, 'neto', l.neto,
          'pagado', (select coalesce(sum(lp.monto), 0) from public.liquidacion_pagos lp where lp.liquidacion_id = l.id)
        ) as fila
        from public.liquidaciones l
        join public.barberos b on b.id = l.barbero_id
        where l.negocio_id = c.negocio
          and (c.dueno or (l.barbero_id = c.barbero and l.estado in ('aprobada', 'pagada')))
        order by l.hasta desc, l.creado_en desc
        limit 60
      ) x
    ), '[]'::jsonb)
  );
end
$$;

-- Vista previa de una liquidación nueva (solo el dueño).
-- p: { barberoId, desde?, hasta? }
create or replace function public.panel_liquidacion_preparar(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero public.barberos;
  v_desde date;
  v_hasta date;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño liquida a los barberos.' using errcode = '42501';
  end if;
  select * into v_barbero from public.barberos
   where id = privado.a_uuid(p ->> 'barberoId') and negocio_id = c.negocio;
  if not found then
    raise exception 'Ese barbero no existe.' using errcode = 'P0001';
  end if;
  select s.desde, s.hasta into v_desde, v_hasta from privado.liquidacion_sugerida(v_barbero.id, c.hoy) s;
  v_desde := coalesce(privado.a_fecha(p ->> 'desde'), v_desde);
  v_hasta := coalesce(privado.a_fecha(p ->> 'hasta'), v_hasta);
  return jsonb_build_object(
    'barbero', jsonb_build_object('id', v_barbero.id, 'nombre', v_barbero.nombre,
                                  'arriendo', v_barbero.arriendo_por_periodo, 'corte', v_barbero.liquidar_desde),
    'desde', v_desde,
    'hasta', v_hasta,
    'hoy', c.hoy,
    -- Si ya se liquidó hasta hoy, la fecha sugerida de inicio queda después del final.
    'alDia', v_desde > v_hasta,
    'cruce', case when v_desde <= v_hasta then (
      select jsonb_build_object('desde', l.desde, 'hasta', l.hasta, 'estado', l.estado)
      from public.liquidaciones l
      where l.barbero_id = v_barbero.id and l.estado <> 'anulada'
        and l.periodo && daterange(v_desde, v_hasta, '[]')
      limit 1
    ) end,
    'pendiente', privado.liquidacion_pendiente(v_barbero.id, v_hasta)
  );
end
$$;

-- Crea la liquidación en borrador con todo lo pendiente hasta "hasta".
-- p: { barberoId, desde, hasta, arriendo: boolean, cargosExcluidos?: [id],
--      ajustes?: [{ descripcion, monto }]  (monto con signo), observaciones? }
create or replace function public.panel_liquidacion_crear(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_barbero public.barberos;
  v_desde date := privado.a_fecha(p ->> 'desde');
  v_hasta date := privado.a_fecha(p ->> 'hasta');
  v_excluidos uuid[];
  v_id uuid;
  v_serv bigint;
  v_prod bigint;
  v_prop bigint;
  v_desc bigint := 0;
  v_favor bigint := 0;
  v_orden smallint := 0;
  v_obs text := privado.texto_opcional(p ->> 'observaciones', 500, 'Las observaciones');
  a jsonb;
  v_monto bigint;
  v_texto text;
  cg record;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño liquida a los barberos.' using errcode = '42501';
  end if;
  select * into v_barbero from public.barberos
   where id = privado.a_uuid(p ->> 'barberoId') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Ese barbero no existe.' using errcode = 'P0001';
  end if;
  if v_desde is null or v_hasta is null or v_hasta < v_desde then
    raise exception 'Revisa las fechas del periodo.' using errcode = 'P0001';
  end if;
  if v_hasta > c.hoy then
    raise exception 'El periodo no puede terminar después de hoy.' using errcode = 'P0001';
  end if;
  if (p -> 'cargosExcluidos') is not null and jsonb_typeof(p -> 'cargosExcluidos') <> 'array'
     or (p -> 'ajustes') is not null and jsonb_typeof(p -> 'ajustes') <> 'array' then
    raise exception 'Revisa los datos e intenta otra vez.' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(privado.a_uuid(e)), '{}') into v_excluidos
    from jsonb_array_elements_text(coalesce(p -> 'cargosExcluidos', '[]'::jsonb)) e;

  begin
    insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta, observaciones, creado_por)
    values (c.negocio, v_barbero.id, v_desde, v_hasta, v_obs, c.usuario)
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Ya hay una liquidación de % que cubre parte de esas fechas.', v_barbero.nombre using errcode = 'P0001';
  end;

  -- Ventas y propinas pendientes hasta "hasta" (desde el corte del barbero).
  update public.lineas_venta lv set liquidacion_id = v_id
    from public.visitas v
   where v.id = lv.visita_id and v.estado = 'cobrada'
     and lv.barbero_id = v_barbero.id and lv.liquidacion_id is null
     and v.fecha >= coalesce(v_barbero.liquidar_desde, '-infinity'::date) and v.fecha <= v_hasta;
  update public.propinas pr set liquidacion_id = v_id
   where pr.barbero_id = v_barbero.id and pr.liquidacion_id is null and pr.anulado_en is null and pr.se_liquida
     and pr.fecha >= coalesce(v_barbero.liquidar_desde, '-infinity'::date) and pr.fecha <= v_hasta
     and (pr.visita_id is null or exists (select 1 from public.visitas v where v.id = pr.visita_id and v.estado = 'cobrada'));

  select coalesce(sum(comision_monto) filter (where tipo = 'servicio'), 0),
         coalesce(sum(comision_monto) filter (where tipo = 'producto'), 0)
    into v_serv, v_prod
    from public.lineas_venta where liquidacion_id = v_id;
  select coalesce(sum(monto), 0) into v_prop from public.propinas where liquidacion_id = v_id;

  if v_serv > 0 then
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, 'comision_servicios', 'Comisión de servicios', v_serv, 1);
  end if;
  if v_prod > 0 then
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, 'comision_productos', 'Comisión de productos', v_prod, 2);
  end if;
  if v_prop > 0 then
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, 'propinas', 'Propinas por medios electrónicos', v_prop, 3);
  end if;
  v_orden := 10;

  -- Cargos pendientes (salvo los que se dejan para después).
  for cg in
    select * from public.cargos_barbero
     where barbero_id = v_barbero.id and liquidacion_id is null and anulado_en is null
       and fecha >= coalesce(v_barbero.liquidar_desde, '-infinity'::date) and fecha <= v_hasta
       and not (id = any (v_excluidos))
     order by fecha, creado_en
  loop
    update public.cargos_barbero set liquidacion_id = v_id where id = cg.id;
    v_orden := v_orden + 1;
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, cg.tipo,
            coalesce(cg.concepto, initcap(cg.tipo)) || ' · ' || privado.dia_mes(cg.fecha), -cg.monto, v_orden);
    v_desc := v_desc + cg.monto;
  end loop;

  if coalesce((p ->> 'arriendo')::boolean, false) and v_barbero.arriendo_por_periodo > 0 then
    v_orden := v_orden + 1;
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, 'arriendo', 'Arriendo del periodo', -v_barbero.arriendo_por_periodo, v_orden);
    v_desc := v_desc + v_barbero.arriendo_por_periodo;
  end if;

  for a in select * from jsonb_array_elements(coalesce(p -> 'ajustes', '[]'::jsonb)) loop
    v_texto := privado.texto_opcional(a ->> 'descripcion', 200, 'La descripción del ajuste');
    v_monto := case when (a ->> 'monto') ~ '^-?[0-9]{1,10}$' then (a ->> 'monto')::bigint end;
    if v_texto is null or length(v_texto) < 3 then
      raise exception 'Escribe la descripción de cada ajuste.' using errcode = 'P0001';
    end if;
    if v_monto is null or v_monto = 0 then
      raise exception 'El ajuste «%» debe tener un valor en pesos enteros (negativo si es un descuento).', v_texto
        using errcode = 'P0001';
    end if;
    v_orden := v_orden + 1;
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_id, 'ajuste', v_texto, v_monto, v_orden);
    if v_monto > 0 then v_favor := v_favor + v_monto; else v_desc := v_desc - v_monto; end if;
  end loop;

  if v_serv = 0 and v_prod = 0 and v_prop = 0 and v_desc = 0 and v_favor = 0 then
    raise exception 'No hay nada que liquidar en ese periodo.' using errcode = 'P0001';
  end if;

  update public.liquidaciones
     set total_servicios = v_serv, total_productos = v_prod, total_propinas = v_prop,
         total_descuentos = v_desc, total_a_favor = v_favor
   where id = v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- Detalle de una liquidación. El barbero solo ve las suyas aprobadas o pagadas.
-- p: { id }
create or replace function public.panel_liquidacion(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_liq public.liquidaciones;
begin
  select * into c from privado.panel_contexto();
  select * into v_liq from public.liquidaciones
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio;
  if not found or not (c.dueno or (v_liq.barbero_id = c.barbero and v_liq.estado in ('aprobada', 'pagada', 'anulada'))) then
    raise exception 'Esa liquidación no existe.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'dueno', c.dueno,
    'negocio', (select n.nombre from public.negocios n where n.id = c.negocio),
    'id', v_liq.id,
    'barbero', (select jsonb_build_object('id', b.id, 'nombre', b.nombre) from public.barberos b where b.id = v_liq.barbero_id),
    'desde', v_liq.desde,
    'hasta', v_liq.hasta,
    'estado', v_liq.estado,
    'totales', jsonb_build_object(
      'servicios', v_liq.total_servicios, 'productos', v_liq.total_productos, 'propinas', v_liq.total_propinas,
      'aFavor', v_liq.total_a_favor, 'descuentos', v_liq.total_descuentos, 'neto', v_liq.neto),
    'observaciones', v_liq.observaciones,
    'creadaEn', v_liq.creado_en,
    'aprobadaEn', v_liq.aprobada_en,
    'aprobadaPor', (select u.nombre from public.usuarios u where u.id = v_liq.aprobada_por),
    'pagadaEn', v_liq.pagada_en,
    'motivoAnulacion', v_liq.motivo_anulacion,
    'conceptos', coalesce((
      select jsonb_agg(jsonb_build_object('tipo', lc.tipo, 'descripcion', lc.descripcion, 'monto', lc.monto)
                       order by lc.orden, lc.creado_en)
      from public.liquidacion_conceptos lc where lc.liquidacion_id = v_liq.id
    ), '[]'::jsonb),
    'ventas', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', v.fecha, 'numero', v.numero, 'descripcion', lv.descripcion,
                                          'cantidad', lv.cantidad, 'subtotal', lv.subtotal, 'comision', lv.comision_monto,
                                          'tipo', lv.tipo) order by v.fecha, v.numero)
      from public.lineas_venta lv join public.visitas v on v.id = lv.visita_id
      where lv.liquidacion_id = v_liq.id
    ), '[]'::jsonb),
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('metodo', m.nombre, 'monto', lp.monto, 'pagadoEn', lp.pagado_en) order by lp.pagado_en)
      from public.liquidacion_pagos lp join public.metodos_pago m on m.id = lp.metodo_pago_id
      where lp.liquidacion_id = v_liq.id
    ), '[]'::jsonb),
    'pagado', (select coalesce(sum(lp.monto), 0) from public.liquidacion_pagos lp where lp.liquidacion_id = v_liq.id),
    'metodos', case when c.dueno then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'esEfectivo', m.es_efectivo)
                       order by m.orden, m.es_efectivo desc, m.nombre)
      from public.metodos_pago m where m.negocio_id = c.negocio and m.activo
    ), '[]'::jsonb) else '[]'::jsonb end,
    'cajaAbierta', exists (select 1 from public.caja_sesiones cs where cs.negocio_id = c.negocio and cs.estado = 'abierta')
  );
end
$$;

-- Aprobar: los valores quedan congelados. Si el neto queda negativo (los
-- descuentos pasan lo ganado), el saldo pasa como cargo a la siguiente
-- liquidación y esta queda en cero, pagada.
-- p: { id }
create or replace function public.panel_liquidacion_aprobar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_liq public.liquidaciones;
  v_saldo bigint;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño aprueba liquidaciones.' using errcode = '42501';
  end if;
  select * into v_liq from public.liquidaciones
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Esa liquidación no existe.' using errcode = 'P0001';
  end if;
  if v_liq.estado <> 'borrador' then
    raise exception 'Esa liquidación ya no está en borrador.' using errcode = 'P0001';
  end if;
  if v_liq.neto < 0 then
    v_saldo := -v_liq.neto;
    insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto, orden)
    values (c.negocio, v_liq.id, 'saldo', 'Saldo que pasa a la próxima liquidación', v_saldo, 900);
    update public.liquidaciones set total_a_favor = total_a_favor + v_saldo where id = v_liq.id;
    insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, creado_por)
    values (c.negocio, v_liq.barbero_id, 'otro', v_saldo, v_liq.hasta + 1,
            'Saldo de la liquidación del ' || privado.dia_mes(v_liq.desde) || ' al ' || privado.dia_mes(v_liq.hasta),
            c.usuario);
  end if;
  update public.liquidaciones
     set estado = 'aprobada', aprobada_en = now(), aprobada_por = c.usuario
   where id = v_liq.id;
  -- Nada que pagar: queda pagada de una vez.
  update public.liquidaciones set estado = 'pagada', pagada_en = now()
   where id = v_liq.id and neto = 0;
  return jsonb_build_object('ok', true, 'saldo', coalesce(v_saldo, 0));
end
$$;

-- Descartar un borrador: lo que tenía queda pendiente otra vez.
-- p: { id }
create or replace function public.panel_liquidacion_descartar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_liq public.liquidaciones;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño liquida a los barberos.' using errcode = '42501';
  end if;
  select * into v_liq from public.liquidaciones
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio
   for update;
  if not found or v_liq.estado <> 'borrador' then
    raise exception 'Solo se descarta una liquidación en borrador.' using errcode = 'P0001';
  end if;
  update public.lineas_venta set liquidacion_id = null where liquidacion_id = v_liq.id;
  update public.propinas set liquidacion_id = null where liquidacion_id = v_liq.id;
  update public.cargos_barbero set liquidacion_id = null where liquidacion_id = v_liq.id;
  delete from public.liquidaciones where id = v_liq.id;
  return jsonb_build_object('ok', true);
end
$$;

-- Registrar el pago (uno o varios medios). Lo pagado en efectivo sale de la
-- caja abierta. Cuando se completa el neto, queda pagada.
-- p: { id, pagos: [{ metodoPagoId, monto }] }
create or replace function public.panel_liquidacion_pagar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_liq public.liquidaciones;
  v_pagado bigint;
  v_nuevo bigint := 0;
  v_caja uuid;
  v_metodo public.metodos_pago;
  v_mov uuid;
  v_barbero text;
  pg jsonb;
  v_monto bigint;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño paga liquidaciones.' using errcode = '42501';
  end if;
  select * into v_liq from public.liquidaciones
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio
   for update;
  if not found then
    raise exception 'Esa liquidación no existe.' using errcode = 'P0001';
  end if;
  if v_liq.estado <> 'aprobada' then
    raise exception 'Solo se pagan liquidaciones aprobadas.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'pagos') <> 'array' or jsonb_array_length(p -> 'pagos') not between 1 and 4 then
    raise exception 'Indica con qué medio se paga.' using errcode = 'P0001';
  end if;
  select coalesce(sum(monto), 0) into v_pagado from public.liquidacion_pagos where liquidacion_id = v_liq.id;
  select nombre into v_barbero from public.barberos where id = v_liq.barbero_id;
  select id into v_caja from public.caja_sesiones where negocio_id = c.negocio and estado = 'abierta' for update;

  for pg in select * from jsonb_array_elements(p -> 'pagos') loop
    select * into v_metodo from public.metodos_pago
     where id = privado.a_uuid(pg ->> 'metodoPagoId') and negocio_id = c.negocio and activo;
    if not found then
      raise exception 'Ese medio de pago ya no está disponible.' using errcode = 'P0001';
    end if;
    v_monto := privado.a_entero(pg ->> 'monto');
    if v_monto is null or v_monto <= 0 then
      raise exception 'Cada pago debe ser mayor que cero, en pesos enteros.' using errcode = 'P0001';
    end if;
    v_mov := null;
    if v_metodo.es_efectivo then
      if v_caja is null then
        raise exception 'La caja está cerrada: ábrela para pagar en efectivo, o paga por otro medio.' using errcode = 'P0001';
      end if;
      insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto, barbero_id, creado_por)
      values (c.negocio, v_caja, 'pago_liquidacion', v_monto,
              'Liquidación de ' || v_barbero || ' (' || privado.dia_mes(v_liq.desde) || ' al ' || privado.dia_mes(v_liq.hasta) || ')',
              v_liq.barbero_id, c.usuario)
      returning id into v_mov;
    end if;
    insert into public.liquidacion_pagos (negocio_id, liquidacion_id, metodo_pago_id, monto, caja_movimiento_id, creado_por)
    values (c.negocio, v_liq.id, v_metodo.id, v_monto, v_mov, c.usuario);
    v_nuevo := v_nuevo + v_monto;
  end loop;

  if v_pagado + v_nuevo > v_liq.neto then
    raise exception 'Los pagos suman % y solo quedan % por pagar.', privado.pesos(v_nuevo), privado.pesos(v_liq.neto - v_pagado)
      using errcode = 'P0001';
  end if;
  if v_pagado + v_nuevo = v_liq.neto then
    update public.liquidaciones set estado = 'pagada', pagada_en = now() where id = v_liq.id;
  end if;
  return jsonb_build_object('ok', true, 'pagado', v_pagado + v_nuevo, 'pendiente', v_liq.neto - v_pagado - v_nuevo);
end
$$;

-- Anular una liquidación aprobada que todavía no tiene pagos. Lo que tenía
-- queda pendiente otra vez (y el saldo que había pasado, se anula).
-- p: { id, motivo }
create or replace function public.panel_liquidacion_anular(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_liq public.liquidaciones;
  v_motivo text := btrim(coalesce(p ->> 'motivo', ''));
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño anula liquidaciones.' using errcode = '42501';
  end if;
  select * into v_liq from public.liquidaciones
   where id = privado.a_uuid(p ->> 'id') and negocio_id = c.negocio
   for update;
  if not found or v_liq.estado not in ('aprobada', 'pagada') then
    raise exception 'Solo se anula una liquidación aprobada.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.liquidacion_pagos lp where lp.liquidacion_id = v_liq.id) then
    raise exception 'Esta liquidación ya tiene pagos registrados: no se puede anular.' using errcode = 'P0001';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 300 then
    raise exception 'Escribe el motivo de la anulación (de 5 a 300 caracteres).' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.cargos_barbero cb
     where cb.barbero_id = v_liq.barbero_id and cb.fecha = v_liq.hasta + 1 and cb.tipo = 'otro'
       and cb.concepto = 'Saldo de la liquidación del ' || privado.dia_mes(v_liq.desde) || ' al ' || privado.dia_mes(v_liq.hasta)
       and cb.liquidacion_id is not null and cb.anulado_en is null
  ) then
    raise exception 'El saldo de esta liquidación ya se descontó en otra: anula primero esa.' using errcode = 'P0001';
  end if;
  update public.cargos_barbero
     set anulado_en = now(), anulado_por = c.usuario, motivo_anulacion = 'Liquidación anulada: ' || left(v_motivo, 150)
   where barbero_id = v_liq.barbero_id and fecha = v_liq.hasta + 1 and tipo = 'otro'
     and concepto = 'Saldo de la liquidación del ' || privado.dia_mes(v_liq.desde) || ' al ' || privado.dia_mes(v_liq.hasta)
     and liquidacion_id is null and anulado_en is null;
  update public.liquidaciones
     set estado = 'anulada', anulada_en = now(), anulada_por = c.usuario, motivo_anulacion = v_motivo
   where id = v_liq.id;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
-- Reportes (solo el dueño)
-- p: { desde?, hasta? }  Por defecto, el mes en curso hasta hoy.
-- ---------------------------------------------------------------------

create or replace function privado.reporte_totales(p_negocio uuid, p_desde date, p_hasta date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (
    select * from public.visitas
    where negocio_id = p_negocio and estado = 'cobrada' and fecha between p_desde and p_hasta
  ),
  l as (
    select lv.*, lc.costo_unitario
    from public.lineas_venta lv
    join v on v.id = lv.visita_id
    left join public.lineas_venta_costos lc on lc.linea_id = lv.id
  )
  select jsonb_build_object(
    'ventas', (select count(*) from v),
    'vendido', (select coalesce(sum(total), 0) from v),
    'servicios', (select coalesce(sum(subtotal), 0) from l where tipo = 'servicio'),
    'productos', (select coalesce(sum(subtotal), 0) from l where tipo = 'producto'),
    'comisiones', (select coalesce(sum(comision_monto), 0) from l),
    'utilidadBruta', (select coalesce(sum(subtotal - comision_monto), 0) from l),
    'costoProductos', (select coalesce(sum(costo_unitario * cantidad), 0) from l where tipo = 'producto' and costo_unitario is not null),
    'productosSinCosto', (select count(*) from l where tipo = 'producto' and costo_unitario is null),
    'propinas', (select coalesce(sum(pr.monto), 0) from public.propinas pr join v on v.id = pr.visita_id where pr.anulado_en is null),
    'diasConVentas', (select count(distinct fecha) from v),
    'ticketPromedio', (select coalesce(round(avg(total)), 0)::bigint from v)
  )
$$;

create or replace function public.panel_reportes(p jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  v_desde date;
  v_hasta date;
  v_dias integer;
  v_mes_actual boolean;
begin
  select * into c from privado.panel_contexto();
  if not c.dueno then
    raise exception 'Solo el dueño ve los reportes.' using errcode = '42501';
  end if;
  v_desde := coalesce(privado.a_fecha(p ->> 'desde'), date_trunc('month', c.hoy)::date);
  v_hasta := coalesce(privado.a_fecha(p ->> 'hasta'), c.hoy);
  if v_hasta < v_desde then
    raise exception 'La fecha final es anterior a la inicial.' using errcode = 'P0001';
  end if;
  if v_hasta - v_desde > 400 then
    raise exception 'Elige un rango de máximo 400 días.' using errcode = 'P0001';
  end if;
  v_dias := v_hasta - v_desde + 1;
  v_mes_actual := v_desde = date_trunc('month', c.hoy)::date and v_hasta = c.hoy;

  return (
    with v as (
      select * from public.visitas
      where negocio_id = c.negocio and estado = 'cobrada' and fecha between v_desde and v_hasta
    ),
    l as (
      select lv.*, v.fecha from public.lineas_venta lv join v on v.id = lv.visita_id
    ),
    raices as (
      select v.id, v.fecha, coalesce(cl.fusionado_en_id, cl.id) as cliente
      from v left join public.clientes cl on cl.id = v.cliente_id
    ),
    primeras as (
      select coalesce(cl.fusionado_en_id, cl.id) as cliente, min(vv.fecha) as primera
      from public.visitas vv join public.clientes cl on cl.id = vv.cliente_id
      where vv.negocio_id = c.negocio and vv.estado = 'cobrada'
      group by 1
    )
    select jsonb_build_object(
      'desde', v_desde,
      'hasta', v_hasta,
      'hoy', c.hoy,
      'dias', v_dias,
      'totales', privado.reporte_totales(c.negocio, v_desde, v_hasta),
      'anterior', jsonb_build_object(
        'desde', v_desde - v_dias,
        'hasta', v_desde - 1,
        'totales', privado.reporte_totales(c.negocio, v_desde - v_dias, v_desde - 1)
      ),
      'mesAnterior', case when v_mes_actual then jsonb_build_object(
        'desde', (v_desde - interval '1 month')::date,
        'hasta', least((v_desde - interval '1 month')::date + (v_hasta - v_desde), v_desde - 1),
        'totales', privado.reporte_totales(c.negocio, (v_desde - interval '1 month')::date,
                                           least((v_desde - interval '1 month')::date + (v_hasta - v_desde), v_desde - 1))
      ) end,
      'proyeccion', case when v_mes_actual then jsonb_build_object(
        'diasDelMes', extract(day from (date_trunc('month', c.hoy) + interval '1 month - 1 day'))::integer,
        'vendido', (select round(coalesce(sum(total), 0)::numeric / v_dias
                            * extract(day from (date_trunc('month', c.hoy) + interval '1 month - 1 day')))::bigint from v),
        'utilidadBruta', (select round(coalesce(sum(subtotal - comision_monto), 0)::numeric / v_dias
                            * extract(day from (date_trunc('month', c.hoy) + interval '1 month - 1 day')))::bigint from l)
      ) end,
      'porDia', coalesce((
        select jsonb_agg(jsonb_build_object('fecha', d.fecha::date, 'vendido', coalesce(x.vendido, 0),
                                            'utilidad', coalesce(x.utilidad, 0), 'ventas', coalesce(x.ventas, 0)) order by d.fecha)
        from generate_series(v_desde, v_hasta, interval '1 day') as d(fecha)
        left join (
          select v.fecha, sum(v.total)::bigint as vendido, count(*)::integer as ventas,
                 (select sum(ll.subtotal - ll.comision_monto) from l ll where ll.fecha = v.fecha)::bigint as utilidad
          from v group by v.fecha
        ) x on x.fecha = d.fecha::date
        where v_dias <= 120
      ), '[]'::jsonb),
      'porMes', coalesce((
        select jsonb_agg(jsonb_build_object('mes', to_char(m.mes::date, 'YYYY-MM'), 'vendido', coalesce(x.vendido, 0),
                                            'utilidad', coalesce(x.utilidad, 0), 'ventas', coalesce(x.ventas, 0),
                                            'dias', coalesce(x.dias, 0)) order by m.mes)
        from generate_series(date_trunc('month', c.hoy)::date - interval '11 months', date_trunc('month', c.hoy)::date, interval '1 month') as m(mes)
        left join (
          select date_trunc('month', vv.fecha)::date as mes, sum(vv.total)::bigint as vendido, count(*)::integer as ventas,
                 count(distinct vv.fecha)::integer as dias,
                 sum((select sum(lv.subtotal - lv.comision_monto) from public.lineas_venta lv where lv.visita_id = vv.id))::bigint as utilidad
          from public.visitas vv
          where vv.negocio_id = c.negocio and vv.estado = 'cobrada'
            and vv.fecha >= (date_trunc('month', c.hoy)::date - interval '11 months')::date
          group by 1
        ) x on x.mes = m.mes::date
      ), '[]'::jsonb),
      'porBarbero', coalesce((
        select jsonb_agg(jsonb_build_object('nombre', b.nombre, 'ventas', x.ventas, 'vendido', x.vendido,
                                            'comision', x.comision) order by x.vendido desc)
        from (
          select l.barbero_id, count(distinct l.visita_id)::integer as ventas, sum(l.subtotal)::bigint as vendido,
                 sum(l.comision_monto)::bigint as comision
          from l group by l.barbero_id
        ) x join public.barberos b on b.id = x.barbero_id
      ), '[]'::jsonb),
      'porServicio', coalesce((
        select jsonb_agg(jsonb_build_object('nombre', x.descripcion, 'veces', x.veces, 'vendido', x.vendido) order by x.vendido desc)
        from (
          select l.descripcion, sum(l.cantidad)::integer as veces, sum(l.subtotal)::bigint as vendido
          from l where l.tipo = 'servicio' group by l.descripcion order by 3 desc limit 12
        ) x
      ), '[]'::jsonb),
      'porMetodo', coalesce((
        select jsonb_agg(jsonb_build_object('metodo', x.nombre, 'total', x.total, 'pagos', x.pagos) order by x.total desc)
        from (
          select m.nombre, sum(pg.monto)::bigint as total, count(*)::integer as pagos
          from public.pagos pg join v on v.id = pg.visita_id join public.metodos_pago m on m.id = pg.metodo_pago_id
          group by m.nombre
        ) x
      ), '[]'::jsonb),
      'porDiaSemana', coalesce((
        select jsonb_agg(jsonb_build_object('dia', d.dia, 'ventas', coalesce(x.ventas, 0), 'vendido', coalesce(x.vendido, 0),
                                            'promedio', case when d.veces > 0 then round(coalesce(x.vendido, 0)::numeric / d.veces)::bigint else 0 end)
                         order by d.dia)
        from (
          select extract(dow from g)::integer as dia, count(*)::integer as veces
          from generate_series(v_desde, v_hasta, interval '1 day') g group by 1
        ) d
        left join (
          select extract(dow from v.fecha)::integer as dia, count(*)::integer as ventas, sum(v.total)::bigint as vendido
          from v group by 1
        ) x on x.dia = d.dia
      ), '[]'::jsonb),
      'clientes', jsonb_build_object(
        'nuevos', (select count(distinct r.cliente) from raices r join primeras pr on pr.cliente = r.cliente
                    where pr.primera between v_desde and v_hasta),
        'recurrentes', (select count(distinct r.cliente) from raices r join primeras pr on pr.cliente = r.cliente
                         where pr.primera < v_desde),
        'ventasSinCliente', (select count(*) from raices where cliente is null)
      ),
      'productos', coalesce((
        select jsonb_agg(jsonb_build_object('nombre', x.descripcion, 'unidades', x.unidades, 'vendido', x.vendido) order by x.unidades desc)
        from (
          select l.descripcion, sum(l.cantidad)::integer as unidades, sum(l.subtotal)::bigint as vendido
          from l where l.tipo = 'producto' group by l.descripcion order by 2 desc limit 10
        ) x
      ), '[]'::jsonb),
      -- Horas pico: solo las ventas cobradas en el sistema (las del Excel no traen hora).
      'horas', coalesce((
        select jsonb_agg(jsonb_build_object('hora', x.hora, 'ventas', x.ventas) order by x.hora)
        from (
          select extract(hour from (v.cobrada_en at time zone c.tz))::integer as hora, count(*)::integer as ventas
          from v where v.origen = 'sistema' group by 1
        ) x
      ), '[]'::jsonb)
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

revoke all on function
  public.panel_inventario(jsonb), public.panel_producto_guardar(jsonb), public.panel_inventario_movimiento(jsonb),
  public.panel_inventario_anular(jsonb), public.panel_cargos(jsonb), public.panel_cargo_crear(jsonb),
  public.panel_cargo_anular(jsonb), public.panel_liquidaciones(jsonb), public.panel_liquidacion_preparar(jsonb),
  public.panel_liquidacion_crear(jsonb), public.panel_liquidacion(jsonb), public.panel_liquidacion_aprobar(jsonb),
  public.panel_liquidacion_descartar(jsonb), public.panel_liquidacion_pagar(jsonb), public.panel_liquidacion_anular(jsonb),
  public.panel_reportes(jsonb),
  privado.stock(uuid), privado.texto_opcional(text, integer, text), privado.cargo_json(uuid, boolean),
  privado.liquidacion_sugerida(uuid, date), privado.liquidacion_pendiente(uuid, date),
  privado.reporte_totales(uuid, date, date)
from public, anon, authenticated;

grant execute on function
  public.panel_inventario(jsonb), public.panel_producto_guardar(jsonb), public.panel_inventario_movimiento(jsonb),
  public.panel_inventario_anular(jsonb), public.panel_cargos(jsonb), public.panel_cargo_crear(jsonb),
  public.panel_cargo_anular(jsonb), public.panel_liquidaciones(jsonb), public.panel_liquidacion_preparar(jsonb),
  public.panel_liquidacion_crear(jsonb), public.panel_liquidacion(jsonb), public.panel_liquidacion_aprobar(jsonb),
  public.panel_liquidacion_descartar(jsonb), public.panel_liquidacion_pagar(jsonb), public.panel_liquidacion_anular(jsonb),
  public.panel_reportes(jsonb)
to authenticated;
