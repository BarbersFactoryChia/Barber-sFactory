/**
 * Lo que intercambian la reserva pública y el servidor. Son las respuestas de las funciones de la
 * base (supabase/migrations/20261207100000_reserva_publica.sql): ninguna trae datos de clientes.
 */
import type { Pesos } from "@/lib/dinero";

export type Rango = { desde: number; hasta: number };

export type ServicioReservable = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: Rango;
  minutos: Rango;
};

export type BarberoReservable = {
  slug: string;
  nombre: string;
  fotoPublicId: string | null;
  /** Servicios que este barbero no hace en los días que se pueden reservar. */
  noHace: string[];
};

export type Catalogo = {
  ok: true;
  negocio: { nombre: string };
  hoy: string;
  reglas: { antelacionMin: number; diasMax: number; limiteCambiosMin: number; intervaloMin: number };
  servicios: ServicioReservable[];
  barberos: BarberoReservable[];
};

export type HoraLibre = { inicio: string; hora: string; precio: Pesos; duracionMin: number };
export type DiaReserva = { fecha: string; libre: boolean };
export type Disponibilidad = { fecha: string; dias: DiaReserva[]; horas: HoraLibre[] };

/** Una hora del tablero: cuántos minutos libres hay desde ahí (para saber qué servicios alcanzan). */
export type HoraTablero = { inicio: string; hora: string; hastaMin: number };
/** Precio y duración de un servicio con ese barbero ese día (cuenta la temporada). */
export type ServicioDelDia = { id: string; precio: Pesos; duracionMin: number };
export type BarberoTablero = {
  slug: string;
  nombre: string;
  horas: HoraTablero[];
  /** Su primera hora libre en un día posterior, si ese día no tiene o para seguir buscando. */
  proxima: string | null;
  servicios: ServicioDelDia[];
};
export type Tablero = { fecha: string; dias: DiaReserva[]; barberos: BarberoTablero[] };

export type ResumenCita = {
  inicio: string;
  fin: string;
  duracionMin: number;
  estado: "reservada" | "en_curso" | "completada" | "no_llego" | "cancelada";
  /** whatsapp: 57 + 10 dígitos, o null si el barbero no lo dejó. */
  barbero: { slug: string; nombre: string; whatsapp: string | null };
  servicios: { id: string; nombre: string; precio: Pesos; duracionMin: number }[];
  total: Pesos;
  cambiosHasta: string;
  puedeCambiar: boolean;
};

export type CodigoError =
  | "demasiados_intentos"
  | "datos_invalidos"
  | "servicio_no_disponible"
  | "barbero_no_disponible"
  | "hora_no_disponible"
  | "limite_citas"
  | "no_encontrada"
  | "fuera_de_plazo"
  | "sin_conexion";

export type CampoFormulario = "nombre" | "telefono" | "inicio" | "autorizacion";

export type FalloReserva = {
  ok: false;
  error: CodigoError;
  campo?: CampoFormulario;
  maximo?: number;
  /** Con hora_no_disponible: las horas que siguen libres ese día. */
  disponibilidad?: Disponibilidad;
  cita?: ResumenCita;
};

export type RespuestaHoras = ({ ok: true } & Disponibilidad) | FalloReserva;
export type RespuestaTablero = ({ ok: true } & Tablero) | FalloReserva;
/** La cita y el enlace para cancelarla o moverla (solo se entrega una vez, a quien reserva). */
export type RespuestaCita = { ok: true; cita: ResumenCita; enlace: string } | FalloReserva;
export type RespuestaCancelar = { ok: true; cita: ResumenCita } | FalloReserva;
