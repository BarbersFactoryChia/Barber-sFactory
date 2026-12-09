/**
 * Lo que devuelven las funciones panel_* de la base (supabase/migrations/20261208100000_panel.sql).
 * Del celular de un cliente el panel solo recibe los últimos 4 dígitos, y el número completo solo
 * en el enlace de WhatsApp de las citas de la propia agenda.
 */

export type Id = string;

export type Yo = {
  id: Id;
  nombre: string;
  usuario: string;
  debeCambiarContrasena: boolean;
  dueno: boolean;
  barbero: { id: Id; nombre: string } | null;
  negocio: { id: Id; nombre: string };
};

export type EstadoCita = "reservada" | "en_curso" | "completada" | "cancelada" | "no_llego";

export type ServicioCita = { id: Id; nombre: string; precio: number };

export type CitaPanel = {
  id: Id;
  barberoId: Id;
  inicio: string;
  fin: string;
  duracionMin: number;
  estado: EstadoCita;
  origen: string;
  notas: string | null;
  servicios: ServicioCita[];
  total: number;
  cliente: { id: Id; nombre: string; telefonoFinal: string | null; whatsapp: string | null } | null;
  venta: { numero: number; total: number; estado: string } | null;
};

export type Bloqueo = { id: Id; inicio: string; fin: string; motivo: string; todoElNegocio: boolean };

export type BarberoAgenda = {
  id: Id;
  nombre: string;
  horario: { inicio: string; fin: string }[];
  bloqueos: Bloqueo[];
  citas: CitaPanel[];
};

export type Agenda = { fecha: string; hoy: string; ahora: string; barberos: BarberoAgenda[] };

export type HoraPanel = { inicio: string; hora: string; duracionMin: number; precio: number };
export type HorasPanel = { fecha: string; barberoId: Id; horas: HoraPanel[] };

export type Autorizacion = "pendiente" | "otorgada" | "denegada" | "revocada";

export type ClienteBuscado = {
  id: Id;
  nombre: string;
  telefonoFinal: string | null;
  ultimaVisita: string | null;
  autorizacion: Autorizacion;
};

export type ClienteCobro = { id: Id; nombre: string; telefonoFinal: string | null; autorizacion: Autorizacion };

export type ServicioCatalogo = { id: Id; nombre: string; precio: number; duracionMin: number };
export type ProductoCatalogo = { id: Id; nombre: string; precio: number };
export type MetodoPago = { id: Id; nombre: string; esEfectivo: boolean };

export type PreparacionCobro = {
  fecha: string;
  barbero: { id: Id; nombre: string } | null;
  /** Solo para el dueño: a nombre de qué barbero se cobra. */
  barberos: { id: Id; nombre: string }[];
  cliente: ClienteCobro | null;
  cita: {
    id: Id;
    inicio: string;
    estado: EstadoCita;
    servicios: { id: Id; precio: number }[];
    venta: { numero: number; total: number } | null;
  } | null;
  servicios: ServicioCatalogo[];
  productos: ProductoCatalogo[];
  metodos: MetodoPago[];
  cajaAbierta: boolean;
};

export type LineaCobro =
  | { tipo: "servicio"; servicioId: Id; precio: number; motivoPrecio?: string }
  | { tipo: "producto"; productoId: Id; cantidad: number; precio: number; motivoPrecio?: string };

export type PedidoCobro = {
  citaId?: Id;
  barberoId?: Id;
  clienteId?: Id;
  lineas: LineaCobro[];
  propina?: { monto: number; metodoPagoId: Id };
  pagos: { metodoPagoId: Id; monto: number }[];
  vale?: { monto: number };
};

export type VentaCobrada = {
  id: Id;
  numero: number;
  total: number;
  propina: number;
  pagado: number;
  efectivo: number;
  vale: number;
};

export type Franja = { dia: number; inicio: string; fin: string };
/** whatsapp: 10 dígitos, o null si el barbero no lo dejó. */
export type HorarioBarbero = {
  id: Id;
  nombre: string;
  slug: string;
  aceptaReservas: boolean;
  whatsapp: string | null;
  franjas: Franja[];
};

export type UsuarioEquipo = {
  id: Id;
  nombre: string;
  usuario: string;
  activo: boolean;
  debeCambiarContrasena: boolean;
  dueno: boolean;
  barbero: { id: Id; nombre: string } | null;
  soyYo: boolean;
};
export type Equipo = { usuarios: UsuarioEquipo[]; barberosSinUsuario: { id: Id; nombre: string }[] };

