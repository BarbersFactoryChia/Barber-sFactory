/**
 * Puente entre la reserva pública y las funciones de la base (reserva_*). Solo corre en el
 * servidor: usa la llave secreta, que el navegador nunca ve.
 *
 * Reglas:
 *   - El navegador nunca recibe datos de clientes: las funciones de la base devuelven solo la cita.
 *   - En los registros solo van el nombre de la función y el código de error, nunca lo que se envió.
 *   - El token del enlace se entrega una sola vez, a quien reserva; la base guarda su hash.
 */
import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { claveSecretaSupabase } from "@/lib/env.servidor";
import { registrarFallo } from "@/lib/registro";
import { clienteAdmin } from "@/lib/supabase/admin";
import { normalizarTelefono } from "@/lib/telefono";
import { esToken, hashToken, huella, ipDesdeEncabezados, nuevoToken } from "./claves";
import {
  campoConError,
  limpiarNombre,
  type EntradaHoras,
  type EntradaMover,
  type EntradaReserva,
  type EntradaTablero,
} from "./entradas";
import { textoPolitica, VERSION_POLITICA } from "./politica";
import { normalizarFallo, type FalloCrudo } from "./respuestas";
import type {
  Catalogo,
  FalloReserva,
  RespuestaCancelar,
  RespuestaCita,
  RespuestaHoras,
  RespuestaTablero,
  ResumenCita,
} from "./tipos";

type FuncionReserva =
  | "reserva_catalogo"
  | "reserva_horas"
  | "reserva_tablero"
  | "reserva_crear"
  | "reserva_consultar"
  | "reserva_cancelar"
  | "reserva_mover";

const SIN_CONEXION: FalloReserva = { ok: false, error: "sin_conexion" };

async function llamar<T extends { ok: true }>(funcion: FuncionReserva, p: Record<string, unknown>): Promise<T | FalloReserva> {
  // Solo en desarrollo y si se pide: base en memoria con datos ficticios (lib/reserva/demo.ts).
  // La condición va escrita aquí tal cual para que el build de producción elimine la rama entera.
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    const { rpcDemo } = await import("./demo");
    const r = (await rpcDemo(funcion, p)) as T | FalloCrudo;
    return r.ok ? r : normalizarFallo(r);
  }
  try {
    const { data, error } = await clienteAdmin().rpc(funcion, { p });
    if (error) {
      // P0001 son mensajes propios de la base (configuración); los demás pueden traer datos en
      // el detalle, así que de ellos solo se registra el código.
      registrarFallo("reserva", `${funcion} ${error.code}`, error.code === "P0001" ? error.message : "");
      return SIN_CONEXION;
    }
    const r = data as T | FalloCrudo;
    return r.ok ? r : normalizarFallo(r);
  } catch (e) {
    registrarFallo("reserva", `${funcion} sin respuesta`, e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}

/** Las huellas usan la llave secreta como clave HMAC: sin ella no se pueden recalcular. */
function claveHuellas(): string {
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") return "clave-de-demostracion-local-no-secreta";
  return claveSecretaSupabase();
}

async function huellaIp(): Promise<string> {
  return huella(claveHuellas(), "ip", ipDesdeEncabezados(await headers()));
}

/** Servicios, barberos y reglas. Se pide una vez por petición aunque lo usen la página y sus metadatos. */
export const catalogo = cache(async (): Promise<Catalogo | FalloReserva> => llamar<Catalogo>("reserva_catalogo", {}));

export async function horasLibres(e: EntradaHoras): Promise<RespuestaHoras> {
  try {
    const comun = { ipHash: await huellaIp(), barbero: e.barbero, fecha: e.fecha ?? null };
    return "token" in e
      ? await llamar("reserva_horas", { ...comun, tokenHash: hashToken(e.token) })
      : await llamar("reserva_horas", { ...comun, servicios: e.servicios });
  } catch (e) {
    registrarFallo("reserva", "horas", e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}

/** Tablero de horas libres por barbero: la primera pantalla de la reserva. */
export async function tableroHoras(e: EntradaTablero): Promise<RespuestaTablero> {
  try {
    return await llamar("reserva_tablero", { ipHash: await huellaIp(), barbero: e.barbero, fecha: e.fecha ?? null });
  } catch (e) {
    registrarFallo("reserva", "tablero", e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}

export async function crearCita(e: EntradaReserva): Promise<RespuestaCita> {
  // El campo trampa lleno es de un robot: no se llama a la base.
  if (e.sitio.trim() !== "") return { ok: false, error: "datos_invalidos" };
  const campo = campoConError(e);
  if (campo) return { ok: false, error: "datos_invalidos", campo };

  try {
    const clave = claveHuellas();
    const telefono = normalizarTelefono(e.telefono);
    const token = nuevoToken();
    const r = await llamar<{ ok: true; cita: ResumenCita }>("reserva_crear", {
      ipHash: await huellaIp(),
      telefonoHash: huella(clave, "telefono", telefono),
      tokenHash: hashToken(token),
      servicios: e.servicios,
      barbero: e.barbero,
      inicio: e.inicio,
      nombre: limpiarNombre(e.nombre),
      telefono,
      politica: { version: VERSION_POLITICA, texto: textoPolitica() },
    });
    return r.ok ? { ok: true, cita: r.cita, enlace: `/cita/${token}` } : r;
  } catch (e) {
    registrarFallo("reserva", "crear", e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}

/** La cita de un enlace. Sin límite de intentos: solo lee, y el token no se puede adivinar. */
export async function consultarCita(token: string): Promise<RespuestaCancelar> {
  if (!esToken(token)) return { ok: false, error: "no_encontrada" };
  return llamar("reserva_consultar", { tokenHash: hashToken(token) });
}

export async function cancelarCita(token: string): Promise<RespuestaCancelar> {
  try {
    return await llamar("reserva_cancelar", { ipHash: await huellaIp(), tokenHash: hashToken(token) });
  } catch (e) {
    registrarFallo("reserva", "cancelar", e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}

/** Mueve la cita; el enlace anterior deja de servir y se entrega uno nuevo. */
export async function moverCita(e: EntradaMover): Promise<RespuestaCita> {
  try {
    const nuevo = nuevoToken();
    const r = await llamar<{ ok: true; cita: ResumenCita }>("reserva_mover", {
      ipHash: await huellaIp(),
      tokenHash: hashToken(e.token),
      nuevoTokenHash: hashToken(nuevo),
      barbero: e.barbero,
      inicio: e.inicio,
    });
    return r.ok ? { ok: true, cita: r.cita, enlace: `/cita/${nuevo}` } : r;
  } catch (e) {
    registrarFallo("reserva", "mover", e instanceof Error ? e.message : "");
    return SIN_CONEXION;
  }
}
