/**
 * Crea la primera cuenta del dueño en Supabase. Las demás cuentas (barberos u otro dueño) se
 * crean después desde el panel, en Equipo.
 *
 *   npm run crear-dueno
 *
 * Pregunta el nombre y el usuario, y muestra una contraseña temporal. Al entrar por primera vez,
 * el panel pide escoger una contraseña propia: se escribe en el navegador, no en la terminal.
 * Si el usuario ya existe (por ejemplo, el dueño olvidó su contraseña), ofrece darle una
 * contraseña temporal nueva. Lee las llaves de .env.local sin mostrarlas.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { marca } from "../config/brand";
import { contrasenaTemporal, correoDeUsuario, esUsuarioValido, limpiarUsuario } from "../lib/panel/usuario";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

function escribir(texto: string) {
  process.stdout.write(`${texto}\n`);
}

function fallar(texto: string): never {
  process.stderr.write(`${texto}\n`);
  process.exit(1);
}

function entregar(usuario: string, contrasena: string) {
  escribir("");
  escribir(`Entra en ${marca.sitio}/entrar con:`);
  escribir(`  Usuario: ${usuario}`);
  escribir(`  Contraseña temporal: ${contrasena}`);
  escribir("Al entrar, el panel te pide escoger tu propia contraseña.");
}

async function principal() {
  const rutaEnv = path.join(RAIZ, ".env.local");
  if (!existsSync(rutaEnv)) fallar("No se encontró .env.local con las llaves de Supabase.");
  process.loadEnvFile(rutaEnv);
  const { clienteAdmin } = await import("../lib/supabase/admin");
  const admin = clienteAdmin();

  const negocios = await admin.from("negocios").select("id, nombre");
  if (negocios.error) fallar(`No se pudo leer el negocio (${negocios.error.code}).`);
  if (negocios.data.length !== 1) fallar(`Se esperaba un negocio y hay ${negocios.data.length}.`);
  const negocio = negocios.data[0]!;

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  escribir(`Cuenta del dueño de ${negocio.nombre}`);
  const nombre = (await rl.question("Nombre: ")).trim().replace(/\s+/g, " ");
  const usuario = limpiarUsuario(await rl.question("Usuario: "));
  if (nombre.length < 2) fallar("Escribe el nombre.");
  if (!esUsuarioValido(usuario)) fallar("El usuario debe tener de 3 a 30 letras sin tildes, números, punto o guion.");

  const existente = await admin.from("usuarios").select("id, nombre").eq("nombre_usuario", usuario).maybeSingle();
  if (existente.error) fallar(`No se pudo revisar el usuario (${existente.error.code}).`);
  if (existente.data) {
    const respuesta = await rl.question(`Ese usuario ya existe (${existente.data.nombre}). ¿Le doy una contraseña temporal nueva? (s/n): `);
    rl.close();
    if (!/^s/i.test(respuesta.trim())) fallar("No se cambió nada.");
    const contrasena = contrasenaTemporal();
    const cambio = await admin.auth.admin.updateUserById(existente.data.id, { password: contrasena });
    if (cambio.error) fallar(`Supabase no cambió la contraseña (${cambio.error.code ?? "sin código"}).`);
    const marcar = await admin.from("usuarios").update({ debe_cambiar_contrasena: true }).eq("id", existente.data.id);
    if (marcar.error) fallar(`La contraseña cambió, pero no se pudo marcar como temporal (${marcar.error.code}).`);
    entregar(usuario, contrasena);
    return;
  }
  rl.close();

  const contrasena = contrasenaTemporal();
  const creado = await admin.auth.admin.createUser({ email: correoDeUsuario(usuario), password: contrasena, email_confirm: true });
  if (creado.error || !creado.data.user) {
    fallar(
      creado.error?.code === "email_exists"
        ? "Ese usuario ya existe en Supabase, pero no en el negocio."
        : `Supabase no creó la cuenta (${creado.error?.code ?? "sin código"}: ${creado.error?.message ?? ""}).`,
    );
  }
  const id = creado.data.user.id;
  // Queda con contraseña temporal: el panel la hace cambiar al entrar.
  const registro = await admin.rpc("equipo_registrar", {
    p: { negocioId: negocio.id, usuarioId: id, nombre, usuario, dueno: true, barbero: null },
  });
  if (registro.error) {
    await admin.auth.admin.deleteUser(id);
    fallar(`No se pudo registrar la cuenta en el negocio: ${registro.error.code === "P0001" ? registro.error.message : registro.error.code}`);
  }
  entregar(usuario, contrasena);
}

principal().catch((e: unknown) => fallar(e instanceof Error ? e.message : "Error inesperado."));
