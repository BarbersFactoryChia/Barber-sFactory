/**
 * Datos de ejemplo totalmente ficticios para las pruebas y el modo de demostración local.
 * Identificadores fijos para poder referirse a ellos.
 */

const id = (prefijo: number, n: number) =>
  `${String(prefijo).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ID = {
  negocio: id(1, 1),
  negocioOtro: id(1, 2),

  usuarioDueno: id(2, 1),
  usuarioBarberoA: id(2, 2),
  usuarioBarberoB: id(2, 3),
  usuarioDuenoOtro: id(2, 4),
  usuarioInactivo: id(2, 5),
  usuarioTemporal: id(2, 6),

  barberoA: id(3, 1),
  barberoB: id(3, 2),
  barberoSinAcceso: id(3, 3),
  barberoOtro: id(3, 4),
  barberoInactivo: id(3, 5),

  corte: id(4, 1),
  barba: id(4, 2),
  corteOtro: id(4, 3),

  efectivo: id(5, 1),
  nequi: id(5, 2),
  efectivoOtro: id(5, 3),

  cera: id(6, 1),

  clienteUno: id(7, 1),
  clienteDos: id(7, 2),
  clienteOtro: id(7, 3),

  citaA: id(8, 1),
  citaB: id(8, 2),

  caja: id(9, 1),
  visitaA: id(10, 1),
  visitaB: id(10, 2),
  visitaOtro: id(10, 3),
  lineaA: id(11, 1),
  lineaB: id(11, 2),
  lineaOtro: id(11, 3),
  propinaA: id(12, 1),
  liquidacionA: id(13, 1),
  liquidacionB: id(13, 2),
  valeA: id(14, 1),
  cargoValeA: id(15, 1),
  politica: id(16, 1),
} as const;

/** Teléfono ficticio: el prefijo 399 no está asignado a operadores móviles en Colombia. */
export const TELEFONO_FICTICIO = "3990000001";

export const DATOS_FICTICIOS = /* sql */ `
insert into auth.users (id) values
  ('${ID.usuarioDueno}'), ('${ID.usuarioBarberoA}'), ('${ID.usuarioBarberoB}'),
  ('${ID.usuarioDuenoOtro}'), ('${ID.usuarioInactivo}'), ('${ID.usuarioTemporal}');

insert into public.negocios (id, nombre) values
  ('${ID.negocio}', 'Barbería de Prueba'),
  ('${ID.negocioOtro}', 'Otra Barbería de Prueba');

insert into public.usuarios (id, negocio_id, nombre, nombre_usuario, activo, debe_cambiar_contrasena) values
  ('${ID.usuarioDueno}',      '${ID.negocio}',     'Dueño Prueba',     'dueno',      true,  false),
  ('${ID.usuarioBarberoA}',   '${ID.negocio}',     'Barbero A Prueba', 'barbero.a',  true,  false),
  ('${ID.usuarioBarberoB}',   '${ID.negocio}',     'Barbero B Prueba', 'barbero.b',  true,  false),
  ('${ID.usuarioDuenoOtro}',  '${ID.negocioOtro}', 'Otro Dueño',       'otro.dueno', true,  false),
  ('${ID.usuarioInactivo}',   '${ID.negocio}',     'Ex Barbero',       'ex.barbero', false, false),
  ('${ID.usuarioTemporal}',   '${ID.negocio}',     'Socio Nuevo',      'socio',      true,  true);

insert into public.usuario_roles (negocio_id, usuario_id, rol) values
  ('${ID.negocio}',     '${ID.usuarioDueno}',     'dueno'),
  ('${ID.negocio}',     '${ID.usuarioBarberoA}',  'barbero'),
  ('${ID.negocio}',     '${ID.usuarioBarberoB}',  'barbero'),
  ('${ID.negocioOtro}', '${ID.usuarioDuenoOtro}', 'dueno'),
  ('${ID.negocio}',     '${ID.usuarioInactivo}',  'barbero'),
  ('${ID.negocio}',     '${ID.usuarioTemporal}',  'dueno');

