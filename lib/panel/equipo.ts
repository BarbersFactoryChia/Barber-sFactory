/**
 * Cuentas del panel: crear usuarios, restablecer y cambiar contraseñas, activar y desactivar.
 * Supabase Auth solo acepta estos cambios con la llave secreta, así que viven aquí, en el
 * servidor. Antes de tocar una cuenta ajena se pregunta a la base, con la sesión de quien lo
 * pide, si es el dueño y si esa cuenta es de su negocio.
 *
 * Las contraseñas nunca se registran ni se guardan: la temporal se le muestra una sola vez al
 * dueño para que se la entregue a la persona.
 */
import "server-only";
import { registrarFallo } from "@/lib/registro";
import { clienteAdmin } from "@/lib/supabase/admin";
import { llamarPanel, yo } from "./servidor";
import type { Equipo, Resultado, UsuarioEquipo } from "./tipos";
import { contrasenaTemporal, correoDeUsuario, esUsuarioValido, limpiarUsuario, problemaContrasena, slugDesdeNombre } from "./usuario";

const FALLO: Resultado<never> = { ok: false, error: "No se pudo completar. Intenta otra vez." };
// Una cuenta desactivada no puede entrar: Supabase la bloquea por unos cien años.
const BLOQUEO_INDEFINIDO = "876000h";

function enDemo(): boolean {
  return process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1";
}

/** El equipo visto por el dueño; falla si quien pide no lo es. */
async function equipoDelDueno(): Promise<Resultado<Equipo>> {
  const r = await llamarPanel<Equipo>("panel_equipo");
  return r.ok ? r : { ok: false, error: r.error };
}

async function cuentaAjena(usuarioId: string): Promise<Resultado<UsuarioEquipo>> {
  const equipo = await equipoDelDueno();
  if (!equipo.ok) return equipo;
  const u = equipo.datos.usuarios.find((x) => x.id === usuarioId);
  if (!u) return { ok: false, error: "Ese usuario ya no existe." };
  if (u.soyYo) return { ok: false, error: "Tu propia cuenta la cambias desde «Cambiar contraseña»." };
  return { ok: true, datos: u };
}

export type NuevoUsuario = {
  nombre: string;
  usuario: string;
  dueno: boolean;
  /** Barbero que ya existe sin usuario, uno nuevo con ese nombre, o ninguno (solo dueño). */
  barbero: { id: string } | { nuevo: true } | null;
};

export async function crearUsuario(n: NuevoUsuario): Promise<Resultado<{ usuario: string; contrasena: string }>> {
  const quien = await yo();
  const equipo = await equipoDelDueno();
  if (!equipo.ok || !quien) return equipo.ok ? FALLO : equipo;
  const nombre = n.nombre.trim().replace(/\s+/g, " ");
  const usuario = limpiarUsuario(n.usuario);
  if (nombre.length < 2 || nombre.length > 80) return { ok: false, error: "Escribe el nombre de la persona." };
  if (!esUsuarioValido(usuario)) {
    return { ok: false, error: "El usuario debe tener de 3 a 30 letras sin tildes, números, punto o guion." };
  }
  if (!n.dueno && !n.barbero) return { ok: false, error: "Elige al menos un rol: dueño o barbero." };
  const barbero = n.barbero === null ? null : "id" in n.barbero ? { id: n.barbero.id } : { nombre, slug: slugDesdeNombre(nombre) };
  const contrasena = contrasenaTemporal();
  const registro = { negocioId: quien.negocio.id, nombre, usuario, dueno: n.dueno, barbero };

  if (enDemo()) {
    const { comoServidorDemo } = await import("./demo");
    try {
      await comoServidorDemo(async (tx) => {
        const id = (await tx.query<{ id: string }>("insert into auth.users (id) values (gen_random_uuid()) returning id")).rows[0]!.id;
        await tx.query("select public.equipo_registrar($1::jsonb)", [JSON.stringify({ ...registro, usuarioId: id })]);
      });
      return { ok: true, datos: { usuario, contrasena } };
    } catch (e) {
      const error = e as { code?: string; message?: string };
      return error.code === "P0001" ? { ok: false, error: error.message ?? "" } : FALLO;
    }
  }

  const admin = clienteAdmin();
  const creado = await admin.auth.admin.createUser({ email: correoDeUsuario(usuario), password: contrasena, email_confirm: true });
  if (creado.error || !creado.data.user) {
    if (creado.error?.code === "email_exists") return { ok: false, error: "Ese usuario ya existe: elige otro." };
    registrarFallo("equipo", `crear ${creado.error?.code ?? "sin usuario"}`);
    return FALLO;
  }
  const id = creado.data.user.id;
  const r = await admin.rpc("equipo_registrar", { p: { ...registro, usuarioId: id } });
  if (r.error) {
    // Sin registro en el negocio la cuenta no sirve: se borra para poder intentarlo otra vez.
    await admin.auth.admin.deleteUser(id);
    if (r.error.code === "P0001") return { ok: false, error: r.error.message };
    registrarFallo("equipo", `registrar ${r.error.code}`);
    return FALLO;
  }
  return { ok: true, datos: { usuario, contrasena } };
}

