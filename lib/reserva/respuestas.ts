/**
 * Forma de los errores que devuelve la base. Con hora_no_disponible, la base pone la fecha, los
 * días y las horas que siguen libres junto al error; aquí se agrupan en `disponibilidad`.
 */
import type { Disponibilidad, FalloReserva } from "./tipos";

export type FalloCrudo = FalloReserva & Partial<Disponibilidad>;

export function normalizarFallo(f: FalloCrudo): FalloReserva {
  const { fecha, dias, horas, ...resto } = f;
  return fecha && dias && horas ? { ...resto, disponibilidad: { fecha, dias, horas } } : resto;
}