insert into public.barberos (id, negocio_id, usuario_id, nombre, slug, comision_servicios_pct, arriendo_por_periodo, activo) values
  ('${ID.barberoA}',         '${ID.negocio}',     '${ID.usuarioBarberoA}', 'Barbero A', 'barbero-a', 60, 500000, true),
  ('${ID.barberoB}',         '${ID.negocio}',     '${ID.usuarioBarberoB}', 'Barbero B', 'barbero-b', 60, 0,      true),
  ('${ID.barberoSinAcceso}', '${ID.negocio}',     null,                    'Barbero C', 'barbero-c', 50, 0,      true),
  ('${ID.barberoOtro}',      '${ID.negocioOtro}', null,                    'Barbero X', 'barbero-x', 60, 0,      true),
  ('${ID.barberoInactivo}',  '${ID.negocio}',     '${ID.usuarioInactivo}', 'Ex Barbero', 'ex-barbero', 60, 0,    false);

insert into public.servicios (id, negocio_id, nombre, duracion_min, precio) values
  ('${ID.corte}',     '${ID.negocio}',     'Corte',         40, 35000),
  ('${ID.barba}',     '${ID.negocio}',     'Barba',         20, 20000),
  ('${ID.corteOtro}', '${ID.negocioOtro}', 'Corte clásico', 30, 30000);

insert into public.metodos_pago (id, negocio_id, nombre, es_efectivo) values
  ('${ID.efectivo}',     '${ID.negocio}',     'Efectivo', true),
  ('${ID.nequi}',        '${ID.negocio}',     'Nequi',    false),
  ('${ID.efectivoOtro}', '${ID.negocioOtro}', 'Efectivo', true);

insert into public.productos (id, negocio_id, nombre, precio, comision_tipo, comision_monto) values
  ('${ID.cera}', '${ID.negocio}', 'Cera mate', 25000, 'monto_fijo', 5000);
insert into public.productos_costos (producto_id, negocio_id, costo) values ('${ID.cera}', '${ID.negocio}', 12000);
insert into public.movimientos_inventario (negocio_id, producto_id, tipo, cantidad, costo_unitario)
  values ('${ID.negocio}', '${ID.cera}', 'entrada', 10, 12000);

insert into public.politicas_datos (id, negocio_id, version, texto)
  values ('${ID.politica}', '${ID.negocio}', '1', 'Texto de prueba de la política de tratamiento de datos.');

-- Dos clientes ficticios con el mismo teléfono (una familia).
insert into public.clientes (id, negocio_id, nombre, telefono, cumple_dia, cumple_mes, origen) values
  ('${ID.clienteUno}',  '${ID.negocio}',     'Cliente Uno Prueba',  '${TELEFONO_FICTICIO}', 15, 3, 'panel'),
  ('${ID.clienteDos}',  '${ID.negocio}',     'Cliente Dos Prueba',  '${TELEFONO_FICTICIO}', null, null, 'importacion'),
  ('${ID.clienteOtro}', '${ID.negocioOtro}', 'Cliente Otro Prueba', null, null, null, 'panel');

insert into public.citas (id, negocio_id, barbero_id, cliente_id, inicio, duracion_min, margen_min, origen) values
  ('${ID.citaA}', '${ID.negocio}', '${ID.barberoA}', '${ID.clienteUno}', '2026-12-10 10:00-05', 40, 5, 'web'),
  ('${ID.citaB}', '${ID.negocio}', '${ID.barberoB}', '${ID.clienteDos}', '2026-12-10 10:00-05', 20, 5, 'panel');
insert into public.cita_servicios (negocio_id, cita_id, servicio_id, precio, duracion_min) values
  ('${ID.negocio}', '${ID.citaA}', '${ID.corte}', 35000, 40),
  ('${ID.negocio}', '${ID.citaB}', '${ID.barba}', 20000, 20);

insert into public.caja_sesiones (id, negocio_id, fecha, base_inicial, abierta_por)
  values ('${ID.caja}', '${ID.negocio}', '2026-12-10', 100000, '${ID.usuarioDueno}');

-- Venta A: corte (60 % de comisión) + propina, pagado en efectivo.
insert into public.visitas (id, negocio_id, fecha, barbero_id, cliente_id, caja_sesion_id)
  values ('${ID.visitaA}', '${ID.negocio}', '2026-12-10', '${ID.barberoA}', '${ID.clienteUno}', '${ID.caja}');
