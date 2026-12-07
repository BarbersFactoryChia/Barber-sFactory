-- =====================================================================
-- Barber's Factory · 04 · Caja diaria y ventas (visitas, líneas, pagos
-- y propinas).
--
-- Reglas que la base de datos hace cumplir, sin importar quién escriba:
--   * Una venta cobrada no se borra ni se edita: solo se anula con motivo.
--   * Al cobrar, el total es la suma de las líneas y los pagos cubren
--     exactamente el total más las propinas.
--   * Solo hay una caja abierta por negocio; una caja cerrada no cambia.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Caja
-- ---------------------------------------------------------------------

create table public.caja_sesiones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  fecha date not null, -- día del negocio (hora de Bogotá)
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  base_inicial bigint not null default 0 check (base_inicial >= 0),
  abierta_en timestamptz not null default now(),
  abierta_por uuid references public.usuarios (id) on delete set null,
  -- Al cerrar: lo que debería haber, lo que se contó y la diferencia.
  efectivo_esperado bigint,
  efectivo_contado bigint check (efectivo_contado >= 0),
  diferencia bigint generated always as (efectivo_contado - efectivo_esperado) stored,
  conteo_detalle jsonb, -- billetes y monedas contados
  cerrada_en timestamptz,
  cerrada_por uuid references public.usuarios (id) on delete set null,
  observaciones text check (length(observaciones) <= 500),
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, origen_clave),
  constraint caja_cierre_completo check (
    estado = 'abierta'
    or (cerrada_en is not null and efectivo_esperado is not null and efectivo_contado is not null)
  )
);
alter table public.caja_sesiones enable row level security;
create unique index caja_una_abierta on public.caja_sesiones (negocio_id) where estado = 'abierta';
create index caja_fecha on public.caja_sesiones (negocio_id, fecha desc);

create or replace function privado.caja_sesiones_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Una caja no se borra.' using errcode = 'P0001';
  end if;
  if new.negocio_id <> old.negocio_id then
    raise exception 'Una caja no cambia de negocio.' using errcode = 'P0001';
  end if;
  if old.estado = 'cerrada'
     and not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new), array['observaciones', 'actualizado_en']) then
    raise exception 'La caja del % ya está cerrada y no se puede modificar.', old.fecha using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger proteger before update or delete on public.caja_sesiones
  for each row execute function privado.caja_sesiones_proteger();
create trigger tocar_actualizado_en before update on public.caja_sesiones
  for each row execute function privado.tocar_actualizado_en();

-- Entradas y salidas de efectivo que no son ventas.
create table public.caja_movimientos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  caja_sesion_id uuid not null,
  tipo text not null check (tipo in ('ingreso', 'gasto', 'vale', 'retiro')),
  monto bigint not null check (monto > 0),
  concepto text not null check (length(btrim(concepto)) between 1 and 200),
  barbero_id uuid, -- obligatorio en los vales
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, caja_sesion_id) references public.caja_sesiones (negocio_id, id),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  constraint caja_vale_con_barbero check (tipo <> 'vale' or barbero_id is not null),
  constraint caja_anulacion_con_motivo check (
    anulado_en is null or length(btrim(coalesce(motivo_anulacion, ''))) >= 5
  )
);
alter table public.caja_movimientos enable row level security;
create index caja_movimientos_sesion on public.caja_movimientos (caja_sesion_id);

create or replace function privado.caja_movimientos_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Los movimientos de caja no se borran: se anulan con un motivo.' using errcode = 'P0001';
  end if;
  select estado into v_estado from public.caja_sesiones where id = new.caja_sesion_id;
  if v_estado <> 'abierta' then
    raise exception 'La caja ya está cerrada: no admite movimientos ni anulaciones.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    if old.anulado_en is not null then
      raise exception 'Este movimiento ya está anulado.' using errcode = 'P0001';
    end if;
    if not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new), array['anulado_en', 'anulado_por', 'motivo_anulacion']) then
      raise exception 'Un movimiento de caja no se modifica: anúlalo y regístralo de nuevo.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
