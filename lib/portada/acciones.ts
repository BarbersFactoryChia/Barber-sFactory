"use server";
/**
 * Acciones del concurso «Modo barbero». Cualquiera puede llamarlas (son peticiones POST): lo que
 * llega se valida aquí y otra vez en la base, que además limita los intentos por IP. El puntaje no
 * se recibe: llega la jugada y el servidor la repite para sacarlo él mismo.
 */
import { z } from "zod";
import { LIMITE_JUGADA } from "@/lib/juego/jugada";
import { empezarPartida, guardarPuntaje } from "./servidor";
import type { RespuestaPuntaje } from "./tipos";

/** Ficha firmada de una partida del corte del mes. */
export async function empezar(): Promise<string> {
  return empezarPartida();
}

const entero = (max: number) => z.number().int().min(0).max(max);

/**
 * Los números de un trazo se revisan con un ciclo simple: con zod, número por número, una jugada
 * larga gastaba más CPU que repetirla (el worker tiene 10 ms). Los rangos finos (tiempo y lienzo)
 * los revisa reproducir().
 */
const puntos = z.custom<number[]>(
  (v) => Array.isArray(v) && v.length >= 3 && v.length <= LIMITE_JUGADA.puntos * 3 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 90_000),
);

const esquemaPuntaje = z.object({
  partida: z.string().max(120),
  apodo: z.string().max(40),
  jugada: z.object({
    fin: entero(90_000),
    trazos: z
      .array(z.object({ h: entero(3), g: entero(3), p: puntos }))
      .max(LIMITE_JUGADA.trazos)
      .refine((ts) => ts.reduce((n, t) => n + t.p.length, 0) <= LIMITE_JUGADA.puntos * 3),
  }),
});

export async function entrarAlRanking(datos: unknown): Promise<RespuestaPuntaje> {
  const e = esquemaPuntaje.safeParse(datos);
  if (!e.success) return { ok: false, error: "datos_invalidos" };
  return guardarPuntaje(e.data);
}
