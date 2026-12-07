/**
 * Enlaces de gestión y huellas para los límites de intentos. Solo se usa en el servidor.
 *
 * - El enlace para cancelar o mover una cita lleva 256 bits al azar. La base guarda solo su hash
 *   (sha256), así que quien lea la base no puede armar el enlace.
 * - La IP y el teléfono no se guardan: a la base llega una huella HMAC con una clave del servidor,
 *   que sirve para contar intentos sin poder recuperar el dato original.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Token nuevo para el enlace de una cita: 32 bytes al azar en base64url (43 caracteres). */
export function nuevoToken(): string {
  return randomBytes(32).toString("base64url");
}

export function esToken(valor: unknown): valor is string {
  return typeof valor === "string" && FORMATO_TOKEN.test(valor);
}

/** Lo que guarda la base: sha256 del token, en hexadecimal. */
export function hashToken(token: string): string {
  if (!esToken(token)) throw new RangeError("El token de la cita no tiene el formato esperado.");
  return createHash("sha256").update(token).digest("hex");
}

/** Huella para los límites de intentos: HMAC-SHA256 en hexadecimal, separada por tipo de dato. */
export function huella(clave: string, tipo: "ip" | "telefono", valor: string): string {
  if (clave.length < 20) throw new RangeError("La clave de las huellas es demasiado corta.");
  return createHmac("sha256", clave).update(`barbers-factory:${tipo}:${valor}`).digest("hex");
}

/**
 * IP de quien hace la petición. En Cloudflare, cf-connecting-ip la pone el propio Cloudflare y el
 * navegador no la puede falsificar. Fuera de Cloudflare se usa x-real-ip o la última entrada de
 * x-forwarded-for (la que agregó el último proxy, no la que manda el navegador).
 */
export function ipDesdeEncabezados(encabezados: Headers): string {
  const cf = encabezados.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = encabezados.get("x-real-ip")?.trim();
  if (real) return real;
  const ultima = encabezados
    .get("x-forwarded-for")
    ?.split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .at(-1);
  return ultima ?? "sin-ip";
}