create trigger proteger before insert or update or delete on public.caja_movimientos
  for each row execute function privado.caja_movimientos_proteger();

-- ---------------------------------------------------------------------
-- Ventas
-- ---------------------------------------------------------------------

-- Una visita es una venta: puede tener varios servicios y productos y
-- pagarse con varios métodos.
create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  numero bigint not null, -- consecutivo; lo asigna un disparador
  fecha date not null, -- día del negocio (hora de Bogotá)
  barbero_id uuid not null,
  cliente_id uuid,
  cita_id uuid unique,
  estado text not null default 'abierta' check (estado in ('abierta', 'cobrada', 'anulada')),
  total bigint not null default 0 check (total >= 0),
  abierta_en timestamptz not null default now(),
  cobrada_en timestamptz,
  cobrada_por uuid references public.usuarios (id) on delete set null,
  caja_sesion_id uuid,
  anulada_en timestamptz,
  anulada_por uuid references public.usuarios (id) on delete set null,
  motivo_anulacion text,
  observaciones text check (length(observaciones) <= 500),
  origen text not null default 'sistema' check (origen in ('sistema', 'importacion')),
  origen_clave text,
  -- El importador marca filas del Excel que quizá eran una sola visita.
  agrupacion_propuesta boolean not null default false,
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, numero),
  unique (negocio_id, origen_clave),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  foreign key (negocio_id, cliente_id) references public.clientes (negocio_id, id),
  foreign key (negocio_id, cita_id) references public.citas (negocio_id, id),
  foreign key (negocio_id, caja_sesion_id) references public.caja_sesiones (negocio_id, id),
  constraint visitas_cobro_completo check (estado = 'abierta' or cobrada_en is not null),
  constraint visitas_anulacion_con_motivo check (
    (estado = 'anulada') = (anulada_en is not null)
    and (estado <> 'anulada' or length(btrim(coalesce(motivo_anulacion, ''))) >= 5)
  )
);
alter table public.visitas enable row level security;
create index visitas_fecha on public.visitas (negocio_id, fecha desc);
create index visitas_barbero on public.visitas (barbero_id, fecha desc);
create index visitas_cliente on public.visitas (cliente_id, fecha desc);
create index visitas_caja on public.visitas (caja_sesion_id);

-- Consecutivo sin huecos por negocio. Si llega un número (importación),
-- se respeta y el contador sigue desde el mayor.
create or replace function privado.visitas_asignar_numero()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.numero is null then
    update public.negocios
       set ultimo_numero_visita = ultimo_numero_visita + 1
     where id = new.negocio_id
    returning ultimo_numero_visita into new.numero;
  else
    update public.negocios
       set ultimo_numero_visita = greatest(ultimo_numero_visita, new.numero)
     where id = new.negocio_id;
  end if;
  return new;
end
$$;
create trigger asignar_numero before insert on public.visitas
  for each row execute function privado.visitas_asignar_numero();

