/**
 * Fechas y horas del negocio. Zona America/Bogota: Colombia usa UTC−5 todo el año (sin horario de
 * verano desde 1993), así que la conversión entre hora local y un instante es fija. Las horas se
 * muestran en formato de 12 horas como se usa en Colombia: "3:30 p. m.".
 */

export const ZONA_NEGOCIO = "America/Bogota";
export const DESFASE_BOGOTA = "-05:00";

const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

const partesBogota = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_NEGOCIO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

type Partes = { anio: number; mes: number; dia: number; hora: number; minuto: number; diaSemana: number };

const DIA_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as const;

/** Año, mes, día, hora, minuto y día de la semana (0 = domingo) de un instante, en hora de Bogotá. */
export function partesEnBogota(instante: Date): Partes {
  const p = Object.fromEntries(partesBogota.formatToParts(instante).map((x) => [x.type, x.value]));
  return {
    anio: Number(p.year),
    mes: Number(p.month),
    dia: Number(p.day),
    hora: Number(p.hour),
    minuto: Number(p.minute),
    diaSemana: DIA_EN[p.weekday as keyof typeof DIA_EN],
  };
}

const dos = (n: number) => String(n).padStart(2, "0");

/** Fecha del negocio (AAAA-MM-DD) en la que cae un instante. Una venta a las 11:30 p. m. es de ese día en Bogotá. */
export function fechaNegocio(instante: Date): string {
  const p = partesEnBogota(instante);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}`;
}

/** Instante correspondiente a una fecha y hora locales de Bogotá ("2026-12-06", "15:30"). */
export function instanteBogota(fecha: string, hora: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) {
    throw new RangeError(`Fecha u hora con formato inválido: ${fecha} ${hora}`);
  }
  const d = new Date(`${fecha}T${hora}:00${DESFASE_BOGOTA}`);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Fecha u hora inválida: ${fecha} ${hora}`);
  return d;
}

/** "3:30 p. m." */
export function formatearHora(instante: Date): string {
  const { hora, minuto } = partesEnBogota(instante);
  const h12 = hora % 12 === 0 ? 12 : hora % 12;
  return `${h12}:${dos(minuto)} ${hora < 12 ? "a. m." : "p. m."}`;
}

/** "sáb 6 dic" */
export function formatearFechaCorta(instante: Date): string {
  const p = partesEnBogota(instante);
  return `${DIAS_CORTOS[p.diaSemana]} ${p.dia} ${MESES_CORTOS[p.mes - 1]}`;
}

/** "sábado 6 dic" */
export function formatearFechaLarga(instante: Date): string {
  const p = partesEnBogota(instante);
  return `${DIAS_LARGOS[p.diaSemana]} ${p.dia} ${MESES_CORTOS[p.mes - 1]}`;
}

/** Día de la semana (0 = domingo) de una fecha AAAA-MM-DD. */
export function diaSemanaDeFecha(fecha: string): number {
  return partesEnBogota(instanteBogota(fecha, "12:00")).diaSemana;
}
