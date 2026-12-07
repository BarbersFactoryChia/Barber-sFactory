/**
 * Teléfonos colombianos. El teléfono NO identifica a una persona (familias comparten número),
 * así que solo se normaliza y valida; nunca se usa para fusionar clientes.
 */

/** Deja solo los dígitos y quita el indicativo 57 si viene con él (12 dígitos). */
export function normalizarTelefono(texto: string | null | undefined): string {
  if (!texto) return "";
  let d = String(texto).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("57")) d = d.slice(2);
  return d;
}

/** Celular colombiano: 10 dígitos y empieza por 3. */
export function esCelularColombiano(texto: string | null | undefined): boolean {
  return /^3\d{9}$/.test(normalizarTelefono(texto));
}

/** "300 123 4567" para mostrar; si no es un celular válido, devuelve los dígitos tal cual. */
export function formatearTelefono(texto: string | null | undefined): string {
  const d = normalizarTelefono(texto);
  return /^3\d{9}$/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}

/** Últimos 4 dígitos: lo único del teléfono que ve un barbero al buscar clientes. */
export function ultimos4(texto: string | null | undefined): string {
  const d = normalizarTelefono(texto);
  return d.length >= 4 ? d.slice(-4) : "";
}

/** Enlace para abrir WhatsApp con un mensaje armado. Null si el número no es un celular válido. */
export function enlaceWhatsapp(texto: string | null | undefined, mensaje: string): string | null {
  const d = normalizarTelefono(texto);
  if (!/^3\d{9}$/.test(d)) return null;
  return `https://wa.me/57${d}?text=${encodeURIComponent(mensaje)}`;
}
