/**
 * Reserva pública en modo de demostración, SOLO en desarrollo (npm run dev:demo): las funciones
 * reserva_* corren en la base en memoria de lib/demo/base.ts, sin tocar la base real.
 *
 * En producción este archivo no existe: servidor.ts solo lo importa cuando NODE_ENV es
 * "development", y el build elimina esa rama.
 */
import "server-only";
import { baseDemo } from "@/lib/demo/base";
import { ID } from "@/tests/db/datos-ficticios";

const FUNCIONES = new Set([
  "reserva_catalogo",
  "reserva_horas",
  "reserva_tablero",
  "reserva_crear",
  "reserva_consultar",
  "reserva_cancelar",
  "reserva_mover",
  "sitio_portada",
  "concurso_registrar",
]);
const CON_NEGOCIO = new Set([
  "reserva_catalogo",
  "reserva_horas",
  "reserva_tablero",
  "reserva_crear",
  "sitio_portada",
  "concurso_registrar",
]);

export async function rpcDemo(funcion: string, p: Record<string, unknown>): Promise<unknown> {
  if (!FUNCIONES.has(funcion)) throw new Error(`Función desconocida: ${funcion}`);
  const db = await baseDemo();
  const datos = CON_NEGOCIO.has(funcion) ? { negocioId: ID.negocio, ...p } : p;
  const r = await db.query<{ r: unknown }>(`select public.${funcion}($1::jsonb) as r`, [JSON.stringify(datos)]);
  return r.rows[0]?.r;
}
