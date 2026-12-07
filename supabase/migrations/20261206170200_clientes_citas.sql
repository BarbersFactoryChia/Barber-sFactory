-- =====================================================================
-- Barber's Factory · 03 · Clientes, autorización de datos (Ley 1581 de
-- 2012) y citas.
-- =====================================================================

-- El teléfono NO identifica a una persona (familias comparten número):
-- no es único y nunca se usa para fusionar clientes de forma automática.
-- Del cumpleaños solo se guardan día y mes.
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(nombre) between 1 and 120),
  nombre_normalizado text generated always as (privado.normalizar_texto(nombre)) stored,
  -- Solo dígitos, sin indicativo (lo normaliza un disparador).
  telefono text check (telefono ~ '^[0-9]{1,15}$'),
  telefono_valido boolean generated always as (coalesce(telefono ~ '^3[0-9]{9}$', false)) stored,
  cumple_dia smallint check (cumple_dia between 1 and 31),
  cumple_mes smallint check (cumple_mes between 1 and 12),
  notas text check (length(notas) <= 1000),
  -- Autorización de tratamiento de datos. Los importados quedan pendientes
  -- y no entran en campañas hasta tenerla.
  autorizacion_estado text not null default 'pendiente'
    check (autorizacion_estado in ('pendiente', 'otorgada', 'denegada', 'revocada')),
  autorizacion_actualizada_en timestamptz,
  origen text not null check (origen in ('reserva', 'mostrador', 'panel', 'importacion')),
  -- Si se fusionó con otro registro, apunta al que quedó.
  fusionado_en_id uuid,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  foreign key (negocio_id, fusionado_en_id) references public.clientes (negocio_id, id),
  constraint clientes_cumple_completo check ((cumple_dia is null) = (cumple_mes is null)),
  constraint clientes_cumple_valido check (
    cumple_dia is null
    or cumple_dia <= case cumple_mes when 2 then 29 when 4 then 30 when 6 then 30
                                     when 9 then 30 when 11 then 30 else 31 end
  ),
  constraint clientes_no_fusionado_consigo check (fusionado_en_id is null or fusionado_en_id <> id)
);
alter table public.clientes enable row level security;
create index clientes_nombre_trgm on public.clientes using gin (nombre_normalizado extensions.gin_trgm_ops);
create index clientes_telefono on public.clientes (negocio_id, telefono);
create index clientes_cumple on public.clientes (negocio_id, cumple_mes, cumple_dia);

create or replace function privado.clientes_normalizar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.nombre := btrim(regexp_replace(new.nombre, '\s+', ' ', 'g'));
  new.telefono := nullif(privado.telefono_normalizado(new.telefono), '');
  return new;
end
$$;
create trigger normalizar before insert or update on public.clientes
  for each row execute function privado.clientes_normalizar();
create trigger tocar_actualizado_en before update on public.clientes
  for each row execute function privado.tocar_actualizado_en();

-- Posibles duplicados para que el dueño decida si fusionarlos.
create table public.clientes_sugerencias_fusion (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  cliente_a_id uuid not null,
  cliente_b_id uuid not null,
  motivo text not null check (motivo in ('mismo_telefono', 'nombre_parecido', 'mismo_telefono_y_nombre')),
  puntaje smallint not null check (puntaje between 0 and 100),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'fusionada', 'descartada')),
  resuelta_por uuid references public.usuarios (id) on delete set null,
  resuelta_en timestamptz,
  creado_en timestamptz not null default now(),
  check (cliente_a_id < cliente_b_id),
  unique (cliente_a_id, cliente_b_id),
  foreign key (negocio_id, cliente_a_id) references public.clientes (negocio_id, id) on delete cascade,
  foreign key (negocio_id, cliente_b_id) references public.clientes (negocio_id, id) on delete cascade
);
alter table public.clientes_sugerencias_fusion enable row level security;

-- Texto de la política de tratamiento de datos que acepta el cliente.
create table public.politicas_datos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  version text not null check (length(btrim(version)) between 1 and 20),
  texto text not null check (length(btrim(texto)) > 0),
  vigente_desde timestamptz not null default now(),
  creado_en timestamptz not null default now(),
  unique (negocio_id, id),
  unique (negocio_id, version)
);
alter table public.politicas_datos enable row level security;
create trigger proteger before update or delete on public.politicas_datos
  for each row execute function privado.proteger_registro();

