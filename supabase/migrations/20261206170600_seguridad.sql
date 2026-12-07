-- =====================================================================
-- Barber's Factory · 07 · Seguridad: permisos y políticas RLS.
--
--   anon (visitante sin sesión): nada. La reserva pública pasa por
--     funciones del servidor que se ejecutan con la llave secreta; el
--     navegador nunca lee tablas.
--   authenticated (usuario del panel): lo que dejen las políticas.
--     * Dueño: todo lo de su negocio. Las tablas de dinero solo las lee;
--       se escriben con funciones que validan cada operación.
--     * Barbero: el catálogo y solo lo suyo (citas, ventas, propinas,
--       cargos, liquidaciones aprobadas). Nunca caja, clientes,
--       costos, auditoría ni lo de otro barbero.
--   service_role (servidor): todo, salvo vaciar tablas. Los disparadores
--     de protección también lo frenan a él.
--
-- (select privado.x()) hace que Postgres calcule la identidad una sola vez
-- por consulta y no fila por fila.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Permisos: se quita todo y se da solo lo necesario.
-- ---------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;

-- Lo que se cree después tampoco queda abierto por defecto.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema privado revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema privado to authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke truncate on all tables in schema public from service_role;
grant execute on all functions in schema privado to service_role;

-- Funciones que evalúan las políticas, columnas generadas e índices.
grant execute on function
  privado.mi_negocio(),
  privado.soy_dueno(),
  privado.mi_barbero(),
  privado.normalizar_texto(text),
  privado.telefono_normalizado(text),
  privado.minutos_del_dia(time),
  privado.servicio_en_fecha(uuid, uuid, date)
to authenticated;

-- Lectura: las políticas deciden qué filas.
grant select on all tables in schema public to authenticated;
revoke select on public.limites_peticiones from authenticated;

-- Escritura directa del dueño: solo configuración y catálogo.
grant update (
  nombre, reserva_antelacion_min, reserva_dias_max, reserva_limite_cambios_min,
  reserva_max_activas_por_telefono, reserva_margen_min, reserva_intervalo_min,
  liquidacion_periodo_dias
) on public.negocios to authenticated;

grant insert, update on
  public.barberos, public.servicios, public.metodos_pago, public.productos,
  public.productos_costos, public.importacion_mapeos
to authenticated;

grant insert, update, delete on
  public.barbero_servicios, public.horarios_barbero, public.bloqueos,
  public.temporadas, public.temporada_servicios
to authenticated;

-- La autorización de datos cambia solo registrando un consentimiento
-- (con función), nunca editando la ficha.
grant insert (negocio_id, nombre, telefono, cumple_dia, cumple_mes, notas, origen)
  on public.clientes to authenticated;
grant update (nombre, telefono, cumple_dia, cumple_mes, notas, fusionado_en_id)
  on public.clientes to authenticated;

grant update (estado, resuelta_por, resuelta_en) on public.clientes_sugerencias_fusion to authenticated;
grant insert on public.politicas_datos, public.campanas_envios to authenticated;

-- ---------------------------------------------------------------------
-- 2. Políticas
-- ---------------------------------------------------------------------

-- El dueño gestiona todo lo de su negocio (los permisos de arriba limitan
-- qué puede escribir).
do $$
declare
  t text;
