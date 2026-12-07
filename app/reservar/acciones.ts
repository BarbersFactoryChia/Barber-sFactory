"use server";
/**
 * Acciones de la reserva pública. Cualquiera puede llamarlas (son peticiones POST), así que todo
 * lo que llega se valida aquí y otra vez en la base, que además limita los intentos por IP y por
 * teléfono.
 */
import { esquemaMover, esquemaReserva, esquemaToken } from "@/lib/reserva/entradas";
import { cancelarCita, crearCita, moverCita } from "@/lib/reserva/servidor";
import type { RespuestaCancelar, RespuestaCita } from "@/lib/reserva/tipos";

export async function reservar(datos: unknown): Promise<RespuestaCita> {
  const entrada = esquemaReserva.safeParse(datos);
  if (!entrada.success) return { ok: false, error: "datos_invalidos" };
  return crearCita(entrada.data);
}

export async function cancelar(token: unknown): Promise<RespuestaCancelar> {
  const t = esquemaToken.safeParse(token);
  if (!t.success) return { ok: false, error: "no_encontrada" };
  return cancelarCita(t.data);
}

export async function mover(datos: unknown): Promise<RespuestaCita> {
  const entrada = esquemaMover.safeParse(datos);
  if (!entrada.success) return { ok: false, error: "datos_invalidos" };
  return moverCita(entrada.data);
}
