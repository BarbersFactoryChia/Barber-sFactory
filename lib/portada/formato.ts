/**
 * Textos de la portada armados con los datos de la base: días que abre, horario, precio de
 * entrada. Sin navegador ni base (se prueba en lib/portada/formato.test.ts).
 */
import type { Pesos } from "@/lib/dinero";
import type { ServicioReservable } from "@/lib/reserva/tipos";
import type { DiaHorario } from "./tipos";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;
const DIAS_LARGOS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const;
/** La semana como la cuenta la gente: de lunes a domingo. */
const ORDEN = [1, 2, 3, 4, 5, 6, 0] as const;

/** «lun–sáb», «mar–dom», «todos los días» o «lun, mié, vie». */
export function diasQueAbre(horario: readonly DiaHorario[]): string {
  const abre = new Set(horario.map((d) => d.dia));
  if (abre.size === 0) return "";
  if (abre.size === 7) return "todos los días";
  const orden = ORDEN.filter((d) => abre.has(d));
  // ¿Son seguidos en la semana (contando de lunes a domingo)?
  const posiciones = orden.map((d) => ORDEN.indexOf(d));
  const seguidos = posiciones.every((p, i) => i === 0 || p === posiciones[i - 1]! + 1);
  if (seguidos && orden.length >= 3) return `${DIAS[orden[0]!]}–${DIAS[orden.at(-1)!]}`;
  return orden.map((d) => DIAS[d]).join(", ");
}

/** «14:20» → «2:20 p. m.» */
export function hora12(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/** «14:20» → { cifra: «2:20», sufijo: «p. m.» }, para las pastillas de la cartelera. */
export function horaPartida(hhmm: string): { cifra: string; sufijo: string } {
  const [cifra = "", ...resto] = hora12(hhmm).split(" ");
  return { cifra, sufijo: resto.join(" ") };
}

/** El horario de lunes a domingo, con los días cerrados. */
export function semana(horario: readonly DiaHorario[]): { dia: string; horas: string | null }[] {
  return ORDEN.map((d) => {
    const h = horario.find((x) => x.dia === d);
    return { dia: DIAS_LARGOS[d], horas: h ? `${hora12(h.abre)} – ${hora12(h.cierra)}` : null };
  });
}

/**
 * El precio que se anuncia en la portada: el del corte, que es lo que busca quien llega. Si el
 * catálogo no tiene un servicio llamado «Corte», el más barato, y se dice que es de los servicios.
 */
export function precioEntrada(servicios: readonly ServicioReservable[]): { etiqueta: string; desde: Pesos } | null {
  if (servicios.length === 0) return null;
  const normal = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const corte =
    servicios.find((x) => normal(x.nombre) === "corte") ??
    servicios.find((x) => normal(x.nombre).startsWith("corte") && !/nin[oa]|infantil/.test(normal(x.nombre)));
  if (corte) return { etiqueta: "Corte desde", desde: corte.precio.desde };
  return { etiqueta: "Servicios desde", desde: Math.min(...servicios.map((x) => x.precio.desde)) as Pesos };
}

/** Duración en texto: «30 min», «1 h», «1 h 15 min», o el rango si cambia por barbero. */
export function minutos(desde: number, hasta: number): string {
  const uno = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);
  return desde === hasta ? uno(desde) : `${uno(desde)} a ${uno(hasta)}`;
}

/** «90 min» → «1 h 30 min»; para las reglas de la reserva en las preguntas. */
export function antelacion(min: number): string {
  if (min < 60) return `${min} minutos`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return `${h} ${h === 1 ? "hora" : "horas"}${resto ? ` y ${resto} minutos` : ""}`;
}