/** Nueva contraseña temporal para otra persona del equipo; tendrá que cambiarla al entrar. */
export async function restablecerContrasena(usuarioId: string): Promise<Resultado<{ usuario: string; contrasena: string }>> {
  const cuenta = await cuentaAjena(usuarioId);
  if (!cuenta.ok) return cuenta;
  const contrasena = contrasenaTemporal();
  if (enDemo()) {
    const { comoServidorDemo } = await import("./demo");
    await comoServidorDemo((tx) => tx.query("update public.usuarios set debe_cambiar_contrasena = true where id = $1", [usuarioId]));
    return { ok: true, datos: { usuario: cuenta.datos.usuario, contrasena } };
  }
  const admin = clienteAdmin();
  const r = await admin.auth.admin.updateUserById(usuarioId, { password: contrasena });
  if (r.error) {
    registrarFallo("equipo", `restablecer ${r.error.code ?? "sin código"}`);
    return FALLO;
  }
  const marca = await admin.from("usuarios").update({ debe_cambiar_contrasena: true }).eq("id", usuarioId);
  if (marca.error) {
    registrarFallo("equipo", `marcar temporal ${marca.error.code}`);
    return FALLO;
  }
  return { ok: true, datos: { usuario: cuenta.datos.usuario, contrasena } };
}

/** Activa o desactiva la cuenta de otra persona. Una cuenta inactiva no puede entrar. */
export async function cambiarActivo(usuarioId: string, activo: boolean): Promise<Resultado<null>> {
  const cuenta = await cuentaAjena(usuarioId);
  if (!cuenta.ok) return cuenta;
  if (enDemo()) {
    const { comoServidorDemo } = await import("./demo");
    await comoServidorDemo((tx) => tx.query("update public.usuarios set activo = $2 where id = $1", [usuarioId, activo]));
    return { ok: true, datos: null };
  }
  const admin = clienteAdmin();
  const r = await admin.auth.admin.updateUserById(usuarioId, { ban_duration: activo ? "none" : BLOQUEO_INDEFINIDO });
  if (r.error) {
    registrarFallo("equipo", `activo ${r.error.code ?? "sin código"}`);
    return FALLO;
  }
  const marca = await admin.from("usuarios").update({ activo }).eq("id", usuarioId);
  if (marca.error) {
    registrarFallo("equipo", `marcar activo ${marca.error.code}`);
    return FALLO;
  }
  return { ok: true, datos: null };
}

/** Cambia la contraseña de quien entró y quita la marca de contraseña temporal. */
export async function cambiarMiContrasena(nueva: string, repetida: string): Promise<Resultado<null>> {
  const problema = problemaContrasena(nueva, repetida);
  if (problema) return { ok: false, error: problema };
  const quien = await yo();
  if (!quien) return { ok: false, error: "Tu sesión terminó. Vuelve a entrar." };
  if (enDemo()) {
    const { comoServidorDemo } = await import("./demo");
    await comoServidorDemo((tx) => tx.query("update public.usuarios set debe_cambiar_contrasena = false where id = $1", [quien.id]));
    return { ok: true, datos: null };
  }
  const admin = clienteAdmin();
  const r = await admin.auth.admin.updateUserById(quien.id, { password: nueva });
  if (r.error) {
    if (r.error.code === "weak_password") return { ok: false, error: "Esa contraseña es muy fácil de adivinar: elige otra." };
    if (r.error.code === "same_password") return { ok: false, error: "La nueva contraseña debe ser distinta de la anterior." };
    registrarFallo("equipo", `contrasena ${r.error.code ?? "sin código"}`);
    return FALLO;
  }
  const marca = await admin.from("usuarios").update({ debe_cambiar_contrasena: false }).eq("id", quien.id);
  if (marca.error) {
    registrarFallo("equipo", `marcar cambiada ${marca.error.code}`);
    return FALLO;
  }
  return { ok: true, datos: null };
}
