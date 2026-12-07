-- =====================================================================
-- Barber's Factory · 02 · Catálogo: barberos, servicios, temporadas,
-- productos, métodos de pago, horarios y bloqueos de agenda.
-- =====================================================================

create table public.barberos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  -- Null para barberos sin acceso al sistema (por ejemplo, históricos del Excel).
  usuario_id uuid unique,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  -- Dirección de su página de reservas: /reservar/<slug>
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 40),
  foto_public_id text check (length(foto_public_id) <= 200), -- imagen en Cloudinary
  comision_servicios_pct numeric(5,2) not null default 60
    check (comision_servicios_pct between 0 and 100),
  -- Arriendo de la silla que se descuenta en cada liquidación (0 si no paga).
  arriendo_por_periodo bigint not null default 0 check (arriendo_por_periodo >= 0),
  -- Primer día que se liquida en el sistema: lo anterior ya se le pagó por
  -- fuera (con el Excel). Null: se liquida todo.
  liquidar_desde date,
  acepta_reservas boolean not null default true,
  activo boolean not null default true,
  orden smallint not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, slug),
  foreign key (negocio_id, usuario_id)
    references public.usuarios (negocio_id, id) on delete set null (usuario_id)
);
alter table public.barberos enable row level security;
create trigger tocar_actualizado_en before update on public.barberos
  for each row execute function privado.tocar_actualizado_en();

-- Barbero que corresponde al usuario actual (null si no es barbero activo).
create or replace function privado.mi_barbero()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id
  from public.barberos b
  join public.usuarios u on u.id = b.usuario_id and u.negocio_id = b.negocio_id
  join public.usuario_roles r on r.usuario_id = u.id and r.rol = 'barbero'
  where u.id = auth.uid()
    and u.activo
    and not u.debe_cambiar_contrasena
    and b.activo
$$;

create table public.servicios (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  nombre_normalizado text generated always as (privado.normalizar_texto(nombre)) stored,
  descripcion text check (length(descripcion) <= 300),
  duracion_min integer not null check (duracion_min between 5 and 480 and duracion_min % 5 = 0),
  precio bigint not null check (precio >= 0),
  -- Null: se usa la comisión del barbero.
  comision_pct numeric(5,2) check (comision_pct between 0 and 100),
  visible_en_reservas boolean not null default true,
  -- Solo se ofrece en las temporadas que lo incluyan (por ejemplo, uno de diciembre).
  solo_en_temporada boolean not null default false,
  activo boolean not null default true,
  orden smallint not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, nombre_normalizado)
);
alter table public.servicios enable row level security;
create trigger tocar_actualizado_en before update on public.servicios
  for each row execute function privado.tocar_actualizado_en();

-- Excepciones por barbero: precio, duración o comisión propios cuando
-- difieren de los generales (null = el general), o un servicio que no hace.
-- Sin fila, el barbero hace el servicio con los valores generales.
create table public.barbero_servicios (
  negocio_id uuid not null,
  barbero_id uuid not null,
  servicio_id uuid not null,
  hace boolean not null default true,
  precio bigint check (precio >= 0),
  duracion_min integer check (duracion_min between 5 and 480 and duracion_min % 5 = 0),
  comision_pct numeric(5,2) check (comision_pct between 0 and 100),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  primary key (barbero_id, servicio_id),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id) on delete cascade,
  foreign key (negocio_id, servicio_id) references public.servicios (negocio_id, id) on delete cascade
);
alter table public.barbero_servicios enable row level security;
create trigger tocar_actualizado_en before update on public.barbero_servicios
  for each row execute function privado.tocar_actualizado_en();

-- Temporadas: entre dos fechas, algunos servicios cambian de precio, dejan
-- de ofrecerse o se ofrecen solo entonces. Fuera de toda temporada rige el
-- catálogo de siempre. Dos temporadas del negocio no se cruzan.
create table public.temporadas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  desde date not null,
  hasta date not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  check (hasta >= desde),
  constraint temporadas_sin_cruce exclude using gist (
    negocio_id with =,
    daterange(desde, hasta, '[]') with &&
  )
);
alter table public.temporadas enable row level security;
create trigger tocar_actualizado_en before update on public.temporadas
  for each row execute function privado.tocar_actualizado_en();

-- Lo que cambia cada servicio en la temporada. Sin fila: igual que siempre.
create table public.temporada_servicios (
  negocio_id uuid not null,
  temporada_id uuid not null,
  servicio_id uuid not null,
  precio bigint check (precio >= 0), -- null: el precio de siempre
  disponible boolean not null default true, -- false: no se ofrece en la temporada
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  primary key (temporada_id, servicio_id),
  foreign key (negocio_id, temporada_id) references public.temporadas (negocio_id, id) on delete cascade,
  foreign key (negocio_id, servicio_id) references public.servicios (negocio_id, id) on delete cascade
);
alter table public.temporada_servicios enable row level security;
create trigger tocar_actualizado_en before update on public.temporada_servicios
  for each row execute function privado.tocar_actualizado_en();

