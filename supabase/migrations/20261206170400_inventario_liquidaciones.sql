-- =====================================================================
-- Barber's Factory · 05 · Inventario, cargos a barberos (vales y arriendo)
-- y liquidaciones.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Inventario: el stock es la suma de los movimientos.
-- ---------------------------------------------------------------------

create table public.movimientos_inventario (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  producto_id uuid not null,
  tipo text not null check (tipo in ('entrada', 'venta', 'devolucion', 'consumo_interno', 'ajuste')),
  -- Positivo entra, negativo sale.
  cantidad integer not null check (cantidad <> 0),
  costo_unitario bigint check (costo_unitario >= 0),
  linea_venta_id uuid unique,
  motivo text check (length(motivo) <= 200),
  ocurrido_en timestamptz not null default now(),
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, producto_id) references public.productos (negocio_id, id),
  foreign key (negocio_id, linea_venta_id) references public.lineas_venta (negocio_id, id),
  constraint inventario_signo check (
    (tipo in ('entrada', 'devolucion') and cantidad > 0)
    or (tipo in ('venta', 'consumo_interno') and cantidad < 0)
    or tipo = 'ajuste'
  ),
  constraint inventario_anulacion_con_motivo check (
    anulado_en is null or length(btrim(coalesce(motivo_anulacion, ''))) >= 5
  )
);
alter table public.movimientos_inventario enable row level security;
create index movimientos_inventario_producto on public.movimientos_inventario (producto_id, ocurrido_en);
create trigger proteger before update or delete on public.movimientos_inventario
  for each row execute function privado.proteger_registro('anulado_en,anulado_por,motivo_anulacion');

-- Respeta las políticas de quien consulta (security_invoker). En el panel
-- solo la ve el dueño: un barbero no lee los movimientos y vería un stock
-- de 0 que no es real.
create view public.stock_productos
with (security_invoker = true)
as
select
  p.negocio_id,
  p.id as producto_id,
  p.nombre,
  p.stock_minimo,
  coalesce(sum(m.cantidad) filter (where m.anulado_en is null), 0)::integer as stock
from public.productos p
left join public.movimientos_inventario m on m.producto_id = p.id
where p.controla_inventario
  and (current_user not in ('authenticated', 'anon') or (select privado.soy_dueno()))
group by p.id;

-- ---------------------------------------------------------------------
-- Cargos a barberos
-- ---------------------------------------------------------------------

-- Lo que se le descuenta al barbero en su liquidación.
create table public.cargos_barbero (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  barbero_id uuid not null,
  tipo text not null check (tipo in ('vale', 'arriendo', 'otro')),
  monto bigint not null check (monto > 0),
  fecha date not null,
  concepto text check (length(concepto) <= 200),
  caja_movimiento_id uuid unique, -- vale entregado en efectivo de la caja
  liquidacion_id uuid,
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  foreign key (negocio_id, caja_movimiento_id) references public.caja_movimientos (negocio_id, id),
  constraint cargos_anulacion_con_motivo check (
    anulado_en is null or length(btrim(coalesce(motivo_anulacion, ''))) >= 5
  )
);
alter table public.cargos_barbero enable row level security;
create index cargos_barbero_barbero on public.cargos_barbero (barbero_id, liquidacion_id);
create trigger proteger before update or delete on public.cargos_barbero
  for each row execute function privado.proteger_registro('liquidacion_id,anulado_en,anulado_por,motivo_anulacion');

-- ---------------------------------------------------------------------
-- Liquidaciones
-- ---------------------------------------------------------------------

create table public.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  barbero_id uuid not null,
  desde date not null,
  hasta date not null,
  periodo daterange generated always as (daterange(desde, hasta, '[]')) stored,
  estado text not null default 'borrador'
    check (estado in ('borrador', 'aprobada', 'pagada', 'anulada')),
  total_servicios bigint not null default 0 check (total_servicios >= 0),
  total_productos bigint not null default 0 check (total_productos >= 0),
  total_propinas bigint not null default 0 check (total_propinas >= 0),
  -- Vales, arriendo y otros descuentos (en positivo).
  total_descuentos bigint not null default 0 check (total_descuentos >= 0),
  neto bigint generated always as
    (total_servicios + total_productos + total_propinas - total_descuentos) stored,
  aprobada_en timestamptz,
  aprobada_por uuid references public.usuarios (id) on delete set null,
  pagada_en timestamptz,
  anulada_en timestamptz,
  anulada_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  observaciones text check (length(observaciones) <= 500),
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  check (hasta >= desde),
  constraint liquidaciones_aprobacion check (estado in ('borrador', 'anulada') or aprobada_en is not null),
  constraint liquidaciones_pago check (estado <> 'pagada' or pagada_en is not null),
  constraint liquidaciones_anulacion_con_motivo check (
    (estado = 'anulada') = (anulada_en is not null)
    and (estado <> 'anulada' or length(btrim(coalesce(motivo_anulacion, ''))) >= 5)
  ),
  -- Dos liquidaciones vigentes del mismo barbero no pueden cubrir los mismos días.
  constraint liquidaciones_sin_cruce exclude using gist (
    barbero_id with =,
    periodo with &&
  ) where (estado <> 'anulada')
);
alter table public.liquidaciones enable row level security;
create trigger tocar_actualizado_en before update on public.liquidaciones
  for each row execute function privado.tocar_actualizado_en();