-- Historial de autorizaciones: nunca se borra ni se modifica.
create table public.consentimientos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  cliente_id uuid not null,
  politica_id uuid not null,
  decision text not null check (decision in ('otorgada', 'denegada', 'revocada')),
  canal text not null check (canal in ('reserva_web', 'mostrador', 'whatsapp')),
  registrado_por uuid references public.usuarios (id) on delete set null,
  registrado_en timestamptz not null default now(),
  foreign key (negocio_id, cliente_id) references public.clientes (negocio_id, id),
  foreign key (negocio_id, politica_id) references public.politicas_datos (negocio_id, id)
);
alter table public.consentimientos enable row level security;
create index consentimientos_cliente on public.consentimientos (cliente_id, registrado_en desc);
create trigger proteger before update or delete on public.consentimientos
  for each row execute function privado.proteger_registro();

create or replace function privado.consentimientos_aplicar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.clientes
     set autorizacion_estado = new.decision,
         autorizacion_actualizada_en = new.registrado_en
   where id = new.cliente_id;
  return null;
end
$$;
create trigger aplicar after insert on public.consentimientos
  for each row execute function privado.consentimientos_aplicar();

-- ---------------------------------------------------------------------
-- Citas
-- ---------------------------------------------------------------------

-- "ocupa" es el tramo que la cita bloquea en la agenda del barbero:
-- [inicio, inicio + duración + margen). La restricción de exclusión hace
-- imposible que dos citas activas del mismo barbero se crucen, aunque dos
-- personas reserven al mismo tiempo.
create table public.citas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  barbero_id uuid not null,
  cliente_id uuid,
  inicio timestamptz not null,
  duracion_min integer not null check (duracion_min between 5 and 600),
  margen_min integer not null default 0 check (margen_min between 0 and 60),
  ocupa tstzrange not null, -- lo calcula un disparador
  estado text not null default 'reservada'
    check (estado in ('reservada', 'en_curso', 'completada', 'no_llego', 'cancelada')),
  origen text not null check (origen in ('web', 'panel', 'mostrador')),
  notas text check (length(notas) <= 500),
  -- Enlace para que el cliente cambie o cancele: se guarda solo el hash.
  token_gestion_hash bytea unique,
  cancelada_en timestamptz,
  cancelada_por text check (cancelada_por in ('cliente', 'negocio')),
  motivo_cancelacion text check (length(motivo_cancelacion) <= 300),
  creada_por uuid references public.usuarios (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id),
  foreign key (negocio_id, barbero_id) references public.barberos (negocio_id, id),
  foreign key (negocio_id, cliente_id) references public.clientes (negocio_id, id),
  constraint citas_cancelacion_completa check (
    (estado = 'cancelada') = (cancelada_en is not null and cancelada_por is not null)
  ),
  constraint citas_sin_cruce exclude using gist (
    barbero_id with =,
    ocupa with &&
  ) where (estado in ('reservada', 'en_curso'))
);
alter table public.citas enable row level security;
create index citas_agenda on public.citas (negocio_id, inicio);
create index citas_cliente on public.citas (cliente_id, inicio desc);

-- timestamptz + interval no es inmutable, así que "ocupa" no puede ser una
-- columna generada: la calcula siempre este disparador (y nadie la puede
-- escribir a mano).
create or replace function privado.citas_calcular_ocupa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.ocupa := tstzrange(
    new.inicio,
    new.inicio + make_interval(mins => new.duracion_min + new.margen_min),
    '[)'
  );
  return new;
end
$$;
create trigger calcular_ocupa before insert or update on public.citas
  for each row execute function privado.citas_calcular_ocupa();
create trigger tocar_actualizado_en before update on public.citas
  for each row execute function privado.tocar_actualizado_en();

-- Servicios de cada cita, con precio y duración del momento de reservar.
create table public.cita_servicios (
  negocio_id uuid not null,
  cita_id uuid not null,
  servicio_id uuid not null,
  precio bigint not null check (precio >= 0),
  duracion_min integer not null check (duracion_min between 5 and 480),
  orden smallint not null default 0,
  primary key (cita_id, servicio_id),
  foreign key (negocio_id, cita_id) references public.citas (negocio_id, id) on delete cascade,
  foreign key (negocio_id, servicio_id) references public.servicios (negocio_id, id)
);
alter table public.cita_servicios enable row level security;