-- Líneas de la venta: precio, descuento y comisión quedan congelados.
create table public.lineas_venta (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  visita_id uuid not null,
  tipo text not null check (tipo in ('servicio', 'producto')),
  servicio_id uuid,
  producto_id uuid,
  descripcion text not null check (length(btrim(descripcion)) between 1 and 120),
  barbero_id uuid not null,
  cantidad integer not null default 1 check (cantidad between 1 and 100),
  precio_unitario bigint not null check (precio_unitario >= 0),
  descuento bigint not null default 0 check (descuento >= 0),
  subtotal bigint generated always as (cantidad * precio_unitario - descuento) stored,
  comision_tipo text not null
    check (comision_tipo in ('ninguna', 'porcentaje', 'monto_fijo', 'manual')),
  comision_pct numeric(5,2) check (comision_pct between 0 and 100),
  comision_monto bigint not null default 0 check (comision_monto >= 0),
  liquidacion_id uuid, -- la llave foránea se agrega con la tabla de liquidaciones
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  foreign key (negocio_id, visita_id) references public.visitas (negocio_id, id) on delete cascade,
  foreign key (negocio_id, servicio_id) references public.servicios (negocio_id, id),
  foreign key (negocio_id, producto_id) references public.productos (negocio_id, id),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  constraint lineas_item_coherente check (
    (tipo = 'servicio' and servicio_id is not null and producto_id is null)
    or (tipo = 'producto' and producto_id is not null and servicio_id is null)
  ),
  constraint lineas_descuento_valido check (descuento <= cantidad * precio_unitario),
  -- La comisión por porcentaje se redondea al peso (mitades hacia arriba),
  -- igual que comisionPorPorcentaje() de lib/dinero.ts.
  constraint lineas_comision_coherente check (
    (comision_tipo = 'ninguna' and comision_pct is null and comision_monto = 0)
    or (comision_tipo = 'porcentaje' and comision_pct is not null
        and comision_monto = round((cantidad * precio_unitario - descuento) * comision_pct / 100))
    or (comision_tipo in ('monto_fijo', 'manual') and comision_pct is null)
  )
);
alter table public.lineas_venta enable row level security;
create index lineas_venta_visita on public.lineas_venta (visita_id);
create index lineas_venta_barbero on public.lineas_venta (barbero_id, liquidacion_id);
create index lineas_venta_liquidacion on public.lineas_venta (liquidacion_id);
create trigger tocar_actualizado_en before update on public.lineas_venta
  for each row execute function privado.tocar_actualizado_en();

-- Costo de lo vendido: solo lo ve el dueño.
create table public.lineas_venta_costos (
  linea_id uuid primary key,
  negocio_id uuid not null,
  costo_unitario bigint not null check (costo_unitario >= 0),
  foreign key (negocio_id, linea_id) references public.lineas_venta (negocio_id, id) on delete cascade
);
alter table public.lineas_venta_costos enable row level security;

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  visita_id uuid not null,
  metodo_pago_id uuid not null,
  monto bigint not null check (monto > 0),
  referencia text check (length(referencia) <= 60),
  caja_sesion_id uuid, -- caja en la que entró, si fue en efectivo
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (negocio_id, id),
  foreign key (negocio_id, visita_id) references public.visitas (negocio_id, id) on delete cascade,
  foreign key (negocio_id, metodo_pago_id) references public.metodos_pago (negocio_id, id),
  foreign key (negocio_id, caja_sesion_id) references public.caja_sesiones (negocio_id, id)
);
alter table public.pagos enable row level security;
create index pagos_visita on public.pagos (visita_id);
create index pagos_caja on public.pagos (caja_sesion_id);

create table public.propinas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  visita_id uuid,
  barbero_id uuid not null,
  fecha date not null,
  monto bigint not null check (monto > 0),
  metodo_pago_id uuid not null,
  -- False si el barbero la recibió en mano y no pasa por la liquidación.
  se_liquida boolean not null default true,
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
  foreign key (negocio_id, visita_id) references public.visitas (negocio_id, id) on delete cascade,
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  foreign key (negocio_id, metodo_pago_id) references public.metodos_pago (negocio_id, id),
  constraint propinas_anulacion_con_motivo check (
    anulado_en is null or length(btrim(coalesce(motivo_anulacion, ''))) >= 5
  )
);
alter table public.propinas enable row level security;
create index propinas_visita on public.propinas (visita_id);
create index propinas_barbero on public.propinas (barbero_id, liquidacion_id);

-- ---------------------------------------------------------------------
-- Protección de las ventas
-- ---------------------------------------------------------------------

create or replace function privado.visitas_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lineas integer;
  v_total_lineas bigint;
  v_pagos bigint;
  v_propinas bigint;