/** Servicios en el panel del dueño. Precio y duración en null: los generales. */
export type ServicioPanel = {
  id: Id;
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracionMin: number;
  enReservas: boolean;
  soloEnTemporada: boolean;
  activo: boolean;
  /** Solo los barberos con algo distinto del general. */
  barberos: { barberoId: Id; hace: boolean; precio: number | null; duracionMin: number | null }[];
};
export type TemporadaPanel = {
  id: Id;
  nombre: string;
  desde: string;
  hasta: string;
  /** Solo los servicios que cambian en la temporada. */
  servicios: { servicioId: Id; precio: number | null; disponible: boolean }[];
};
export type CatalogoPanel = {
  hoy: string;
  barberos: { id: Id; nombre: string }[];
  servicios: ServicioPanel[];
  temporadas: TemporadaPanel[];
};

type Nombrado = { id: Id; nombre: string };

// --- Caja diaria (20261211100000_caja_ventas_clientes.sql) ----------------

export type TipoMovimiento = "ingreso" | "gasto" | "vale" | "retiro" | "pago_liquidacion";
export type MovimientoCaja = {
  id: Id;
  tipo: TipoMovimiento;
  monto: number;
  concepto: string | null;
  /** Null si no es de un barbero o si es de otro barbero (al barbero no se le muestra). */
  barbero: Nombrado | null;
  creadoEn: string;
  creadoPor: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
  esPagoLiquidacion: boolean;
  puedeAnular: boolean;
};
export type ResumenCaja = {
  base: number;
  ventasEfectivo: number;
  cobros: number;
  /** Propinas cobradas en efectivo que el barbero se llevó de la caja. */
  propinasEfectivo: number;
  ingresos: number;
  gastos: number;
  vales: number;
  retiros: number;
  liquidaciones: number;
  esperado: number;
  /** Lo cobrado por otros medios (QR Bold) mientras la caja estuvo abierta. */
  otrosMedios: { metodo: string; total: number }[];
};
export type CajaDetalle = {
  id: Id;
  fecha: string;
  estado: "abierta" | "cerrada";
  abiertaEn: string;
  abiertaPor: string | null;
  cerradaEn: string | null;
  cerradaPor: string | null;
  esperado: number | null;
  contado: number | null;
  diferencia: number | null;
  observaciones: string | null;
  resumen: ResumenCaja;
  faltante: { barbero: string; monto: number } | null;
  movimientos: MovimientoCaja[];
};
export type CajaPasada = {
  id: Id;
  fecha: string;
  estado: "cerrada";
  base: number;
  esperado: number | null;
  contado: number | null;
  diferencia: number | null;
  cerradaPor: string | null;
};
export type PantallaCaja = {
  hoy: string;
  dueno: boolean;
  caja: CajaDetalle | null;
  barberos: Nombrado[];
  /** Solo el dueño: las últimas cajas cerradas. */
  historial: CajaPasada[];
};
export type CierreCaja = { esperado: number; contado: number; diferencia: number };

// --- Ventas del día -------------------------------------------------------

export type VentaDelDia = {
  id: Id;
  numero: number;
  cobradaEn: string | null;
  estado: "cobrada" | "anulada";
  origen: string;
  motivoAnulacion: string | null;
  barbero: Nombrado;
  cliente: { id: Id; nombre: string; telefonoFinal: string | null } | null;
  total: number;
  comision: number;
  propina: number;
  lineas: { descripcion: string; cantidad: number; subtotal: number; tipo: "servicio" | "producto"; precioCambiado: boolean }[];
  pagos: { metodo: string; monto: number }[];
  liquidada: boolean;
  puedeAnular: boolean;
};
export type VentasDelDia = {
  fecha: string;
  hoy: string;
  dueno: boolean;
  barberoId: Id | null;
  barberos: Nombrado[];
  totales: { ventas: number; vendido: number; comisiones: number; propinas: number; utilidadBruta: number | null };
  ventas: VentaDelDia[];
};
export type VentaAnulada = { numero: number; efectivo: number; cajaCerrada: boolean };

// --- Clientes -------------------------------------------------------------

