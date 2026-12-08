/**
 * Ficha firmada de una partida del concurso. El servidor la entrega al empezar a jugar y la pide al
 * guardar el puntaje: así un puntaje solo entra si hubo una partida de verdad, de una duración
 * posible, y cada partida cuenta una sola vez (la base guarda el sha256 de la ficha). Solo servidor.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Una partida dura 60 s; se acepta terminar antes, pero no en menos de esto. */
export const PARTIDA_MIN_MS = 15_000;
/** Tiempo para jugar y escribir el apodo. */
export const PARTIDA_MAX_MS = 20 * 60_000;

const FORMATO = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/;

function firma(clave: string, cuerpo: string): string {
  return createHmac("sha256", clave).update(`barbers-factory:partida:${cuerpo}`).digest("base64url");
}

export function nuevaPartida(clave: string, ahora = Date.now()): string {
  if (clave.length < 20) throw new RangeError("La clave de las partidas es demasiado corta.");
  const cuerpo = `${ahora.toString(36)}.${randomBytes(12).toString("base64url")}`;
  return `${cuerpo}.${firma(clave, cuerpo)}`;
}

export type EstadoPartida = "valida" | "invalida" | "vencida";

export function revisarPartida(clave: string, ficha: string, ahora = Date.now()): EstadoPartida {
  const m = FORMATO.exec(ficha);
  const [, inicio, nonce, firmada] = m ?? [];
  if (!inicio || !nonce || !firmada) return "invalida";
  const esperada = Buffer.from(firma(clave, `${inicio}.${nonce}`));
  const recibida = Buffer.from(firmada);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return "invalida";
  const transcurrido = ahora - parseInt(inicio, 36);
  if (transcurrido < PARTIDA_MIN_MS) return "invalida";
  if (transcurrido > PARTIDA_MAX_MS) return "vencida";
  return "valida";
}

export function hashPartida(ficha: string): string {
  return createHash("sha256").update(ficha).digest("hex");
}

/** Letras y cifras que no se confunden al dictarlas (sin I, L, O, 0 ni 1). */
const ALFABETO_RECLAMO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Código para reclamar el premio: lo ve solo quien jugó y el dueño en el panel. El apodo del
 * ranking es público; el código prueba que el puntaje es de quien lo muestra.
 */
export function codigoReclamo(): string {
  let codigo = "";
  for (let i = 0; i < 6; i++) codigo += ALFABETO_RECLAMO[randomInt(ALFABETO_RECLAMO.length)];
  return codigo;
}
