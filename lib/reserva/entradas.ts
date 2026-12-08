/**
 * Validación de lo que manda el navegador a la reserva. Es la primera barrera (forma y tamaño);
 * la base de datos vuelve a validar todo y es la que decide.
 */
import { z } from "zod";
import { esCelularColombiano } from "@/lib/telefono";
import type { CampoFormulario } from "./tipos";

// Los ids de la base son uuid; z.guid acepta también los de los datos de prueba.
const servicios = z.array(z.guid()).min(1).max(5);
const slug = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const inicio = z.iso.datetime({ offset: true });
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Pedir horas libres: con servicios para una reserva nueva, o con el token para mover una cita. */
export const esquemaHoras = z.union([
  z.object({ servicios, barbero: slug.nullable(), fecha: fecha.optional() }).strict(),
  z.object({ token, barbero: slug.nullable(), fecha: fecha.optional() }).strict(),
]);
export type EntradaHoras = z.infer<typeof esquemaHoras>;

/** Pedir el tablero de horas libres: de todos los barberos o de uno, para un día o el primero con horas. */
export const esquemaTablero = z.object({ barbero: slug.nullable(), fecha: fecha.optional() }).strict();
export type EntradaTablero = z.infer<typeof esquemaTablero>;

export const esquemaReserva = z
  .object({
    servicios,
    barbero: slug.nullable(),
    inicio,
    nombre: z.string().max(200),
    telefono: z.string().max(40),
    autorizacion: z.boolean(),
    /** Campo trampa: invisible para las personas; si llega con algo, lo llenó un robot. */
    sitio: z.string().max(500),
  })
  .strict();
export type EntradaReserva = z.infer<typeof esquemaReserva>;

export const esquemaMover = z.object({ token, barbero: slug.nullable(), inicio }).strict();
export type EntradaMover = z.infer<typeof esquemaMover>;

export const esquemaToken = token;

/** Nombre como lo guarda la base: espacios simples y sin espacios en los bordes. */
export function limpiarNombre(nombre: string): string {
  return nombre.replace(/\s+/g, " ").trim();
}

/** Mismas reglas que la base: de 2 a 80 caracteres, sin caracteres de control y con alguna letra. */
export function nombreValido(nombre: string): boolean {
  const n = limpiarNombre(nombre);
  return n.length >= 2 && n.length <= 80 && !/\p{Cc}/u.test(n) && /\p{L}/u.test(n);
}

/** Primer campo con problema, en el orden del formulario, o null si todo está bien. */
export function campoConError(datos: Pick<EntradaReserva, "nombre" | "telefono" | "autorizacion">): CampoFormulario | null {
  if (!nombreValido(datos.nombre)) return "nombre";
  if (!esCelularColombiano(datos.telefono)) return "telefono";
  if (!datos.autorizacion) return "autorizacion";
  return null;
}