begin
  foreach t in array array[
    'barberos', 'servicios', 'temporadas', 'temporada_servicios', 'barbero_servicios', 'metodos_pago',
    'productos', 'productos_costos',
    'horarios_barbero', 'bloqueos',
    'clientes', 'clientes_sugerencias_fusion', 'politicas_datos', 'consentimientos', 'campanas_envios',
    'citas', 'cita_servicios',
    'caja_sesiones', 'caja_movimientos',
    'visitas', 'lineas_venta', 'lineas_venta_costos', 'pagos', 'propinas',
    'movimientos_inventario',
    'cargos_barbero', 'liquidaciones', 'liquidacion_conceptos', 'liquidacion_pagos',
    'auditoria', 'importaciones', 'importacion_mapeos', 'importacion_incidencias', 'importacion_filas'
  ] loop
    execute format($f$
      create policy dueno_gestiona on public.%I
        for all to authenticated
        using (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()))
        with check (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()))
    $f$, t);
  end loop;

  -- Cada barbero ve solo lo suyo.
  foreach t in array array[
    'barbero_servicios', 'horarios_barbero', 'citas', 'visitas', 'lineas_venta', 'propinas',
    'cargos_barbero'
  ] loop
    execute format($f$
      create policy barbero_ve_lo_suyo on public.%I
        for select to authenticated
        using (negocio_id = (select privado.mi_negocio()) and barbero_id = (select privado.mi_barbero()))
    $f$, t);
  end loop;

  -- Catálogo y política de datos: todos los del negocio lo leen.
  foreach t in array array[
    'servicios', 'temporadas', 'temporada_servicios', 'metodos_pago', 'productos', 'politicas_datos'
  ] loop
    execute format($f$
      create policy miembros_leen on public.%I
        for select to authenticated
        using (negocio_id = (select privado.mi_negocio()))
    $f$, t);
  end loop;
end
$$;

create policy miembros_leen on public.negocios
  for select to authenticated
  using (id = (select privado.mi_negocio()));

create policy dueno_configura on public.negocios
  for update to authenticated
  using (id = (select privado.mi_negocio()) and (select privado.soy_dueno()))
  with check (id = (select privado.mi_negocio()) and (select privado.soy_dueno()));

-- Cada quien ve su propio usuario (aunque tenga la contraseña temporal,
-- para poder mostrarle la pantalla de cambio); el dueño ve todos.
create policy ve_su_usuario on public.usuarios
  for select to authenticated
  using (id = (select auth.uid()));

create policy dueno_ve_usuarios on public.usuarios
  for select to authenticated
  using (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()));

create policy ve_sus_roles on public.usuario_roles
  for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy dueno_ve_roles on public.usuario_roles
  for select to authenticated
  using (negocio_id = (select privado.mi_negocio()) and (select privado.soy_dueno()));

create policy barbero_ve_su_ficha on public.barberos
  for select to authenticated
  using (negocio_id = (select privado.mi_negocio()) and id = (select privado.mi_barbero()));

create policy barbero_ve_bloqueos on public.bloqueos
  for select to authenticated
  using (
    negocio_id = (select privado.mi_negocio())
    and (barbero_id is null or barbero_id = (select privado.mi_barbero()))
  );

create policy barbero_ve_lo_suyo on public.cita_servicios
  for select to authenticated
  using (
    negocio_id = (select privado.mi_negocio())
    and exists (
      select 1 from public.citas c
      where c.id = cita_id and c.barbero_id = (select privado.mi_barbero())
    )
  );

-- El barbero ve sus liquidaciones cuando ya están aprobadas, no los borradores.
create policy barbero_ve_lo_suyo on public.liquidaciones
  for select to authenticated
  using (
    negocio_id = (select privado.mi_negocio())
    and barbero_id = (select privado.mi_barbero())
    and estado <> 'borrador'
  );

create policy barbero_ve_lo_suyo on public.liquidacion_conceptos
  for select to authenticated
  using (
    negocio_id = (select privado.mi_negocio())
    and exists (
      select 1 from public.liquidaciones l
      where l.id = liquidacion_id
        and l.barbero_id = (select privado.mi_barbero())
        and l.estado <> 'borrador'
    )
  );

create policy barbero_ve_lo_suyo on public.liquidacion_pagos
  for select to authenticated
  using (
    negocio_id = (select privado.mi_negocio())
    and exists (
      select 1 from public.liquidaciones l
      where l.id = liquidacion_id
        and l.barbero_id = (select privado.mi_barbero())
        and l.estado <> 'borrador'
    )
  );

-- limites_peticiones: sin políticas ni permisos. Solo el servidor.
