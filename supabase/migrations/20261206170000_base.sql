-- =====================================================================
-- Barber's Factory · 01 · Base: extensiones, funciones internas,
-- negocio, usuarios y roles.
--
-- Convenciones de todo el esquema:
--   * Todo cuelga de negocio_id. Las referencias entre tablas usan llaves
--     compuestas (negocio_id, id) para que sea imposible mezclar datos de
--     dos negocios, aunque una función tenga un error.
--   * El dinero son enteros en pesos (bigint). Nunca flotantes ni centavos.
--   * RLS se activa al crear cada tabla; las políticas y permisos están en
--     la migración de seguridad (07). Sin política, nadie lee nada.
--   * Las funciones internas viven en el esquema "privado", que la API de
--     Supabase no expone.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists privado;
comment on schema privado is 'Funciones internas de Barber''s Factory. No se expone por la API.';

-- ---------------------------------------------------------------------
-- Funciones puras (también se usan en columnas generadas)
-- ---------------------------------------------------------------------

-- Igual que normalizarTexto() de lib/texto.ts: minúsculas, sin tildes,
-- todo lo que no sea letra o número se vuelve un espacio.
create or replace function privado.normalizar_texto(texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(
    btrim(regexp_replace(
      lower(regexp_replace(normalize(texto, NFD), '[̀-ͯ]', '', 'g')),
      '[^a-z0-9]+', ' ', 'g')),
    '')
$$;

-- Igual que normalizarTelefono() de lib/telefono.ts: solo dígitos y sin el
-- indicativo 57 cuando viene con él (12 dígitos).
create or replace function privado.telefono_normalizado(texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case when d ~ '^57[0-9]{10}$' then substr(d, 3) else d end
  from (select regexp_replace(coalesce(texto, ''), '[^0-9]', '', 'g') as d) as s
$$;

-- Minutos desde la medianoche de una hora del día (para comparar horarios).
create or replace function privado.minutos_del_dia(hora time)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select (extract(hour from hora) * 60 + extract(minute from hora))::integer
$$;

-- ¿Los dos registros de la tabla son iguales salvo en las columnas
-- permitidas? Siempre se permiten actualizado_en y las columnas generadas:
-- en un disparador BEFORE estas todavía no están calculadas (llegan nulas)
-- y se derivan de columnas que sí se comparan.
create or replace function privado.solo_cambian(tabla oid, viejo jsonb, nuevo jsonb, permitidas text[])
returns boolean
language sql
stable
parallel safe
set search_path = ''
as $$
  select (viejo - ignoradas) = (nuevo - ignoradas)
  from (
    select permitidas || array['actualizado_en'] || coalesce(array_agg(a.attname::text), '{}'::text[]) as ignoradas
    from pg_catalog.pg_attribute a
    where a.attrelid = tabla and a.attgenerated <> '' and a.attnum > 0 and not a.attisdropped
  ) as g
$$;

-- ---------------------------------------------------------------------
-- Disparadores genéricos
-- ---------------------------------------------------------------------

create or replace function privado.tocar_actualizado_en()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end
$$;

-- Registros que nunca se borran. Al actualizar, solo pueden cambiar las
-- columnas que se pasen como argumento (separadas por coma). Un registro
-- anulado ya no cambia más.
create or replace function privado.proteger_registro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_permitidas text[] := coalesce(string_to_array(tg_argv[0], ','), '{}'::text[]) || array['actualizado_en'];
begin
  if tg_op = 'DELETE' then
    raise exception 'Los registros de % no se borran: se anulan con un motivo.', tg_table_name
      using errcode = 'P0001';
  end if;
  if (to_jsonb(old) ->> 'anulado_en') is not null then
    raise exception 'Este registro de % está anulado y ya no se puede modificar.', tg_table_name
      using errcode = 'P0001';
  end if;
  if not privado.solo_cambian(tg_relid, to_jsonb(old), to_jsonb(new), v_permitidas) then
    raise exception 'Este registro de % no se puede modificar.', tg_table_name
      using errcode = 'P0001';
  end if;
  return new;
end
$$;

create or replace function privado.prohibir_truncate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'La tabla % no se puede vaciar.', tg_table_name using errcode = 'P0001';
end
$$;

-- ---------------------------------------------------------------------
-- Negocio
-- ---------------------------------------------------------------------

create table public.negocios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 120),
  zona_horaria text not null default 'America/Bogota',

  -- Reglas de la reserva en línea
  reserva_antelacion_min integer not null default 60
    check (reserva_antelacion_min between 0 and 1440),
  reserva_dias_max integer not null default 21
    check (reserva_dias_max between 1 and 120),
  reserva_limite_cambios_min integer not null default 120
    check (reserva_limite_cambios_min between 0 and 2880),
  reserva_max_activas_por_telefono integer not null default 2
    check (reserva_max_activas_por_telefono between 1 and 10),
  reserva_margen_min integer not null default 5
    check (reserva_margen_min between 0 and 60),
  reserva_intervalo_min integer not null default 15
    check (reserva_intervalo_min in (5, 10, 15, 20, 30, 60)),

  -- Liquidaciones
  liquidacion_periodo_dias integer not null default 14
    check (liquidacion_periodo_dias between 1 and 31),

  -- Consecutivo de ventas: continúa la numeración del Excel.
  ultimo_numero_visita bigint not null default 0 check (ultimo_numero_visita >= 0),

  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
alter table public.negocios enable row level security;
create trigger tocar_actualizado_en before update on public.negocios
  for each row execute function privado.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- Usuarios del panel. Los crea el dueño; no hay registro público.
-- Entran con nombre de usuario y contraseña (sin correo).
-- ---------------------------------------------------------------------

create table public.usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  negocio_id uuid not null references public.negocios (id),
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  nombre_usuario text not null unique
    check (nombre_usuario ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  activo boolean not null default true,
  -- Contraseña temporal: hasta cambiarla, las políticas no le muestran datos.
  debe_cambiar_contrasena boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, id)
);
alter table public.usuarios enable row level security;
create trigger tocar_actualizado_en before update on public.usuarios
  for each row execute function privado.tocar_actualizado_en();

-- Un usuario puede ser dueño, barbero o ambos.
create table public.usuario_roles (
  negocio_id uuid not null,
  usuario_id uuid not null,
  rol text not null check (rol in ('dueno', 'barbero')),
  creado_en timestamptz not null default now(),
  primary key (usuario_id, rol),
  foreign key (negocio_id, usuario_id) references public.usuarios (negocio_id, id) on delete cascade
);
alter table public.usuario_roles enable row level security;

-- ---------------------------------------------------------------------
-- Identidad de quien consulta (se usan en las políticas RLS)
-- ---------------------------------------------------------------------

-- Negocio del usuario actual. Null si no hay sesión, si el usuario está
-- inactivo o si todavía tiene la contraseña temporal.
create or replace function privado.mi_negocio()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.negocio_id
  from public.usuarios u
  where u.id = auth.uid()
    and u.activo
    and not u.debe_cambiar_contrasena
$$;

create or replace function privado.soy_dueno()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.usuarios u
    join public.usuario_roles r on r.usuario_id = u.id
    where u.id = auth.uid()
      and u.activo
      and not u.debe_cambiar_contrasena
      and r.rol = 'dueno'
  )
$$;
