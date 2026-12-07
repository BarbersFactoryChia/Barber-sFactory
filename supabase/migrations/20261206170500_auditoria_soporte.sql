-- =====================================================================
-- Barber's Factory · 06 · Auditoría, importación del Excel, límites de
-- peticiones y campañas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auditoría: quién cambió qué, cuándo, con el valor anterior y el nuevo.
-- Solo guarda identificadores y valores de las tablas de dinero y de
-- configuración; las tablas de clientes no se auditan aquí para no copiar
-- datos personales.
-- ---------------------------------------------------------------------

create table public.auditoria (
  id bigint generated always as identity primary key,
  negocio_id uuid references public.negocios (id),
  tabla text not null,
  registro_id text,
  accion text not null check (accion in ('insert', 'update', 'delete')),
  usuario_id uuid, -- null: el sistema (reserva pública, importador)
  rol text not null, -- rol de la petición: authenticated, service_role, postgres…
  antes jsonb,
  despues jsonb,
  ocurrido_en timestamptz not null default now()
);
alter table public.auditoria enable row level security;
create index auditoria_negocio on public.auditoria (negocio_id, ocurrido_en desc);
create index auditoria_registro on public.auditoria (tabla, registro_id);
create trigger proteger before update or delete on public.auditoria
  for each row execute function privado.proteger_registro();

create or replace function privado.auditar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viejo jsonb;
  v_nuevo jsonb;
  v_fila jsonb;
  v_antes jsonb;
  v_despues jsonb;
  v_claims jsonb;
  k text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_viejo := to_jsonb(old); end if;
  if tg_op in ('UPDATE', 'INSERT') then v_nuevo := to_jsonb(new); end if;
  v_fila := coalesce(v_nuevo, v_viejo);

  if tg_op = 'UPDATE' then
    v_antes := '{}'::jsonb;
    v_despues := '{}'::jsonb;
    for k in select jsonb_object_keys(v_nuevo) loop
      -- actualizado_en y el contador de ventas cambian solos: no son noticia.
      if k not in ('actualizado_en', 'ultimo_numero_visita')
         and (v_viejo -> k) is distinct from (v_nuevo -> k) then
        v_antes := v_antes || jsonb_build_object(k, v_viejo -> k);
        v_despues := v_despues || jsonb_build_object(k, v_nuevo -> k);
      end if;
    end loop;
    if v_despues = '{}'::jsonb then
      return null; -- nada cambió
    end if;
  else
    v_antes := v_viejo;
    v_despues := v_nuevo;
  end if;

  v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;

  insert into public.auditoria (negocio_id, tabla, registro_id, accion, usuario_id, rol, antes, despues)
  values (
    (v_fila ->> 'negocio_id')::uuid,
    tg_table_name,
    coalesce(v_fila ->> 'id', v_fila ->> 'producto_id', v_fila ->> 'linea_id',
             concat_ws(':', v_fila ->> 'usuario_id', v_fila ->> 'barbero_id',
                            v_fila ->> 'servicio_id', v_fila ->> 'rol')),
    lower(tg_op),
    auth.uid(),
    coalesce(v_claims ->> 'role', session_user::text),
    v_antes,
    v_despues
  );
  return null;
end
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    -- Dinero
    'visitas', 'lineas_venta', 'lineas_venta_costos', 'pagos', 'propinas',
    'caja_sesiones', 'caja_movimientos',
    'liquidaciones', 'liquidacion_conceptos', 'liquidacion_pagos',
    'cargos_barbero', 'movimientos_inventario',
    -- Configuración que cambia el dinero o los accesos
    'negocios', 'usuarios', 'usuario_roles', 'barberos', 'barbero_servicios',
    'servicios', 'temporadas', 'temporada_servicios', 'productos', 'productos_costos', 'metodos_pago'
  ] loop
    execute format(
      'create trigger auditar after insert or update or delete on public.%I
         for each row execute function privado.auditar()', t);
  end loop;

  -- Las tablas de dinero tampoco se pueden vaciar de golpe.
  foreach t in array array[
    'visitas', 'lineas_venta', 'pagos', 'propinas', 'caja_sesiones', 'caja_movimientos',
    'liquidaciones', 'liquidacion_conceptos', 'liquidacion_pagos', 'cargos_barbero',
    'movimientos_inventario',
    'consentimientos', 'auditoria'
  ] loop
    execute format(
      'create trigger prohibir_truncate before truncate on public.%I
         for each statement execute function privado.prohibir_truncate()', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------
-- Importación del Excel. Los resúmenes y las incidencias guardan solo
-- agregados, conteos y números de fila: nunca nombres ni teléfonos.
-- ---------------------------------------------------------------------

create table public.importaciones (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  archivo_nombre text not null check (length(archivo_nombre) <= 200),
  archivo_sha256 text not null check (archivo_sha256 ~ '^[0-9a-f]{64}$'),
  estado text not null check (estado in ('analizada', 'aplicada', 'fallida')),
  resumen jsonb not null default '{}'::jsonb,
  iniciada_por uuid references public.usuarios (id) on delete set null,
  iniciada_en timestamptz not null default now(),
  terminada_en timestamptz,
  unique (negocio_id, id)
);
alter table public.importaciones enable row level security;

-- Cómo se traduce cada texto escrito a mano en el Excel al catálogo.
create table public.importacion_mapeos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id),
  tipo text not null check (tipo in ('servicio', 'producto', 'barbero', 'metodo_pago')),
  valor_origen_normalizado text not null check (length(valor_origen_normalizado) <= 200),
  destino_id uuid not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (negocio_id, tipo, valor_origen_normalizado)
);
alter table public.importacion_mapeos enable row level security;
create trigger tocar_actualizado_en before update on public.importacion_mapeos
  for each row execute function privado.tocar_actualizado_en();