-- Precio, duración y si se ofrece un servicio un día dado con un barbero (o
-- sin barbero). El precio de la temporada manda sobre el del barbero, y este
-- sobre el general. No se ofrece si el barbero no lo hace. Corre con los
-- permisos de quien consulta.
create or replace function privado.servicio_en_fecha(p_servicio uuid, p_barbero uuid, p_fecha date)
returns table (precio bigint, duracion_min integer, ofrecido boolean)
language sql
stable
set search_path = ''
as $$
  select
    coalesce(ts.precio, bs.precio, s.precio),
    coalesce(bs.duracion_min, s.duracion_min),
    s.activo and coalesce(ts.disponible, not s.solo_en_temporada) and coalesce(bs.hace, true)
  from public.servicios s
  left join public.temporadas t
    on t.negocio_id = s.negocio_id and p_fecha between t.desde and t.hasta
  left join public.temporada_servicios ts
    on ts.temporada_id = t.id and ts.servicio_id = s.id
  left join public.barbero_servicios bs
    on bs.servicio_id = s.id and bs.barbero_id = p_barbero
  where s.id = p_servicio
$$;

create table public.metodos_pago (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  nombre_normalizado text generated always as (privado.normalizar_texto(nombre)) stored,
  -- El efectivo entra a la caja física; los demás no.
  es_efectivo boolean not null default false,
  activo boolean not null default true,
  orden smallint not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, nombre_normalizado)
);
alter table public.metodos_pago enable row level security;
create unique index metodos_pago_un_efectivo on public.metodos_pago (negocio_id) where es_efectivo;
create trigger tocar_actualizado_en before update on public.metodos_pago
  for each row execute function privado.tocar_actualizado_en();

create table public.productos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  nombre_normalizado text generated always as (privado.normalizar_texto(nombre)) stored,
  precio bigint not null check (precio >= 0),
  -- Comisión del barbero que vende: ninguna, un porcentaje o un monto fijo por unidad.
  comision_tipo text not null default 'ninguna'
    check (comision_tipo in ('ninguna', 'porcentaje', 'monto_fijo')),
  comision_pct numeric(5,2) check (comision_pct between 0 and 100),
  comision_monto bigint check (comision_monto >= 0),
  stock_minimo integer not null default 0 check (stock_minimo >= 0),
  controla_inventario boolean not null default true,
  activo boolean not null default true,
  orden smallint not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, nombre_normalizado),
  constraint productos_comision_coherente check (
    (comision_tipo = 'ninguna' and comision_pct is null and comision_monto is null)
    or (comision_tipo = 'porcentaje' and comision_pct is not null and comision_monto is null)
    or (comision_tipo = 'monto_fijo' and comision_monto is not null and comision_pct is null)
  )
);
alter table public.productos enable row level security;
create trigger tocar_actualizado_en before update on public.productos
  for each row execute function privado.tocar_actualizado_en();

-- Costo de compra: solo lo ve el dueño (por eso va en su propia tabla).
create table public.productos_costos (
  producto_id uuid primary key,
  negocio_id uuid not null,
  costo bigint not null check (costo >= 0),
  actualizado_en timestamptz not null default now(),
  foreign key (negocio_id, producto_id) references public.productos (negocio_id, id) on delete cascade
);
alter table public.productos_costos enable row level security;
create trigger tocar_actualizado_en before update on public.productos_costos
  for each row execute function privado.tocar_actualizado_en();

-- Horario semanal de cada barbero. Admite turnos partidos (varias franjas
-- el mismo día) pero no franjas que se crucen.
create table public.horarios_barbero (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  barbero_id uuid not null,
  dia_semana smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  hora_inicio time not null,
  hora_fin time not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (hora_fin > hora_inicio),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id) on delete cascade,
  constraint horarios_sin_cruce exclude using gist (
    barbero_id with =,
    dia_semana with =,
    int4range(privado.minutos_del_dia(hora_inicio), privado.minutos_del_dia(hora_fin)) with &&
  )
);
alter table public.horarios_barbero enable row level security;
create trigger tocar_actualizado_en before update on public.horarios_barbero
  for each row execute function privado.tocar_actualizado_en();

-- Ausencias, festivos y cierres. Sin barbero = cierra todo el negocio.
create table public.bloqueos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  barbero_id uuid,
  inicio timestamptz not null,
  fin timestamptz not null,
  motivo text check (length(motivo) <= 200),
  creado_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (fin > inicio),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id) on delete cascade
);
alter table public.bloqueos enable row level security;
create index bloqueos_rango on public.bloqueos using gist (negocio_id, tstzrange(inicio, fin, '[)'));
create trigger tocar_actualizado_en before update on public.bloqueos
  for each row execute function privado.tocar_actualizado_en();