export type ClienteEnLista = {
  id: Id;
  nombre: string;
  /** Completo solo para el dueño. */
  telefono: string | null;
  telefonoFinal: string | null;
  telefonoValido: boolean;
  cumple: { dia: number; mes: number } | null;
  autorizacion: Autorizacion | null;
  visitas: number;
  ultimaVisita: string | null;
};
export type ListaClientes = {
  dueno: boolean;
  total: number;
  pagina: number;
  porPagina: number;
  duplicados: number | null;
  clientes: ClienteEnLista[];
};
export type FichaCliente = {
  dueno: boolean;
  cliente: {
    id: Id;
    nombre: string;
    telefono: string | null;
    telefonoFinal: string | null;
    telefonoValido: boolean;
    cumpleDia: number | null;
    cumpleMes: number | null;
    notas: string | null;
    origen: string | null;
    creadoEn: string;
    autorizacion: Autorizacion | null;
    autorizacionEn: string | null;
    fusionados: number;
  };
  resumen: {
    visitas: number;
    gastoTotal: number | null;
    ticketPromedio: number | null;
    primeraVisita: string | null;
    ultimaVisita: string | null;
    frecuenciaDias: number | null;
    diasSinVenir: number | null;
  };
  servicios: { nombre: string; veces: number }[];
  barberos: { nombre: string; visitas: number }[];
  visitas: { id: Id; fecha: string; numero: number; estado: string; total: number; barbero: string; detalle: string }[];
  citas: { id: Id; inicio: string; estado: EstadoCita; barbero: string }[];
  duplicados: { sugerenciaId: Id; motivo: string; otro: { id: Id; nombre: string; telefonoFinal: string | null } }[];
};
/** Si el cliente se fusionó con otro, la ficha manda a la del que quedó. */
export type RespuestaFicha = FichaCliente | { fusionadoEn: Id };

export type ClienteComparado = {
  id: Id;
  nombre: string;
  telefono: string | null;
  cumple: { dia: number; mes: number } | null;
  autorizacion: Autorizacion;
  origen: string | null;
  visitas: number;
  ultimaVisita: string | null;
  barberos: string | null;
};
export type Duplicados = {
  total: number;
  sugerencias: { id: Id; motivo: string; puntaje: number; a: ClienteComparado; b: ClienteComparado }[];
};

export type EstadoFidelidad =
  | { activa: false }
  | { activa: true; cada: number; premio: string; visitas: number; faltan: number; leToca: boolean; canjes: number };

// --- Inventario -----------------------------------------------------------

export type ProductoInventario = {
  id: Id;
  nombre: string;
  codigo: string | null;
  marca: string | null;
  referencia: string | null;
  color: string | null;
  presentacion: string | null;
  precio: number;
  precioBarbero: number | null;
  costo: number | null;
  comisionTipo: "ninguna" | "porcentaje" | "monto_fijo";
  comisionPct: number | null;
  comisionMonto: number | null;
  stock: number;
  stockMinimo: number;
  controlaInventario: boolean;
  activo: boolean;
  bajo: boolean;
  vendidos30: number;
};
export type TipoMovInventario = "entrada" | "ajuste" | "consumo_interno" | "salida_barbero" | "devolucion" | "venta";
export type MovimientoInventario = {
  id: Id;
  producto: string;
  tipo: TipoMovInventario;
  cantidad: number;
  costoUnitario: number | null;
  motivo: string | null;
  barbero: string | null;
  ocurridoEn: string;
  creadoPor: string | null;
  anulado: boolean;
  puedeAnular: boolean;
};
export type Inventario = {
  productos: ProductoInventario[];
  valorInventario: number;
  barberos: Nombrado[];
  movimientos: MovimientoInventario[];
};

// --- Cargos y liquidaciones ----------------------------------------------

export type TipoCargo = "vale" | "arriendo" | "producto" | "faltante" | "otro";
export type CargoPendiente = {
  id: Id;
  tipo: TipoCargo;
  fecha: string;
  monto: number;
  concepto: string | null;
  origen: string;
  barbero: Nombrado;
  puedeAnular: boolean;
};

