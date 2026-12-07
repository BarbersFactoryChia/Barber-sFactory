-- =====================================================================
-- Barber's Factory · 08 · Importador del Excel.
--
-- Funciones que usa el importador (npm run importar) desde el computador
-- del dueño, con la llave secreta. Solo las ejecuta service_role: ni el
-- navegador ni el panel. Son idempotentes: todo lo importado lleva una
-- origen_clave y una segunda corrida no duplica nada.
--
-- No guardan ni devuelven nombres, teléfonos ni cumpleaños fuera de las
-- tablas de clientes: las respuestas son conteos y totales.
--
-- Corren con los permisos de quien las llama (security invoker): si por
-- error alguien le diera permiso de ejecutarlas a un usuario del panel,
-- igual las frenarían las políticas y los permisos de cada tabla.
-- =====================================================================

alter table public.clientes add column origen_clave text;
alter table public.clientes add constraint clientes_origen_clave_unica unique (negocio_id, origen_clave);

-- ---------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------

create or replace function privado.importacion_negocio(p_importacion uuid)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_negocio uuid;
begin
  select negocio_id into v_negocio from public.importaciones where id = p_importacion;
  if v_negocio is null then
    raise exception 'La importación indicada no existe.' using errcode = 'P0001';
  end if;
  return v_negocio;
end
$$;

