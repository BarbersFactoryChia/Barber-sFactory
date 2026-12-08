"use server";
/**
 * Acciones del concurso «Modo barbero». Cualquiera puede llamarlas (son peticiones POST): lo que
 * llega se valida aquí y otra vez en la base, que además limita los intentos por IP.
 */
import { z } from "zod";
import { pedidoPorId } from "@/lib/juego/modelo";
import { empezarPartida, guardarPuntaje } from "./servidor";
import type { RespuestaPuntaje } from "./tipos";

/** Ficha firmada de la partida que empieza. */
export async function empezar(): Promise<string> {
  return empezarPartida();
}

const esquemaPuntaje = z.object({
  partida: z.string().max(80),
  apodo: z.string().max(40),
  puntaje: z.number().int().min(0).max(1000),
  estrellas: z.number().int().min(0).max(3),
  pedido: z.string().max(30).refine((id) => pedidoPorId(id) !== undefined),
});

export async function entrarAlRanking(datos: unknown): Promise<RespuestaPuntaje> {
  const e = esquemaPuntaje.safeParse(datos);
  if (!e.success) return { ok: false, error: "datos_invalidos" };
  return guardarPuntaje(e.data);
}
