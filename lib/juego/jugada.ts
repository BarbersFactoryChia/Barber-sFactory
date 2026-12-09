/**
 * La jugada del corte del mes: los trazos del dedo, guardados mientras se juega. El navegador corta
 * con estos mismos puntos y el servidor los repite sobre una cabeza nueva para sacar el puntaje él
 * mismo, así nadie entra al ranking mandando un número inventado.
 *
 * Cada trazo es la herramienta, la guarda y sus puntos en una sola lista de enteros:
 * [ms desde el primer toque, x en décimas, y en décimas, ms, x, y, ...].
 */
import { LIENZO, nuevaCabeza, pasar, puntuar, tramo, type Corte, type Desglose, type Estado, type Guarda, type Herramienta, type Pedido, type Punto } from "./modelo";

export const HERRAMIENTAS: readonly Herramienta[] = ["maquina", "tijera", "navaja", "cera"];

export type Trazo = { h: number; g: number; p: number[] };
export type Jugada = { fin: number; trazos: Trazo[] };

/** Topes de una jugada: de sobra para 90 segundos de juego, y el servidor la repite en pocos ms. */
export const LIMITE_JUGADA = { trazos: 600, puntos: 9000 } as const;
/** Un punto nuevo solo se guarda si el dedo se movió al menos esto desde el anterior. */
export const DISTANCIA_MINIMA = 1.5;

/** Las coordenadas se guardan en décimas: el navegador corta con el punto ya redondeado. */
export const redondear = (p: Punto): Punto => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });

/** Arma la jugada mientras se juega y corta con los mismos puntos que guarda. */
export class Grabadora {
  private trazos: Trazo[] = [];
  private actual: { h: Herramienta; g: Guarda; ultimo: Punto } | null = null;
  private puntos = 0;
  private ultimoMs = 0;
  private readonly limiteMs: number;

  constructor(private readonly e: Estado) {
    this.limiteMs = e.pedido.duracion * 1000;
  }

  get llena(): boolean {
    return this.puntos >= LIMITE_JUGADA.puntos || this.trazos.length >= LIMITE_JUGADA.trazos;
  }

  /** Milisegundos enteros, sin retroceder ni pasarse del final de la partida. */
  private reloj(ms: number): number | null {
    const t = Math.max(this.ultimoMs, Math.round(ms));
    if (t > this.limiteMs) return null;
    this.ultimoMs = t;
    return t;
  }

  bajar(h: Herramienta, g: Guarda, punto: Punto, ms: number): Corte[] {
    const t = this.llena ? null : this.reloj(ms);
    if (t === null) return [];
    const p = redondear(punto);
    this.actual = { h, g, ultimo: p };
    this.trazos.push({ h: HERRAMIENTAS.indexOf(h), g, p: [t, Math.round(p.x * 10), Math.round(p.y * 10)] });
    this.puntos++;
    return pasar(this.e, h, p, g);
  }

  mover(punto: Punto, ms: number): Corte[] {
    const a = this.actual;
    if (!a || this.llena) return [];
    const p = redondear(punto);
    if (Math.hypot(p.x - a.ultimo.x, p.y - a.ultimo.y) < DISTANCIA_MINIMA) return [];
    const t = this.reloj(ms);
    if (t === null) return [];
    this.trazos.at(-1)!.p.push(t, Math.round(p.x * 10), Math.round(p.y * 10));
    this.puntos++;
    const cortes = tramo(this.e, a.h, a.g, a.ultimo, p);
    a.ultimo = p;
    return cortes;
  }

  subir(): void {
    this.actual = null;
  }

  /** La jugada para mandar al servidor; `finMs` es cuando se tocó Listo o se acabó el tiempo. */
  jugada(finMs: number): Jugada {
    const fin = Math.min(this.limiteMs, Math.max(this.ultimoMs, Math.round(finMs)));
    return { fin, trazos: this.trazos.map((t) => ({ ...t, p: [...t.p] })) };
  }
}

/**
 * Repite la jugada sobre una cabeza nueva y devuelve el puntaje, o null si la jugada no es posible
 * (tiempos que retroceden, puntos fuera del lienzo, más de lo que cabe en la partida).
 */
export function reproducir(pedido: Pedido, j: Jugada): Desglose | null {
  const limiteMs = pedido.duracion * 1000;
  if (!Number.isInteger(j.fin) || j.fin < 0 || j.fin > limiteMs) return null;
  if (j.trazos.length > LIMITE_JUGADA.trazos) return null;
  let total = 0;
  let previo = 0;
  const e = nuevaCabeza(pedido);
  for (const t of j.trazos) {
    const h = HERRAMIENTAS[t.h];
    const g = t.g as Guarda;
    if (!h || ![0, 1, 2, 3].includes(t.g) || t.p.length < 3 || t.p.length % 3 !== 0) return null;
    total += t.p.length / 3;
    if (total > LIMITE_JUGADA.puntos) return null;
    let ultimo: Punto | null = null;
    for (let k = 0; k < t.p.length; k += 3) {
      const ms = t.p[k]!;
      const x = t.p[k + 1]!;
      const y = t.p[k + 2]!;
      if (!Number.isInteger(ms) || !Number.isInteger(x) || !Number.isInteger(y) || ms < previo || ms > j.fin) return null;
      if (x < 0 || y < 0 || x > LIENZO.ancho * 10 || y > LIENZO.alto * 10) return null;
      previo = ms;
      const p = { x: x / 10, y: y / 10 };
      // El primer punto del trazo es un tramo de largo cero: corta solo ahí, como pasar().
      tramo(e, h, g, ultimo ?? p, p, false);
      ultimo = p;
    }
  }
  return puntuar(e, pedido.duracion - j.fin / 1000);
}
