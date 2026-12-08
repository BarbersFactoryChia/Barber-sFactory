/**
 * Tablero de horas libres por barbero: la primera pantalla de la reserva. Es una lectura, por eso va
 * en una ruta y no en una acción de servidor (se pueden pedir varios días seguidos sin hacer fila).
 */
import { esquemaTablero } from "@/lib/reserva/entradas";
import { tableroHoras } from "@/lib/reserva/servidor";
import type { RespuestaTablero } from "@/lib/reserva/tipos";

const SIN_CACHE = { "Cache-Control": "no-store" };

function responder(cuerpo: RespuestaTablero, estado = 200) {
  return Response.json(cuerpo, { status: estado, headers: SIN_CACHE });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return responder({ ok: false, error: "datos_invalidos" }, 415);
  }
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return responder({ ok: false, error: "datos_invalidos" }, 400);
  }
  const entrada = esquemaTablero.safeParse(cuerpo);
  if (!entrada.success) return responder({ ok: false, error: "datos_invalidos" }, 400);

  const r = await tableroHoras(entrada.data);
  const estado = r.ok ? 200 : r.error === "demasiados_intentos" ? 429 : r.error === "sin_conexion" ? 503 : 200;
  return responder(r, estado);
}
