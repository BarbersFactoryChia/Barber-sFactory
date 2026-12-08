/**
 * Textos de fechas y cifras para las pantallas del panel. Funciones puras: reciben lo que manda la
 * base (fechas AAAA-MM-DD e instantes ISO) y devuelven el texto en hora de Bogotá.
 */
import { fechaNegocio, formatearFechaCorta, formatearHora, instanteBogota } from "@/lib/tiempo";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

/** "sáb 6 dic" de una fecha AAAA-MM-DD. */
export function fechaCorta(fecha: string): string {
  return formatearFechaCorta(instanteBogota(fecha, "12:00"));
}

/** "6 dic 2026" */
export function fechaConAnio(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${d} ${MESES_CORTOS[m! - 1]} ${a}`;
}

/** "6 de diciembre" (cumpleaños). */
export function diaYMes(dia: number, mes: number): string {
  return `${dia} de ${MESES[mes - 1]}`;
}

/** "dic 2026" de "2026-12". */
export function mesCorto(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES_CORTOS[m! - 1]} ${a}`;
}

/** "sáb 6 dic" de un instante ISO, en el día de Bogotá. */
export function diaDe(instante: string): string {
  return fechaCorta(fechaNegocio(new Date(instante)));
}

/** "3:30 p. m." de un instante ISO. */
export function horaDe(instante: string): string {
  return formatearHora(new Date(instante));
}

/** Suma días a una fecha AAAA-MM-DD (en UTC, sin que el horario cambie el día). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Primer día del mes de una fecha. */
export function inicioDeMes(fecha: string): string {
  return `${fecha.slice(0, 7)}-01`;
}

/** Último día del mes de una fecha. */
export function finDeMes(fecha: string): string {
  const [a, m] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a!, m!, 0)).toISOString().slice(0, 10);
}

/** "hace 3 días", "ayer", "hoy". */
export function haceDias(dias: number): string {
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 60) return `hace ${dias} días`;
  const meses = Math.round(dias / 30);
  return meses < 12 ? `hace ${meses} meses` : `hace ${Math.floor(dias / 365)} ${Math.floor(dias / 365) === 1 ? "año" : "años"}`;
}

/** Variación porcentual redondeada; null si no hay base para comparar. */
export function variacion(actual: number, antes: number): number | null {
  if (antes <= 0) return null;
  return Math.round(((actual - antes) / antes) * 100);
}

/** "$ 1,2 M", "$ 350 mil", "$ 900": para los ejes de los gráficos, donde no cabe la cifra completa. */
export function compacto(valor: number, formato: "pesos" | "numero" = "pesos"): string {
  const signo = formato === "pesos" ? "$ " : "";
  if (valor >= 1_000_000) return `${signo}${(valor / 1_000_000).toFixed(valor >= 10_000_000 ? 0 : 1).replace(".", ",")} M`;
  if (valor >= 10_000) return `${signo}${Math.round(valor / 1000)} mil`;
  return formato === "pesos" ? `$ ${valor.toLocaleString("es-CO")}` : valor.toLocaleString("es-CO");
}

/** Tope del eje redondeado hacia arriba a una cifra limpia (1, 2, 2,5 o 5 por potencia de 10). */
export function topeLimpio(maximo: number): number {
  if (maximo <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const paso of [1, 2, 2.5, 5, 10]) if (paso * potencia >= maximo) return paso * potencia;
  return 10 * potencia;
}
