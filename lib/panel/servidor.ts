/**
 * Puente entre el panel y las funciones panel_* de la base. Corre solo en el servidor, con la
 * sesión de quien entra (cookies): la base decide qué puede ver y hacer cada persona, así que
 * aquí no se repiten esas reglas.
 *
 * En los registros solo va el nombre de la función y el código de error, nunca lo que se envió.
 */
import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { registrarFallo } from "@/lib/registro";
import { clienteServidor } from "@/lib/supabase/servidor";
import type { Resultado, Yo } from "./tipos";

export type FuncionPanel =
  | "panel_yo"
  | "panel_agenda"
  | "panel_cita_accion"
  | "panel_horas"
  | "panel_cita_crear"
  | "panel_cita_mover"
  | "panel_bloqueo_crear"
  | "panel_bloqueo_quitar"
  | "panel_horarios"
  | "panel_horario_guardar"
  | "panel_clientes_buscar"
  | "panel_cliente_crear"
  | "panel_autorizacion"
  | "panel_cobro_preparar"
  | "panel_cobrar"
  | "panel_caja_abrir"
  | "panel_equipo"
  | "panel_servicios"
  | "panel_servicio_guardar"
  | "panel_temporada_guardar"
  | "panel_temporada_borrar"
  | "panel_caja"
  | "panel_caja_movimiento"
  | "panel_caja_anular"
  | "panel_caja_cerrar"
  | "panel_ventas"
  | "panel_venta_anular"
  | "panel_clientes"
  | "panel_cliente"
  | "panel_cliente_guardar"
  | "panel_duplicados"
  | "panel_fusionar"
  | "panel_descartar_duplicado"
  | "panel_inventario"
  | "panel_producto_guardar"
  | "panel_inventario_movimiento"
  | "panel_inventario_anular"
  | "panel_cargos"
  | "panel_cargo_crear"
  | "panel_cargo_anular"
  | "panel_liquidaciones"
  | "panel_liquidacion_preparar"
  | "panel_liquidacion_crear"
  | "panel_liquidacion"
  | "panel_liquidacion_aprobar"
  | "panel_liquidacion_descartar"
  | "panel_liquidacion_pagar"
  | "panel_liquidacion_anular"
  | "panel_reportes"
  | "panel_crecer"
  | "panel_campana_marcar"
  | "panel_crecer_config"
  | "panel_fidelidad"
  | "panel_fidelidad_canjear"
  | "panel_concurso"
  | "panel_concurso_config"
  | "panel_concurso_ocultar";

export type FalloPanel = { ok: false; error: string; tipo: "validacion" | "permiso" | "sesion" | "conexion" };
export type RespuestaPanel<T> = { ok: true; datos: T } | FalloPanel;

const SESION: FalloPanel = { ok: false, tipo: "sesion", error: "Tu sesión terminó. Vuelve a entrar." };
const CONEXION: FalloPanel = {
  ok: false,
  tipo: "conexion",
  error: "No se pudo completar. Revisa la conexión e intenta otra vez.",
};

type ErrorRpc = { code?: string; message?: string };

function traducir(funcion: FuncionPanel, e: ErrorRpc): FalloPanel {
  const mensaje = e.message ?? "";
  // P0001: mensajes escritos para quien usa el panel, sin datos de clientes.
  if (e.code === "P0001") return { ok: false, tipo: "validacion", error: mensaje };
  if (e.code === "42501") {
    // Sin sesión, Postgres responde que no hay permiso sobre la función; los demás son propios.
    if (/permission denied/i.test(mensaje)) return SESION;
    return { ok: false, tipo: "permiso", error: mensaje };
  }
  if (e.code?.startsWith("PGRST30")) return SESION; // JWT vencido o inválido
  registrarFallo("panel", `${funcion} ${e.code ?? "sin código"}`);
  return CONEXION;
}

/** Llama una función del panel con la sesión de quien hace la petición. */
export async function llamarPanel<T>(funcion: FuncionPanel, p: Record<string, unknown> = {}): Promise<RespuestaPanel<T>> {
  // panel_yo no recibe parámetros; las demás reciben un objeto p.
  const argumentos = funcion === "panel_yo" ? null : p;
  // Solo en desarrollo y si se pide: base en memoria con datos ficticios (lib/panel/demo.ts).
  // La condición va escrita aquí tal cual para que el build de producción elimine la rama entera.
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    const { rpcPanelDemo } = await import("./demo");
    const r = await rpcPanelDemo(funcion, argumentos);
    return "error" in r ? traducir(funcion, r.error) : { ok: true, datos: r.data as T };
  }
  try {
    const supabase = await clienteServidor();
    const { data, error } = argumentos === null ? await supabase.rpc(funcion) : await supabase.rpc(funcion, { p: argumentos });
    if (error) return traducir(funcion, error);
    return { ok: true, datos: data as T };
  } catch (e) {
    // Leer las cookies avisa a Next que la página depende de la petición: ese aviso no es un fallo.
    unstable_rethrow(e);
    registrarFallo("panel", `${funcion} sin respuesta`, e instanceof Error ? e.name : "");
    return CONEXION;
  }
}

/** Para las acciones: el resultado sin el tipo de fallo, que solo usan las páginas. */
export function aResultado<T>(r: RespuestaPanel<T>): Resultado<T> {
  return r.ok ? r : { ok: false, error: r.error };
}

/** Quién entró. Null si no hay sesión o el usuario está inactivo. Una sola consulta por petición. */
export const yo = cache(async (): Promise<Yo | null> => {
  const r = await llamarPanel<Yo | null>("panel_yo");
  if (r.ok) return r.datos;
  if (r.tipo === "conexion") throw new Error("El panel no pudo conectarse con la base de datos.");
  return null;
});

/** Usuario con acceso al panel; si no hay sesión o debe cambiar la contraseña, lo manda a hacerlo. */
export async function exigirUsuario(): Promise<Yo> {
  const u = await yo();
  if (!u) redirect("/entrar");
  if (u.debeCambiarContrasena) redirect("/panel/contrasena");
  return u;
}

export async function exigirDueno(): Promise<Yo> {
  const u = await exigirUsuario();
  if (!u.dueno) redirect("/panel");
  return u;
}

/** Datos de una página: si la sesión terminó vuelve a /entrar; los demás fallos se muestran. */
export async function datosPagina<T>(funcion: FuncionPanel, p: Record<string, unknown> = {}): Promise<Resultado<T>> {
  const r = await llamarPanel<T>(funcion, p);
  if (!r.ok && r.tipo === "sesion") redirect("/entrar");
  return aResultado(r);
}