insert into public.lineas_venta (id, negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo, comision_pct, comision_monto)
  values ('${ID.lineaA}', '${ID.negocio}', '${ID.visitaA}', 'servicio', '${ID.corte}', 'Corte', '${ID.barberoA}', 35000, 'porcentaje', 60, 21000);
insert into public.propinas (id, negocio_id, visita_id, barbero_id, fecha, monto, metodo_pago_id)
  values ('${ID.propinaA}', '${ID.negocio}', '${ID.visitaA}', '${ID.barberoA}', '2026-12-10', 5000, '${ID.efectivo}');
insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto, caja_sesion_id)
  values ('${ID.negocio}', '${ID.visitaA}', '${ID.efectivo}', 40000, '${ID.caja}');
update public.visitas set estado = 'cobrada', total = 35000, cobrada_en = '2026-12-10 10:45-05' where id = '${ID.visitaA}';

-- Venta B: barba, pagada por Nequi.
insert into public.visitas (id, negocio_id, fecha, barbero_id, cliente_id)
  values ('${ID.visitaB}', '${ID.negocio}', '2026-12-10', '${ID.barberoB}', '${ID.clienteDos}');
insert into public.lineas_venta (id, negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo, comision_pct, comision_monto)
  values ('${ID.lineaB}', '${ID.negocio}', '${ID.visitaB}', 'servicio', '${ID.barba}', 'Barba', '${ID.barberoB}', 20000, 'porcentaje', 60, 12000);
insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto)
  values ('${ID.negocio}', '${ID.visitaB}', '${ID.nequi}', 20000);
update public.visitas set estado = 'cobrada', total = 20000, cobrada_en = '2026-12-10 10:30-05' where id = '${ID.visitaB}';

-- Venta del otro negocio.
insert into public.visitas (id, negocio_id, fecha, barbero_id)
  values ('${ID.visitaOtro}', '${ID.negocioOtro}', '2026-12-10', '${ID.barberoOtro}');
insert into public.lineas_venta (id, negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo)
  values ('${ID.lineaOtro}', '${ID.negocioOtro}', '${ID.visitaOtro}', 'servicio', '${ID.corteOtro}', 'Corte clásico', '${ID.barberoOtro}', 30000, 'ninguna');
insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto)
  values ('${ID.negocioOtro}', '${ID.visitaOtro}', '${ID.efectivoOtro}', 30000);
update public.visitas set estado = 'cobrada', total = 30000, cobrada_en = now() where id = '${ID.visitaOtro}';

-- Vale de A entregado de la caja.
insert into public.caja_movimientos (id, negocio_id, caja_sesion_id, tipo, monto, concepto, barbero_id)
  values ('${ID.valeA}', '${ID.negocio}', '${ID.caja}', 'vale', 30000, 'Vale', '${ID.barberoA}');
insert into public.cargos_barbero (id, negocio_id, barbero_id, tipo, monto, fecha, caja_movimiento_id)
  values ('${ID.cargoValeA}', '${ID.negocio}', '${ID.barberoA}', 'vale', 30000, '2026-12-10', '${ID.valeA}');

-- Liquidación de A en borrador; la de B ya aprobada.
insert into public.liquidaciones (id, negocio_id, barbero_id, desde, hasta)
  values ('${ID.liquidacionA}', '${ID.negocio}', '${ID.barberoA}', '2026-12-01', '2026-12-14');
insert into public.liquidaciones (id, negocio_id, barbero_id, desde, hasta, total_servicios)
  values ('${ID.liquidacionB}', '${ID.negocio}', '${ID.barberoB}', '2026-12-01', '2026-12-14', 12000);
update public.lineas_venta set liquidacion_id = '${ID.liquidacionB}' where id = '${ID.lineaB}';
insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto)
  values ('${ID.negocio}', '${ID.liquidacionB}', 'comision_servicios', 'Comisión de servicios', 12000);
update public.liquidaciones set estado = 'aprobada', aprobada_en = now(), aprobada_por = '${ID.usuarioDueno}'
  where id = '${ID.liquidacionB}';
`;