export type Pendiente = {
  servicios: number;
  productos: number;
  vendido: number;
  ventas: number;
  propinas: number;
  cargos: number;
  arriendo: number;
  detalleCargos: { id: Id; tipo: TipoCargo; fecha: string; concepto: string | null; monto: number }[];
};
export type LineaLiquidada = {
  fecha: string;
  numero: number;
  descripcion: string;
  cantidad: number;
  subtotal: number;
  comision: number;
  tipo: "servicio" | "producto";
};
export type PendienteDetallado = Pendiente & {
  detalleVentas: LineaLiquidada[];
  detallePropinas: { fecha: string; monto: number }[];
};
export type EstadoLiquidacion = "borrador" | "aprobada" | "pagada" | "anulada";
export type LiquidacionEnLista = {
  id: Id;
  barbero: string;
  barberoId: Id;
  desde: string;
  hasta: string;
  estado: EstadoLiquidacion;
  neto: number;
  pagado: number;
};
export type PantallaLiquidaciones = {
  dueno: boolean;
  hoy: string;
  barberos: { id: Id; nombre: string; arriendo: number; sugerida: { desde: string; hasta: string }; pendiente: Pendiente }[];
  liquidaciones: LiquidacionEnLista[];
};
export type PreparacionLiquidacion = {
  barbero: { id: Id; nombre: string; arriendo: number; corte: string | null };
  desde: string;
  hasta: string;
  hoy: string;
  alDia: boolean;
  cruce: { desde: string; hasta: string; estado: EstadoLiquidacion } | null;
  pendiente: PendienteDetallado;
};
export type DetalleLiquidacion = {
  dueno: boolean;
  negocio: string;
  id: Id;
  barbero: Nombrado;
  desde: string;
  hasta: string;
  estado: EstadoLiquidacion;
  totales: { servicios: number; productos: number; propinas: number; aFavor: number; descuentos: number; neto: number };
  observaciones: string | null;
  creadaEn: string;
  aprobadaEn: string | null;
  aprobadaPor: string | null;
  pagadaEn: string | null;
  motivoAnulacion: string | null;
  conceptos: { tipo: string; descripcion: string; monto: number }[];
  ventas: LineaLiquidada[];
  pagos: { metodo: string; monto: number; pagadoEn: string }[];
  pagado: number;
  metodos: MetodoPago[];
  cajaAbierta: boolean;
};

// --- Reportes -------------------------------------------------------------

export type TotalesReporte = {
  ventas: number;
  vendido: number;
  servicios: number;
  productos: number;
  propinas: number;
  comisiones: number;
  utilidadBruta: number;
  costoProductos: number;
  productosSinCosto: number;
  ticketPromedio: number;
  diasConVentas: number;
};
export type Reporte = {
  hoy: string;
  desde: string;
  hasta: string;
  dias: number;
  totales: TotalesReporte;
  anterior: { desde: string; hasta: string; totales: TotalesReporte };
  mesAnterior: { desde: string; hasta: string; totales: TotalesReporte } | null;
  proyeccion: { vendido: number; utilidadBruta: number; diasDelMes: number } | null;
  porDia: { fecha: string; ventas: number; vendido: number; utilidad: number }[];
  porMes: { mes: string; dias: number; ventas: number; vendido: number; utilidad: number }[];
  porBarbero: { nombre: string; ventas: number; vendido: number; comision: number }[];
  porServicio: { nombre: string; veces: number; vendido: number }[];
  porMetodo: { metodo: string; total: number; pagos: number }[];
  porDiaSemana: { dia: number; ventas: number; vendido: number; promedio: number }[];
  clientes: { nuevos: number; recurrentes: number; ventasSinCliente: number };
  productos: { nombre: string; unidades: number; vendido: number }[];
  horas: { hora: number; ventas: number }[];
};

// --- Crecer: campañas y fidelización ------------------------------------

export type PantallaCrecer = {
  hoy: string;
  negocio: string;
  config: { fidelidadVisitas: number | null; fidelidadPremio: string | null; fidelidadDesde: string | null; diasSinVolver: number };
  cumpleanos: { id: Id; nombre: string; telefono: string; dia: number; mes: number; enDias: number; visitas: number; enviado: boolean }[];
  cumpleanosSinAutorizar: number;
  noVuelven: {
    id: Id;
    nombre: string;
    telefono: string;
    visitas: number;
    ultimaVisita: string;
    diasSinVenir: number;
    frecuenciaDias: number | null;
    enviado: boolean;
  }[];
  noVuelvenSinAutorizar: number;
  fidelidad: { id: Id; nombre: string; telefono: string | null; autorizacion: Autorizacion }[];
};

// --- Concurso del juego Modo barbero (página principal) -----------------

export type PuntajeConcurso = { id: Id; apodo: string; puntaje: number; estrellas: number; codigo: string; oculto: boolean; creadoEn: string };

/** Puntajes del corte del mes y los tres primeros del mes pasado (a quien se le entrega el corte gratis). */
export type PantallaConcurso = { mes: string; puntajes: PuntajeConcurso[]; anterior: { mes: string; puntajes: PuntajeConcurso[] } };

/** Resultado de una acción del panel. El mensaje de error ya está listo para mostrarse. */
export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string };