alter table public.lineas_venta
  add constraint lineas_venta_liquidacion_fk foreign key (negocio_id, liquidacion_id)
  references public.liquidaciones (negocio_id, id) on delete set null (liquidacion_id);
alter table public.propinas
  add constraint propinas_liquidacion_fk foreign key (negocio_id, liquidacion_id)
  references public.liquidaciones (negocio_id, id) on delete set null (liquidacion_id);
alter table public.cargos_barbero
  add constraint cargos_barbero_liquidacion_fk foreign key (negocio_id, liquidacion_id)
  references public.liquidaciones (negocio_id, id) on delete set null (liquidacion_id);

create or replace function privado.liquidaciones_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_corte date;
begin
  -- Toda liquidación nace en borrador: se aprueba después de revisarla.
  if tg_op = 'INSERT' and new.estado <> 'borrador' then
    raise exception 'Una liquidación se crea en borrador y después se aprueba.' using errcode = 'P0001';
  end if;
  -- Lo anterior al corte del barbero ya se le pagó por fuera del sistema.
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.estado = 'borrador') then
    select liquidar_desde into v_corte from public.barberos where id = new.barbero_id;
    if new.desde < v_corte then
      raise exception 'La liquidación no puede empezar antes del %: lo anterior ya se le pagó al barbero.',
        to_char(v_corte, 'DD/MM/YYYY') using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'INSERT' then
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then
      raise exception 'Solo se borra una liquidación en borrador; las demás se anulan con un motivo.'
        using errcode = 'P0001';
    end if;
    return old;
  end if;
  if new.negocio_id <> old.negocio_id or new.barbero_id <> old.barbero_id then
    raise exception 'Una liquidación no cambia de barbero.' using errcode = 'P0001';
  end if;
  if old.estado = 'anulada' then
    raise exception 'La liquidación está anulada y no se puede modificar.' using errcode = 'P0001';
  end if;
  if old.estado = 'borrador' then
    if new.estado = 'pagada' then
      raise exception 'Primero aprueba la liquidación y después regístrala como pagada.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  -- Aprobada o pagada: los valores quedan congelados.
  if not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new),
       array['estado', 'pagada_en', 'anulada_en', 'anulada_por', 'motivo_anulacion', 'actualizado_en']) then
    raise exception 'Una liquidación aprobada no se modifica: anúlala con un motivo y haz una nueva.'
      using errcode = 'P0001';
  end if;
  if not ((old.estado = 'aprobada' and new.estado in ('aprobada', 'pagada', 'anulada'))
          or (old.estado = 'pagada' and new.estado in ('pagada', 'anulada'))) then
    raise exception 'La liquidación no puede pasar de % a %.', old.estado, new.estado using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger proteger before insert or update or delete on public.liquidaciones
  for each row execute function privado.liquidaciones_proteger();

-- Al anular una liquidación, lo que tenía queda libre para liquidarse de nuevo.
create or replace function privado.liquidaciones_liberar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lineas_venta set liquidacion_id = null where liquidacion_id = new.id;
  update public.propinas set liquidacion_id = null where liquidacion_id = new.id and anulado_en is null;
  update public.cargos_barbero set liquidacion_id = null where liquidacion_id = new.id and anulado_en is null;
  return null;
end
$$;
create trigger liberar after update of estado on public.liquidaciones
  for each row when (new.estado = 'anulada' and old.estado <> 'anulada')
  execute function privado.liquidaciones_liberar();

-- Una línea, propina o cargo pertenece como máximo a una liquidación, del
-- mismo barbero y en borrador. Si la liquidación ya se aprobó, no se mueve.
create or replace function privado.controlar_liquidacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado_viejo text;
  v_estado text;
  v_barbero uuid;
  v_estado_visita text;
  v_fecha date;
  v_corte date;
