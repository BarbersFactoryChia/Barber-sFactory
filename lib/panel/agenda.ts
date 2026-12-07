/**
 * Cálculos de la agenda del panel: el tramo del día que se dibuja, la posición de cada cita y los
 * textos de estado y del recordatorio por WhatsApp. Funciones puras, sin datos de la base.
 */
import { marca } from "@/config/brand";
import { formatearPesos } from "@/lib/dinero";
import { fechaNegocio, formatearFechaLarga, formatearHora, instanteBogota, partesEnBogota } from "@/lib/tiempo";
import type { BarberoAgenda, CitaPanel, EstadoCita } from "./tipos";

/** Minutos desde la medianoche de Bogotá. */
export function minutoDelDia(instante: string | Date): number {
  const p = partesEnBogota(typeof instante === "string" ? new Date(instante) : instante);
  return p.hora * 60 + p.minuto;
}

const aMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Tramo del día a dibujar, en minutos, redondeado a horas enteras: el horario de los barberos y
 * cualquier cita o bloqueo que quede por fuera. Sin horario ni citas, de 9:00 a 19:00.
 */
export function tramoDelDia(barberos: readonly BarberoAgenda[], fecha: string): { desde: number; hasta: number } {
  const inicioDia = instanteBogota(fecha, "00:00").getTime();
  const finDia = inicioDia + 86_400_000;
  const desdes: number[] = [];
  const hastas: number[] = [];
  for (const b of barberos) {
    for (const h of b.horario) {
      desdes.push(aMinutos(h.inicio));
      hastas.push(aMinutos(h.fin));
    }
    for (const x of [...b.citas, ...b.bloqueos]) {
      const i = Math.max(new Date(x.inicio).getTime(), inicioDia);
      const f = Math.min(new Date(x.fin).getTime(), finDia);
      desdes.push(Math.floor((i - inicioDia) / 60_000));
      hastas.push(Math.ceil((f - inicioDia) / 60_000));
    }
  }
  if (desdes.length === 0) return { desde: 9 * 60, hasta: 19 * 60 };
  return {
    desde: Math.floor(Math.min(...desdes) / 60) * 60,
    hasta: Math.min(24 * 60, Math.ceil(Math.max(...hastas) / 60) * 60),
  };
}

/** Parte visible de un tramo [inicio, fin) dentro del día, en minutos desde la medianoche. */
export function tramoEnElDia(inicio: string, fin: string, fecha: string): { desde: number; hasta: number } {
  const inicioDia = instanteBogota(fecha, "00:00").getTime();
  const i = Math.max(new Date(inicio).getTime(), inicioDia);
  const f = Math.min(new Date(fin).getTime(), inicioDia + 86_400_000);
  return { desde: (i - inicioDia) / 60_000, hasta: (f - inicioDia) / 60_000 };
}

/** Suma días a una fecha AAAA-MM-DD. */
export function sumarDias(fecha: string, dias: number): string {
  return fechaNegocio(new Date(instanteBogota(fecha, "12:00").getTime() + dias * 86_400_000));
}

export const NOMBRE_ESTADO: Record<EstadoCita, string> = {
  reservada: "Reservada",
  en_curso: "En curso",
  completada: "Cobrada",
  cancelada: "Cancelada",
  no_llego: "No llegó",
};

/** "Andrés" de "Andrés Felipe Rojas": para saludar sin sonar a formulario. */
function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? "";
}

/** Recordatorio para enviar por WhatsApp desde el celular del barbero (nada se envía solo). */
export function mensajeRecordatorio(cita: CitaPanel, barbero: string): string {
  const d = new Date(cita.inicio);
  const saludo = cita.cliente ? `Hola, ${primerNombre(cita.cliente.nombre)}.` : "Hola.";
  const servicios = cita.servicios.map((s) => s.nombre).join(" + ");
  return [
    `${saludo} Te recordamos tu cita en ${marca.nombre}: ${formatearFechaLarga(d)} a las ${formatearHora(d)}, con ${barbero}.`,
    servicios ? `${servicios} · ${formatearPesos(cita.total)}` : "",
    `${marca.direccion}, ${marca.ciudad.split(",")[0]}.`,
    "Si no puedes venir, avísanos por aquí.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function enlaceRecordatorio(cita: CitaPanel, barbero: string): string | null {
  if (!cita.cliente?.whatsapp) return null;
  return `https://wa.me/${cita.cliente.whatsapp}?text=${encodeURIComponent(mensajeRecordatorio(cita, barbero))}`;
}
