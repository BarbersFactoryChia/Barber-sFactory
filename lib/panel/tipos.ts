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

/** Resultado de una acción del panel. El mensaje de error ya está listo para mostrarse. */
export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string };