begin
  -- Toda venta nace abierta: así el cobro siempre pasa por la verificación de abajo.
  if tg_op = 'INSERT' then
    if new.estado <> 'abierta' then
      raise exception 'Una venta se registra abierta y después se cobra.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.estado <> 'abierta' then
      raise exception 'La venta % ya fue cobrada: no se borra, se anula con un motivo.', old.numero
        using errcode = 'P0001';
    end if;
    return old;
  end if;

  if new.id <> old.id or new.negocio_id <> old.negocio_id or new.numero <> old.numero then
    raise exception 'El número y el negocio de una venta no cambian.' using errcode = 'P0001';
  end if;
  if old.estado = 'anulada' then
    raise exception 'La venta % está anulada y no se puede modificar.', old.numero using errcode = 'P0001';
  end if;
  if old.estado = 'cobrada' then
    if new.estado = 'abierta' then
      raise exception 'Una venta cobrada no vuelve a quedar abierta.' using errcode = 'P0001';
    end if;
    if not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new),
         array['estado', 'anulada_en', 'anulada_por', 'motivo_anulacion', 'agrupacion_propuesta', 'actualizado_en']) then
      raise exception 'La venta % ya fue cobrada: solo se puede anular con un motivo.', old.numero
        using errcode = 'P0001';
    end if;
  end if;

  if old.estado = 'abierta' and new.estado = 'cobrada' then
    select count(*), coalesce(sum(subtotal), 0)
      into v_lineas, v_total_lineas
      from public.lineas_venta where visita_id = new.id;
    if v_lineas = 0 then
      raise exception 'No se puede cobrar una venta sin servicios ni productos.' using errcode = 'P0001';
    end if;
    if new.total <> v_total_lineas then
      raise exception 'El total de la venta (%) no coincide con la suma de sus líneas (%).', new.total, v_total_lineas
        using errcode = 'P0001';
    end if;
    select coalesce(sum(monto), 0) into v_pagos from public.pagos where visita_id = new.id;
    select coalesce(sum(monto), 0) into v_propinas
      from public.propinas where visita_id = new.id and anulado_en is null;
    if v_pagos <> new.total + v_propinas then
      raise exception 'Los pagos (%) deben sumar exactamente el total más las propinas (%).', v_pagos, new.total + v_propinas
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$$;
create trigger proteger before insert or update or delete on public.visitas
  for each row execute function privado.visitas_proteger();
create trigger tocar_actualizado_en before update on public.visitas
  for each row execute function privado.tocar_actualizado_en();

-- Líneas y pagos solo se agregan, cambian o quitan mientras la venta está
-- abierta. Después, lo único que cambia en una línea es su liquidación.
create or replace function privado.detalle_venta_proteger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
  v_permitidas text[] := coalesce(string_to_array(tg_argv[0], ','), '{}'::text[]) || array['actualizado_en'];
begin
  if tg_op = 'DELETE' then
    if old.visita_id is null then
      raise exception 'Este registro no se borra: se anula con un motivo.' using errcode = 'P0001';
    end if;
    select estado into v_estado from public.visitas where id = old.visita_id;
    -- Si la venta ya no existe es un borrado en cascada de una venta abierta.
    if v_estado is not null and v_estado <> 'abierta' then
      raise exception 'La venta ya fue cobrada: su detalle no se borra.' using errcode = 'P0001';
    end if;
    return old;
  end if;

  if new.visita_id is not null then
    select estado into v_estado from public.visitas where id = new.visita_id;
  end if;

  if tg_op = 'INSERT' then
    if new.visita_id is not null and v_estado <> 'abierta' then
      raise exception 'Solo se agrega detalle a una venta abierta.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.visita_id is distinct from old.visita_id or new.negocio_id <> old.negocio_id then
    raise exception 'El detalle no cambia de venta.' using errcode = 'P0001';
  end if;
  if (to_jsonb(old) ->> 'anulado_en') is not null then
    raise exception 'Este registro está anulado y ya no se puede modificar.' using errcode = 'P0001';
  end if;
  if (new.visita_id is null or v_estado <> 'abierta')
     and not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new), v_permitidas) then
    raise exception 'La venta ya fue cobrada: su detalle no se modifica.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger proteger before insert or update or delete on public.lineas_venta
  for each row execute function privado.detalle_venta_proteger('liquidacion_id');
create trigger proteger before insert or update or delete on public.pagos
  for each row execute function privado.detalle_venta_proteger();
create trigger proteger before insert or update or delete on public.propinas
  for each row execute function privado.detalle_venta_proteger('liquidacion_id,anulado_en,anulado_por,motivo_anulacion');