begin
  if tg_op = 'UPDATE' and new.liquidacion_id is not distinct from old.liquidacion_id then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.liquidacion_id is not null then
    select estado into v_estado_viejo from public.liquidaciones where id = old.liquidacion_id;
    if v_estado_viejo in ('aprobada', 'pagada') then
      raise exception 'Este registro ya está en una liquidación aprobada y no puede pasar a otra.'
        using errcode = 'P0001';
    end if;
  end if;
  if new.liquidacion_id is not null then
    select estado, barbero_id into v_estado, v_barbero
      from public.liquidaciones where id = new.liquidacion_id;
    if v_estado <> 'borrador' then
      raise exception 'Solo se agregan registros a una liquidación en borrador.' using errcode = 'P0001';
    end if;
    if v_barbero <> new.barbero_id then
      raise exception 'La liquidación es de otro barbero.' using errcode = 'P0001';
    end if;
    if tg_table_name = 'lineas_venta' then
      select estado, fecha into v_estado_visita, v_fecha from public.visitas where id = new.visita_id;
      if v_estado_visita <> 'cobrada' then
        raise exception 'Solo se liquidan ventas cobradas.' using errcode = 'P0001';
      end if;
    else
      v_fecha := new.fecha;
    end if;
    select liquidar_desde into v_corte from public.barberos where id = new.barbero_id;
    if v_fecha < v_corte then
      raise exception 'Ese registro es del %, antes del corte de liquidación del barbero: ya se le pagó.',
        to_char(v_fecha, 'DD/MM/YYYY') using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
create trigger controlar_liquidacion before insert or update of liquidacion_id on public.lineas_venta
  for each row execute function privado.controlar_liquidacion();
create trigger controlar_liquidacion before insert or update of liquidacion_id on public.propinas
  for each row execute function privado.controlar_liquidacion();
create trigger controlar_liquidacion before insert or update of liquidacion_id on public.cargos_barbero
  for each row execute function privado.controlar_liquidacion();

-- Renglones de la liquidación tal como se le muestran al barbero.
create table public.liquidacion_conceptos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  liquidacion_id uuid not null,
  tipo text not null check (tipo in (
    'comision_servicios', 'comision_productos', 'propinas',
    'vale', 'arriendo', 'ajuste'
  )),
  descripcion text not null check (length(btrim(descripcion)) between 1 and 200),
  -- Positivo: a favor del barbero. Negativo: descuento.
  monto bigint not null,
  orden smallint not null default 0,
  creado_en timestamptz not null default now(),
  foreign key (negocio_id, liquidacion_id) references public.liquidaciones (negocio_id, id) on delete cascade
);
alter table public.liquidacion_conceptos enable row level security;
create index liquidacion_conceptos_liquidacion on public.liquidacion_conceptos (liquidacion_id);

create table public.liquidacion_pagos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  liquidacion_id uuid not null,
  metodo_pago_id uuid not null,
  monto bigint not null check (monto > 0),
  referencia text check (length(referencia) <= 60),
  pagado_en timestamptz not null default now(),
  caja_movimiento_id uuid unique, -- si se pagó con efectivo de la caja
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, liquidacion_id) references public.liquidaciones (negocio_id, id),
  foreign key (negocio_id, metodo_pago_id) references public.metodos_pago (negocio_id, id),
  foreign key (negocio_id, caja_movimiento_id) references public.caja_movimientos (negocio_id, id)
);
alter table public.liquidacion_pagos enable row level security;
create index liquidacion_pagos_liquidacion on public.liquidacion_pagos (liquidacion_id);

-- Conceptos: solo mientras la liquidación está en borrador.
-- Pagos: solo a liquidaciones aprobadas; nunca se editan ni se borran.
create or replace function privado.liquidacion_detalle_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  select estado into v_estado from public.liquidaciones
   where id = case when tg_op = 'DELETE' then old.liquidacion_id else new.liquidacion_id end;

  if tg_table_name = 'liquidacion_pagos' then
    if tg_op <> 'INSERT' then
      raise exception 'Un pago de liquidación no se modifica ni se borra.' using errcode = 'P0001';
    end if;
    if v_estado <> 'aprobada' then
      raise exception 'Solo se registran pagos de liquidaciones aprobadas.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- Si la liquidación ya no existe es un borrado en cascada de un borrador.
  if v_estado is not null and v_estado <> 'borrador' then
    raise exception 'La liquidación ya fue aprobada: sus conceptos no cambian.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.liquidacion_id <> old.liquidacion_id then
    raise exception 'Un concepto no cambia de liquidación.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger proteger before insert or update or delete on public.liquidacion_conceptos
  for each row execute function privado.liquidacion_detalle_proteger();
create trigger proteger before insert or update or delete on public.liquidacion_pagos
  for each row execute function privado.liquidacion_detalle_proteger();