create table public.importacion_incidencias (
  id bigint generated always as identity primary key,
  negocio_id uuid not null,
  importacion_id uuid not null,
  hoja text not null check (length(hoja) <= 60),
  fila integer,
  codigo text not null check (codigo ~ '^[a-z0-9_]{3,60}$'),
  gravedad text not null check (gravedad in ('info', 'advertencia', 'error')),
  detalle text check (length(detalle) <= 300),
  resuelta boolean not null default false,
  foreign key (negocio_id, importacion_id) references public.importaciones (negocio_id, id) on delete cascade
);
alter table public.importacion_incidencias enable row level security;
create index importacion_incidencias_importacion on public.importacion_incidencias (importacion_id, codigo);

-- Qué se creó a partir de cada fila (para conciliar y para no duplicar).
create table public.importacion_filas (
  id bigint generated always as identity primary key,
  negocio_id uuid not null,
  importacion_id uuid not null,
  hoja text not null check (length(hoja) <= 60),
  fila integer not null,
  origen_clave text not null,
  entidad text not null check (length(entidad) <= 60),
  entidad_id uuid,
  accion text not null check (accion in ('creada', 'ya_existia', 'omitida')),
  unique (importacion_id, hoja, fila, entidad),
  foreign key (negocio_id, importacion_id) references public.importaciones (negocio_id, id) on delete cascade
);
alter table public.importacion_filas enable row level security;
create index importacion_filas_clave on public.importacion_filas (negocio_id, origen_clave);

-- ---------------------------------------------------------------------
-- Límite de peticiones de la reserva pública. La clave lleva un hash de
-- la IP, nunca la IP en claro.
-- ---------------------------------------------------------------------

create table public.limites_peticiones (
  clave text not null check (length(clave) <= 200),
  ventana_inicio timestamptz not null,
  conteo integer not null default 0,
  primary key (clave, ventana_inicio)
);
alter table public.limites_peticiones enable row level security;

-- Suma una petición a la ventana actual y dice si todavía está dentro del límite.
create or replace function privado.consumir_limite(p_clave text, p_maximo integer, p_ventana_seg integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz;
  v_conteo integer;
begin
  if p_maximo < 1 or p_ventana_seg < 1 then
    raise exception 'Límite inválido.' using errcode = '22023';
  end if;
  v_inicio := to_timestamp(floor(extract(epoch from now()) / p_ventana_seg) * p_ventana_seg);
  insert into public.limites_peticiones as l (clave, ventana_inicio, conteo)
  values (p_clave, v_inicio, 1)
  on conflict (clave, ventana_inicio) do update set conteo = l.conteo + 1
  returning conteo into v_conteo;
  -- Limpieza ocasional de ventanas viejas.
  if random() < 0.02 then
    delete from public.limites_peticiones where ventana_inicio < now() - interval '2 days';
  end if;
  return v_conteo <= p_maximo;
end
$$;

-- ---------------------------------------------------------------------
-- Campañas por WhatsApp (cumpleaños, clientes que no vuelven): registro
-- de envíos para no escribirle dos veces a la misma persona.
-- ---------------------------------------------------------------------

create table public.campanas_envios (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null,
  cliente_id uuid not null,
  tipo text not null check (tipo in ('cumpleanos', 'no_vuelve')),
  periodo text not null check (periodo ~ '^[0-9]{4}(-[0-9]{2})?$'), -- 2026 o 2026-12
  enviado_en timestamptz not null default now(),
  enviado_por uuid references public.usuarios (id) on delete set null,
  unique (cliente_id, tipo, periodo),
  foreign key (negocio_id, cliente_id) references public.clientes (negocio_id, id) on delete cascade
);
alter table public.campanas_envios enable row level security;

-- Solo se le escribe a quien autorizó el tratamiento de sus datos.
create or replace function privado.campanas_exigir_autorizacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.clientes
    where id = new.cliente_id and autorizacion_estado = 'otorgada'
  ) then
    raise exception 'Este cliente no ha autorizado el uso de sus datos: no se le pueden enviar campañas.'
      using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger exigir_autorizacion before insert on public.campanas_envios
  for each row execute function privado.campanas_exigir_autorizacion();
