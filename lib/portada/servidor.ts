/**
 * Puente entre la portada (/) y la base: horario, ranking del corte del mes y ganador del mes pasado,
 * y los puntajes del concurso. Solo corre en el servidor: usa la llave secreta, que el navegador
 * nunca ve. En los registros solo van el nombre de la función y el código de error, nunca un apodo.
 */
import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { claveSecretaSupabase } from "@/lib/env.servidor";
import { pedidoDelMes } from "@/lib/juego/cortes";
import { reproducir, type Jugada } from "@/lib/juego/jugada";
import { registrarFallo } from "@/lib/registro";
import { huella, ipDesdeEncabezados } from "@/lib/reserva/claves";
import { fechaNegocio } from "@/lib/tiempo";
import { clienteAdmin } from "@/lib/supabase/admin";
import { apodoConForma, apodoPermitido, limpiarApodo } from "./apodo";
import { codigoReclamo, hashPartida, nuevaPartida, revisarPartida } from "./partida";
import type { ErrorConcurso, Portada, RespuestaPortada, RespuestaPuntaje } from "./tipos";

type FuncionPortada = "sitio_portada" | "concurso_registrar";
type Crudo = { ok: true } | { ok: false; error: string };

async function llamar(funcion: FuncionPortada, p: Record<string, unknown>): Promise<unknown> {
  // Solo en desarrollo y si se pide: base en memoria con datos ficticios (lib/reserva/demo.ts).
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    const { rpcDemo } = await import("@/lib/reserva/demo");
    return rpcDemo(funcion, p);
  }
  try {
    const { data, error } = await clienteAdmin().rpc(funcion, { p });
    if (error) {
      registrarFallo("portada", `${funcion} ${error.code}`, error.code === "P0001" ? error.message : "");
      return null;
    }
    return data;
  } catch (e) {
    registrarFallo("portada", `${funcion} sin respuesta`, e instanceof Error ? e.message : "");
    return null;
  }
}

/** Las fichas de partida y las huellas usan la llave secreta como clave HMAC. */
function clave(): string {
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") return "clave-de-demostracion-local-no-secreta";
  return claveSecretaSupabase();
}

/** Horario, ranking y ganador del mes pasado. Se pide una vez por petición aunque lo usen la página y sus metadatos. */
export const portada = cache(async (): Promise<RespuestaPortada> => {
  const r = (await llamar("sitio_portada", {})) as Portada | null;
  return r?.ok ? r : { ok: false, error: "sin_conexion" };
});

/** El corte del mes de hoy, en la fecha de Colombia. */
const corteDelMes = () => pedidoDelMes(fechaNegocio(new Date()));

export function empezarPartida(): string {
  return nuevaPartida(clave(), corteDelMes().id);
}

export type EntradaPuntaje = { partida: string; apodo: string; jugada: Jugada };

export async function guardarPuntaje(e: EntradaPuntaje): Promise<RespuestaPuntaje> {
  const apodo = limpiarApodo(e.apodo);
  if (!apodoConForma(apodo)) return { ok: false, error: "datos_invalidos" };
  if (!apodoPermitido(apodo)) return { ok: false, error: "apodo_no_permitido" };
  try {
    const k = clave();
    const revision = revisarPartida(k, e.partida);
    if (revision.estado === "vencida") return { ok: false, error: "partida_vencida" };
    if (revision.estado !== "valida") return { ok: false, error: "partida_invalida" };
    const pedido = corteDelMes();
    if (revision.pedido !== pedido.id) return { ok: false, error: "corte_cambiado" };
    // La jugada no puede durar más que el tiempo real desde que se pidió la ficha.
    if (e.jugada.fin > revision.transcurrido) return { ok: false, error: "partida_invalida" };
    const desglose = reproducir(pedido, e.jugada);
    if (!desglose) return { ok: false, error: "partida_invalida" };
    const codigo = codigoReclamo();
    const r = (await llamar("concurso_registrar", {
      ipHash: huella(k, "ip", ipDesdeEncabezados(await headers())),
      partidaHash: hashPartida(e.partida),
      apodo,
      puntaje: desglose.total,
      estrellas: desglose.estrellas,
      pedido: pedido.id,
      codigo,
    })) as ({ ok: true; posicion: number | null } | Crudo) | null;
    if (!r) return { ok: false, error: "sin_conexion" };
    if (r.ok) return { ok: true, posicion: "posicion" in r ? r.posicion : null, codigo, puntaje: desglose.total };
    const conocidos: ErrorConcurso[] = ["datos_invalidos", "partida_usada", "demasiados_intentos"];
    return { ok: false, error: conocidos.includes(r.error as ErrorConcurso) ? (r.error as ErrorConcurso) : "sin_conexion" };
  } catch (x) {
    registrarFallo("portada", "puntaje", x instanceof Error ? x.message : "");
    return { ok: false, error: "sin_conexion" };
  }
}
