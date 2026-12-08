/**
 * Mensajes de las campañas que el dueño envía a mano por WhatsApp (nunca envíos masivos). Solo se
 * arman para clientes con autorización de datos y celular válido: la base ya los filtra.
 */
import { marca } from "@/config/brand";

/** Primer nombre con mayúscula inicial: «Andrés» de «ANDRÉS FELIPE». */
export function primerNombre(nombre: string): string {
  const n = nombre.trim().split(/\s+/)[0] ?? "";
  return n.charAt(0).toLocaleUpperCase("es-CO") + n.slice(1).toLocaleLowerCase("es-CO");
}

export function mensajeCumpleanos(nombre: string, enDias: number): string {
  const saludo = enDias === 0 ? `¡Feliz cumpleaños, ${primerNombre(nombre)}!` : `¡Hola, ${primerNombre(nombre)}! Se acerca tu cumpleaños.`;
  return `${saludo} De parte de todo el equipo de ${marca.nombre}, que lo celebres en grande. Si quieres llegar renovado, reserva tu cita aquí: ${marca.sitio}/reservar`;
}

export function mensajeNoVuelve(nombre: string): string {
  return `¡Hola, ${primerNombre(nombre)}! Hace rato no te vemos por ${marca.nombre}. Cuando quieras tu próximo corte, aparta tu hora aquí: ${marca.sitio}/reservar`;
}