-- Registro del catálogo al que apunta un texto del Excel, si todavía existe.
create or replace function privado.importacion_buscar(p_negocio uuid, p_tipo text, p_clave text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select m.destino_id
  from public.importacion_mapeos m
  where m.negocio_id = p_negocio
    and m.tipo = p_tipo
    and m.valor_origen_normalizado = p_clave
    and case p_tipo
      when 'barbero' then exists (select 1 from public.barberos x where x.id = m.destino_id and x.negocio_id = p_negocio)
      when 'servicio' then exists (select 1 from public.servicios x where x.id = m.destino_id and x.negocio_id = p_negocio)
      when 'producto' then exists (select 1 from public.productos x where x.id = m.destino_id and x.negocio_id = p_negocio)
      when 'metodo_pago' then exists (select 1 from public.metodos_pago x where x.id = m.destino_id and x.negocio_id = p_negocio)
      else false
    end
$$;

create or replace function privado.importacion_destino(p_negocio uuid, p_tipo text, p_clave text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_id uuid := privado.importacion_buscar(p_negocio, p_tipo, p_clave);
begin
  if v_id is null then
    raise exception 'El catálogo no tiene % "%": corre primero importar_iniciar.', p_tipo, p_clave
      using errcode = 'P0001';
  end if;
  return v_id;
end
$$;

create or replace function privado.importacion_mapear(p_negocio uuid, p_tipo text, p_clave text, p_destino uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.importacion_mapeos (negocio_id, tipo, valor_origen_normalizado, destino_id)
  values (p_negocio, p_tipo, p_clave, p_destino)
  on conflict (negocio_id, tipo, valor_origen_normalizado) do update set destino_id = excluded.destino_id
$$;

-- ---------------------------------------------------------------------
-- 1. Negocio, registro de la importación y catálogo.
--    Lo que ya existe (porque el dueño lo creó o lo editó) no se toca, salvo
--    el corte de liquidación del barbero: lo liquidado en el Excel ya se le
--    pagó, así que el corte solo avanza, nunca retrocede.
-- ---------------------------------------------------------------------

create or replace function public.importar_iniciar(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_negocio uuid := nullif(p ->> 'negocioId', '')::uuid;
  v_importacion uuid;
  v_cuantos integer;
  r jsonb;
  v_id uuid;
  v_barberos integer := 0;
  v_servicios integer := 0;
  v_productos integer := 0;
  v_metodos integer := 0;
begin
  if v_negocio is null then
    select count(*) into v_cuantos from public.negocios;
    if v_cuantos > 1 then
      raise exception 'Hay % negocios: indica en cuál importar.', v_cuantos using errcode = 'P0001';
    end if;
    select id into v_negocio from public.negocios;
    if v_negocio is null then
      insert into public.negocios (nombre) values (p -> 'negocio' ->> 'nombre') returning id into v_negocio;
    end if;
  elsif not exists (select 1 from public.negocios where id = v_negocio) then
    raise exception 'El negocio indicado no existe.' using errcode = 'P0001';
  end if;

  insert into public.importaciones (negocio_id, archivo_nombre, archivo_sha256, estado, resumen)
  values (v_negocio, p -> 'archivo' ->> 'nombre', p -> 'archivo' ->> 'sha256', 'analizada',
          coalesce(p -> 'resumen', '{}'::jsonb))
  returning id into v_importacion;

  for r in select x.r from jsonb_array_elements(coalesce(p -> 'barberos', '[]'::jsonb)) as x(r) loop
    v_id := privado.importacion_buscar(v_negocio, 'barbero', r ->> 'clave');
    if v_id is null then
      select id into v_id from public.barberos where negocio_id = v_negocio and slug = r ->> 'clave';
      if v_id is null then
        insert into public.barberos (negocio_id, nombre, slug, comision_servicios_pct, arriendo_por_periodo,
                                     liquidar_desde, acepta_reservas, activo, orden)
        values (v_negocio, r ->> 'nombre', r ->> 'clave', (r ->> 'comisionPct')::numeric, (r ->> 'arriendo')::bigint,
                (r ->> 'liquidarDesde')::date, (r ->> 'aceptaReservas')::boolean, (r ->> 'activo')::boolean,
                (r ->> 'orden')::smallint)
        returning id into v_id;
        v_barberos := v_barberos + 1;
      end if;
      perform privado.importacion_mapear(v_negocio, 'barbero', r ->> 'clave', v_id);
    end if;
    update public.barberos
       set liquidar_desde = (r ->> 'liquidarDesde')::date
     where id = v_id
       and (r ->> 'liquidarDesde') is not null
       and (liquidar_desde is null or liquidar_desde < (r ->> 'liquidarDesde')::date);
  end loop;

  for r in select x.r from jsonb_array_elements(coalesce(p -> 'servicios', '[]'::jsonb)) as x(r) loop
    if privado.importacion_buscar(v_negocio, 'servicio', r ->> 'clave') is null then
      select id into v_id from public.servicios
       where negocio_id = v_negocio and nombre_normalizado = privado.normalizar_texto(r ->> 'nombre');
      if v_id is null then
        insert into public.servicios (negocio_id, nombre, duracion_min, precio, comision_pct, visible_en_reservas, activo, orden)
        values (v_negocio, r ->> 'nombre', (r ->> 'duracionMin')::integer, (r ->> 'precio')::bigint,
                (r ->> 'comisionPct')::numeric, (r ->> 'visibleEnReservas')::boolean, (r ->> 'activo')::boolean,
                (r ->> 'orden')::smallint)
        returning id into v_id;
        v_servicios := v_servicios + 1;
      end if;
      perform privado.importacion_mapear(v_negocio, 'servicio', r ->> 'clave', v_id);
    end if;
  end loop;

  for r in select x.r from jsonb_array_elements(coalesce(p -> 'productos', '[]'::jsonb)) as x(r) loop
    if privado.importacion_buscar(v_negocio, 'producto', r ->> 'clave') is null then
      select id into v_id from public.productos
       where negocio_id = v_negocio and nombre_normalizado = privado.normalizar_texto(r ->> 'nombre');
      if v_id is null then
        insert into public.productos (negocio_id, nombre, precio, comision_tipo, comision_monto, controla_inventario, activo, orden)
        values (v_negocio, r ->> 'nombre', (r ->> 'precio')::bigint, r ->> 'comisionTipo', (r ->> 'comisionMonto')::bigint,
                (r ->> 'controlaInventario')::boolean, (r ->> 'activo')::boolean, (r ->> 'orden')::smallint)
        returning id into v_id;
        v_productos := v_productos + 1;
        if (r ->> 'costo') is not null then
          insert into public.productos_costos (producto_id, negocio_id, costo)
          values (v_id, v_negocio, (r ->> 'costo')::bigint)
          on conflict (producto_id) do nothing;
        end if;
      end if;
      perform privado.importacion_mapear(v_negocio, 'producto', r ->> 'clave', v_id);
    end if;
  end loop;

  for r in select x.r from jsonb_array_elements(coalesce(p -> 'metodos', '[]'::jsonb)) as x(r) loop
    if privado.importacion_buscar(v_negocio, 'metodo_pago', r ->> 'clave') is null then
      v_id := null;
      -- Solo hay un método de efectivo por negocio: si ya existe, se usa ese.
      if (r ->> 'esEfectivo')::boolean then
        select id into v_id from public.metodos_pago where negocio_id = v_negocio and es_efectivo;
      end if;
      if v_id is null then
        select id into v_id from public.metodos_pago
         where negocio_id = v_negocio and nombre_normalizado = privado.normalizar_texto(r ->> 'nombre');
      end if;
      if v_id is null then
        insert into public.metodos_pago (negocio_id, nombre, es_efectivo, activo, orden)
        values (v_negocio, r ->> 'nombre', (r ->> 'esEfectivo')::boolean, (r ->> 'activo')::boolean, (r ->> 'orden')::smallint)
        returning id into v_id;
        v_metodos := v_metodos + 1;
      end if;
      perform privado.importacion_mapear(v_negocio, 'metodo_pago', r ->> 'clave', v_id);
    end if;
  end loop;

  return jsonb_build_object(
    'negocioId', v_negocio,
    'importacionId', v_importacion,
    'creados', jsonb_build_object('barberos', v_barberos, 'servicios', v_servicios,
                                  'productos', v_productos, 'metodos', v_metodos)
  );
end
$$;

-- ---------------------------------------------------------------------
-- 2. Clientes (autorización de datos pendiente) y posibles duplicados.
-- ---------------------------------------------------------------------

create or replace function public.importar_clientes(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_negocio uuid := privado.importacion_negocio((p ->> 'importacionId')::uuid);
  v_creados integer;
  v_sugerencias integer;
begin
  insert into public.clientes (negocio_id, nombre, telefono, cumple_dia, cumple_mes, origen, origen_clave)
  select v_negocio, x.c ->> 'nombre', x.c ->> 'telefono', (x.c ->> 'cumpleDia')::smallint,
         (x.c ->> 'cumpleMes')::smallint, 'importacion', x.c ->> 'clave'
  from jsonb_array_elements(coalesce(p -> 'clientes', '[]'::jsonb)) as x(c)
  on conflict (negocio_id, origen_clave) do nothing;
  get diagnostics v_creados = row_count;

  insert into public.clientes_sugerencias_fusion (negocio_id, cliente_a_id, cliente_b_id, motivo, puntaje)
  select v_negocio, least(a.id, b.id), greatest(a.id, b.id), x.s ->> 'motivo', (x.s ->> 'puntaje')::smallint
  from jsonb_array_elements(coalesce(p -> 'sugerencias', '[]'::jsonb)) as x(s)
  join public.clientes a on a.negocio_id = v_negocio and a.origen_clave = x.s ->> 'a'
  join public.clientes b on b.negocio_id = v_negocio and b.origen_clave = x.s ->> 'b'
  where a.id <> b.id
  on conflict (cliente_a_id, cliente_b_id) do nothing;
  get diagnostics v_sugerencias = row_count;

  return jsonb_build_object('creados', v_creados, 'sugerencias', v_sugerencias);
end
$$;

-- ---------------------------------------------------------------------
-- 3. Ventas: cada una nace abierta, recibe sus líneas y su pago, y se
--    cobra; así pasa por las mismas verificaciones que una venta del
--    sistema. También los vales pendientes anotados en el Excel. Las
--    liquidaciones pasadas no se importan: lo anterior al corte de cada
--    barbero ya se le pagó.
-- ---------------------------------------------------------------------

create or replace function public.importar_ventas(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_importacion uuid := (p ->> 'importacionId')::uuid;
  v_negocio uuid := privado.importacion_negocio(v_importacion);
  v jsonb;
  l jsonb;
  c jsonb;
  v_orden bigint;
  v_visita uuid;
  v_barbero uuid;
  v_cliente uuid;
  v_numero bigint;
  v_instante timestamptz;
  v_linea uuid;
  v_subtotal bigint;
  v_total bigint;
  v_cantidad integer;
  v_creadas integer := 0;
  v_existian integer := 0;
  v_cargos integer := 0;
  v_n integer;
begin
  for v in select x.v from jsonb_array_elements(coalesce(p -> 'visitas', '[]'::jsonb)) as x(v) loop
    select id into v_visita from public.visitas where negocio_id = v_negocio and origen_clave = v ->> 'clave';
    if v_visita is not null then
      v_existian := v_existian + 1;
      insert into public.importacion_filas (negocio_id, importacion_id, hoja, fila, origen_clave, entidad, entidad_id, accion)
      values (v_negocio, v_importacion, 'Ventas', (v ->> 'fila')::integer, v ->> 'clave', 'visita', v_visita, 'ya_existia')
      on conflict do nothing;
      continue;
    end if;

    v_barbero := privado.importacion_destino(v_negocio, 'barbero', v ->> 'barbero');
    v_cliente := null;
    if v ->> 'cliente' is not null then
      select id into v_cliente from public.clientes where negocio_id = v_negocio and origen_clave = v ->> 'cliente';
      if v_cliente is null then
        raise exception 'Falta el cliente de la fila % de Ventas: importa primero los clientes.', v ->> 'fila'
          using errcode = 'P0001';
      end if;
    end if;
    -- Se conserva el número del Excel si nadie lo tiene; si no, el sistema asigna uno.
    v_numero := (v ->> 'numero')::bigint;
    if v_numero is not null and exists (select 1 from public.visitas where negocio_id = v_negocio and numero = v_numero) then
      v_numero := null;
    end if;
    v_instante := ((v ->> 'fecha') || ' 12:00:00-05')::timestamptz;

    insert into public.visitas (negocio_id, numero, fecha, barbero_id, cliente_id, abierta_en, observaciones,
                                origen, origen_clave, agrupacion_propuesta)
    values (v_negocio, v_numero, (v ->> 'fecha')::date, v_barbero, v_cliente, v_instante, v ->> 'observaciones',
            'importacion', v ->> 'clave', coalesce((v ->> 'agrupacionPropuesta')::boolean, false))
    returning id into v_visita;

    v_total := 0;
    for l, v_orden in
      select x.l, x.n from jsonb_array_elements(coalesce(v -> 'lineas', '[]'::jsonb)) with ordinality as x(l, n)
    loop
      v_cantidad := (l ->> 'cantidad')::integer;
      insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, producto_id, descripcion, barbero_id,
                                       cantidad, precio_unitario, comision_tipo, comision_pct, comision_monto)
      values (v_negocio, v_visita, l ->> 'tipo',
              case when l ->> 'tipo' = 'servicio' then privado.importacion_destino(v_negocio, 'servicio', l ->> 'item') end,
              case when l ->> 'tipo' = 'producto' then privado.importacion_destino(v_negocio, 'producto', l ->> 'item') end,
              l ->> 'descripcion', v_barbero, v_cantidad, (l ->> 'precioUnitario')::bigint,
              l ->> 'comisionTipo', (l ->> 'comisionPct')::numeric, (l ->> 'comisionMonto')::bigint)
      returning id, subtotal into v_linea, v_subtotal;
      v_total := v_total + v_subtotal;

      if (l ->> 'costoUnitario') is not null then
        insert into public.lineas_venta_costos (linea_id, negocio_id, costo_unitario)
        values (v_linea, v_negocio, (l ->> 'costoUnitario')::bigint);
      end if;
      if coalesce((l ->> 'descontarInventario')::boolean, false) then
        insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, linea_venta_id, motivo,
                                                   ocurrido_en, origen, origen_clave)
        values (v_negocio, privado.importacion_destino(v_negocio, 'producto', l ->> 'item'), 'venta', -v_cantidad,
                v_linea, 'Venta importada del Excel', v_instante, 'importacion', (v ->> 'clave') || ':' || v_orden);
      end if;
    end loop;

    if v_total > 0 then
      insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto)
      values (v_negocio, v_visita, privado.importacion_destino(v_negocio, 'metodo_pago', v ->> 'metodo'), v_total);
    end if;
    update public.visitas set estado = 'cobrada', total = v_total, cobrada_en = v_instante where id = v_visita;

    insert into public.importacion_filas (negocio_id, importacion_id, hoja, fila, origen_clave, entidad, entidad_id, accion)
    values (v_negocio, v_importacion, 'Ventas', (v ->> 'fila')::integer, v ->> 'clave', 'visita', v_visita, 'creada')
    on conflict do nothing;
    v_creadas := v_creadas + 1;
  end loop;

  for c in select x.c from jsonb_array_elements(coalesce(p -> 'cargos', '[]'::jsonb)) as x(c) loop
    insert into public.cargos_barbero (negocio_id, barbero_id, tipo, monto, fecha, concepto, origen, origen_clave)
    values (v_negocio, privado.importacion_destino(v_negocio, 'barbero', c ->> 'barbero'), 'vale',
            (c ->> 'monto')::bigint, (c ->> 'fecha')::date, 'Vale anotado en el Excel', 'importacion', c ->> 'clave')
    on conflict (negocio_id, origen_clave) do nothing;
    get diagnostics v_n = row_count;
    v_cargos := v_cargos + v_n;
  end loop;

  return jsonb_build_object('creadas', v_creadas, 'yaExistian', v_existian, 'cargosCreados', v_cargos);
end
$$;

-- ---------------------------------------------------------------------
-- 4. Inventario: el conteo físico del Excel como punto de partida.
-- ---------------------------------------------------------------------

create or replace function public.importar_inventario(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_negocio uuid := privado.importacion_negocio((p ->> 'importacionId')::uuid);
  v_creados integer;
begin
  insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, motivo, ocurrido_en,
                                             origen, origen_clave)
  select v_negocio, privado.importacion_destino(v_negocio, 'producto', x.a ->> 'producto'), 'ajuste',
         (x.a ->> 'cantidad')::integer, 'Conteo físico anotado en el Excel',
         ((x.a ->> 'fecha') || ' 00:00:00-05')::timestamptz, 'importacion', x.a ->> 'clave'
  from jsonb_array_elements(coalesce(p -> 'ajustes', '[]'::jsonb)) as x(a)
  on conflict (negocio_id, origen_clave) do nothing;
  get diagnostics v_creados = row_count;
  return jsonb_build_object('creados', v_creados);
end
$$;

-- ---------------------------------------------------------------------
-- 5. Cierre: incidencias (sin datos personales) y resumen.
-- ---------------------------------------------------------------------

create or replace function public.importar_terminar(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_importacion uuid := (p ->> 'importacionId')::uuid;
  v_negocio uuid := privado.importacion_negocio(v_importacion);
  v_incidencias integer;
begin
  if coalesce(p ->> 'estado', '') not in ('aplicada', 'fallida') then
    raise exception 'Estado final inválido.' using errcode = '22023';
  end if;
  insert into public.importacion_incidencias (negocio_id, importacion_id, hoja, fila, codigo, gravedad, detalle)
  select v_negocio, v_importacion, left(x.i ->> 'hoja', 60), (x.i ->> 'fila')::integer, x.i ->> 'codigo',
         x.i ->> 'gravedad', left(x.i ->> 'detalle', 300)
  from jsonb_array_elements(coalesce(p -> 'incidencias', '[]'::jsonb)) as x(i);
  get diagnostics v_incidencias = row_count;

  update public.importaciones
     set estado = p ->> 'estado',
         resumen = coalesce(p -> 'resumen', resumen),
         terminada_en = now()
   where id = v_importacion;
  return jsonb_build_object('incidencias', v_incidencias);
end
$$;

-- ---------------------------------------------------------------------
-- 6. Conciliación: totales de lo importado, para compararlos con el Excel.
--    Solo agregados; las llaves son direcciones de barberos y nombres de
--    métodos y productos.
-- ---------------------------------------------------------------------

create or replace function public.importar_conciliacion(p jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with neg as (
    select privado.importacion_negocio((p ->> 'importacionId')::uuid) as id
  ),
  vis as (
    select v.* from public.visitas v, neg
    where v.negocio_id = neg.id and v.origen = 'importacion' and v.estado = 'cobrada'
  ),
  lin as (
    select l.* from public.lineas_venta l join vis v on v.id = l.visita_id
  )
  select jsonb_build_object(
    'visitas', (select count(*) from vis),
    'total', (select coalesce(sum(total), 0) from vis),
    'servicios', (select coalesce(sum(subtotal), 0) from lin where tipo = 'servicio'),
    'productos', (select coalesce(sum(subtotal), 0) from lin where tipo = 'producto'),
    'comisionServicios', (select coalesce(sum(comision_monto), 0) from lin where tipo = 'servicio'),
    'comisionProductos', (select coalesce(sum(comision_monto), 0) from lin where tipo = 'producto'),
    'porMes', (
      select coalesce(jsonb_object_agg(s.mes, s.total), '{}'::jsonb)
      from (select to_char(fecha, 'YYYY-MM') as mes, sum(total) as total from vis group by 1) s
    ),
    'porBarbero', (
      select coalesce(jsonb_object_agg(b.slug, jsonb_build_object('total', s.total, 'comision', s.comision)), '{}'::jsonb)
      from (select barbero_id, sum(subtotal) as total, sum(comision_monto) as comision from lin group by 1) s
      join public.barberos b on b.id = s.barbero_id
    ),
    'porMetodo', (
      select coalesce(jsonb_object_agg(m.nombre_normalizado, s.total), '{}'::jsonb)
      from (select pg.metodo_pago_id, sum(pg.monto) as total
            from public.pagos pg join vis v on v.id = pg.visita_id group by 1) s
      join public.metodos_pago m on m.id = s.metodo_pago_id
    ),
    'clientes', (
      select count(*) from public.clientes c, neg where c.negocio_id = neg.id and c.origen_clave is not null
    ),
    'vales', (
      select jsonb_build_object('cantidad', count(*), 'total', coalesce(sum(monto), 0))
      from public.cargos_barbero c, neg
      where c.negocio_id = neg.id and c.origen = 'importacion' and c.anulado_en is null
    ),
    -- Lo que falta liquidar: ventas desde el corte de cada barbero.
    'pendientes', (
      select coalesce(jsonb_object_agg(b.slug, jsonb_build_object('ventas', s.ventas, 'comision', s.comision)), '{}'::jsonb)
      from (
        select v.barbero_id, count(distinct v.id) as ventas, coalesce(sum(l.comision_monto), 0) as comision
        from vis v
        join public.barberos b on b.id = v.barbero_id
        left join public.lineas_venta l on l.visita_id = v.id
        where b.liquidar_desde is null or v.fecha >= b.liquidar_desde
        group by 1
      ) s
      join public.barberos b on b.id = s.barbero_id
    ),
    'stock', (
      select coalesce(jsonb_object_agg(pr.nombre_normalizado, s.stock), '{}'::jsonb)
      from (select producto_id, sum(cantidad) as stock from public.movimientos_inventario m, neg
            where m.negocio_id = neg.id and m.origen = 'importacion' and m.anulado_en is null group by 1) s
      join public.productos pr on pr.id = s.producto_id
    )
  )
$$;

-- ---------------------------------------------------------------------
-- Permisos: solo el servidor.
-- ---------------------------------------------------------------------

revoke all on function
  public.importar_iniciar(jsonb),
  public.importar_clientes(jsonb),
  public.importar_ventas(jsonb),
  public.importar_inventario(jsonb),
  public.importar_terminar(jsonb),
  public.importar_conciliacion(jsonb),
  privado.importacion_negocio(uuid),
  privado.importacion_buscar(uuid, text, text),
  privado.importacion_destino(uuid, text, text),
  privado.importacion_mapear(uuid, text, text, uuid)
from public, anon, authenticated;

grant execute on function
  public.importar_iniciar(jsonb),
  public.importar_clientes(jsonb),
  public.importar_ventas(jsonb),
  public.importar_inventario(jsonb),
  public.importar_terminar(jsonb),
  public.importar_conciliacion(jsonb),
  privado.importacion_negocio(uuid),
  privado.importacion_buscar(uuid, text, text),
  privado.importacion_destino(uuid, text, text),
  privado.importacion_mapear(uuid, text, text, uuid)
to service_role;

-- La API de Supabase vuelve a leer el esquema para ver las funciones nuevas.
notify pgrst, 'reload schema';
