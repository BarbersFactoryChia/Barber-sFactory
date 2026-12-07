/**
 * Datos totalmente ficticios para las pruebas del importador. Ningún nombre, teléfono ni cumpleaños
 * es real: los celulares empiezan por 399, un prefijo que no está asignado en Colombia.
 */
import type { FilaLiquidacion, FilaVenta, LibroLeido } from "./excel";

export const CELULAR_FICTICIO = "3990000001";
export const CELULAR_FICTICIO_2 = "3990000002";

function venta(fila: number, datos: Partial<FilaVenta>): FilaVenta {
  return {
    fila,
    item: fila - 1,
    cliente: null,
    telefono: null,
    cumple: null,
    cumpleIlegible: false,
    servicio: null,
    productos: null,
    cantidadProducto: null,
    valorUnitario: null,
    totalVenta: 0,
    valorServicios: 0,
    valorProducto: 0,
    aplicaComision: "SI",
    comisionBarbero: 0,
    comisionProductos: null,
    utilidad: null,
    fecha: null,
    metodoPago: "Efectivo",
    vales: null,
    valesComoTexto: false,
    barbero: null,
    observaciones: null,
    liquidado: null,
    costoIndividual: null,
    ...datos,
  };
}

function liquidacion(fila: number, datos: Partial<FilaLiquidacion>): FilaLiquidacion {
  return {
    fila,
    fecha: null,
    comisiones: null,
    arriendo: null,
    pagado: null,
    ...datos,
  };
}

/**
 * Tres barberos ficticios: Tomás (con hoja de liquidaciones; liquidado hasta el 10 de marzo),
 * Ulises (sin hoja; liquidado hasta el 5 de marzo) y Víctor (sin ventas recientes ni marcadas como
 * liquidadas: queda inactivo y sin corte).
 */
export function libroFicticio(): LibroLeido {
  const tomas = "Tomás Prueba";
  const ulises = "Ulises Prueba";
  const ventas: FilaVenta[] = [
    // Liquidado en el Excel: filas 2, 3, 4 y 14 de Tomás (hasta el 10 de marzo) y 6 de Ulises.
    venta(2, {
      cliente: "Cliente Uno Prueba", telefono: CELULAR_FICTICIO, cumple: { dia: 15, mes: 3 },
      servicio: "corte + barba", totalVenta: 35000, valorServicios: 35000, comisionBarbero: 21000,
      fecha: "2026-03-02", barbero: tomas, liquidado: "SI", utilidad: 14000,
    }),
    // Mismo cliente sin teléfono: se une al de arriba.
    venta(3, {
      cliente: "cliente uno prueba", servicio: "Corte", totalVenta: 25000, valorServicios: 25000,
      comisionBarbero: 15000, fecha: "2026-03-10", metodoPago: "Bold", barbero: tomas, liquidado: "SI",
    }),
    // Otra persona con el mismo celular (familia) y un producto con comisión.
    venta(4, {
      cliente: "CLIENTE DOS PRUEBA", telefono: `+57 ${CELULAR_FICTICIO}`, servicio: "corte+cejas",
      productos: "cera verde", cantidadProducto: 1, valorUnitario: 40000, valorProducto: 40000,
      totalVenta: 70000, valorServicios: 30000, comisionBarbero: 18000, comisionProductos: 5000,
      fecha: "2026-03-10", metodoPago: "nequi", barbero: tomas, liquidado: "SI", costoIndividual: 18500,
    }),
    // Solo un vale, después del corte: queda pendiente.
    venta(5, { vales: 20000, fecha: "2026-03-12", barbero: tomas, metodoPago: null, valesComoTexto: true }),
    // Ulises: sin hoja de liquidaciones.
    venta(6, {
      cliente: "Cliente Tres Prueba", servicio: "barba", totalVenta: 15000, valorServicios: 15000,
      comisionBarbero: 9000, fecha: "2026-03-05", barbero: ulises, liquidado: "SI",
    }),
    // Después del corte: queda pendiente.
    venta(7, {
      cliente: "Cliente Uno Prueba", telefono: CELULAR_FICTICIO, servicio: "Corte VIP", totalVenta: 34000,
      valorServicios: 34000, comisionBarbero: 20400, fecha: "2026-03-20", metodoPago: "Bold Bre-B", barbero: tomas,
    }),
    // Producto vendido después del conteo de inventario.
    venta(8, {
      productos: "coca cola", cantidadProducto: 2, valorUnitario: 5000, valorProducto: 10000,
      totalVenta: 10000, valorServicios: 0, fecha: "2026-03-21", barbero: tomas,
    }),
    // Total escrito a mano que no cuadra con servicios + productos.
    venta(9, {
      servicio: "corte", totalVenta: 20000, valorServicios: 25000, comisionBarbero: 15000,
      fecha: "2026-03-21", barbero: tomas,
    }),
    // Comisión que no es el 60 %. Anterior al corte pero sin marcar como liquidada.
    venta(10, {
      servicio: "corte", totalVenta: 25000, valorServicios: 25000, comisionBarbero: 12000,
      fecha: "2026-03-03", barbero: tomas,
    }),
    // Fila vacía.
    venta(11, { item: null, aplicaComision: null, metodoPago: null, totalVenta: null, valorServicios: null, valorProducto: null, comisionBarbero: null }),
    // Método de pago desconocido.
    venta(12, {
      servicio: "corte", totalVenta: 25000, valorServicios: 25000, comisionBarbero: 15000,
      fecha: "2026-03-22", metodoPago: "consignación", barbero: ulises,
    }),
    // Víctor: una sola venta antigua.
    venta(13, {
      servicio: "corte", totalVenta: 20000, valorServicios: 20000, comisionBarbero: 12000,
      fecha: "2025-12-01", barbero: "Víctor Prueba",
    }),
    // Segunda fila del mismo cliente, día y barbero que la fila 3: posible agrupación.
    venta(14, {
      cliente: "Cliente Uno Prueba", telefono: CELULAR_FICTICIO, servicio: "barba", totalVenta: 15000,
      valorServicios: 15000, comisionBarbero: 9000, fecha: "2026-03-10", barbero: tomas, liquidado: "SI",
    }),
    // Vale anterior al corte: ya se descontó en el Excel.
    venta(15, { vales: 10000, fecha: "2026-03-04", barbero: tomas, metodoPago: null }),
  ];
  return {
    hojas: ["Ventas", "Liquidaciones_Tomas", "Control_Inventario", "Inventario_Inicial"],
    ventas,
    filasFueraDeTabla: 2,
    liquidaciones: [
      {
        hoja: "Liquidaciones_Tomas",
        barbero: "Tomas",
        filas: [
          liquidacion(2, { fecha: "2026-03-07", comisiones: 33000, pagado: 23000 }),
          liquidacion(3, { fecha: "2026-03-10", comisiones: 47000, arriendo: 50000, pagado: -3000 }),
          liquidacion(4, {}),
        ],
      },
    ],
    conteo: {
      hoja: "Control_Inventario",
      fecha: "2026-03-16",
      items: [
        { fila: 12, producto: "coca cola original", precio: 5000, cantidad: 10 },
        { fila: 13, producto: "cera verde", precio: 40000, cantidad: 3 },
        { fila: 14, producto: "coca zero", precio: 5000, cantidad: 0 },
      ],
    },
    compras: [
      { fila: 2, descripcion: "Cera Dry matte finish Verde Claro", fecha: "2026-01-10", cantidad: 2, costoUnitario: 18500, precioPublico: 35000 },
    ],
  };
}
