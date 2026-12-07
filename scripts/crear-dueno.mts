/**
 * Crea la primera cuenta del dueño en Supabase. Las demás cuentas (barberos u otro dueño) se
 * crean después desde el panel, en Equipo.
 *
 *   npm run crear-dueno
 *
 * Pregunta el nombre, el usuario y la contraseña; la contraseña no se ve al escribirla y no se
 * guarda en ningún archivo. Lee las llaves de .env.local sin mostrarlas.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { marca } from "../config/brand";
import { correoDeUsuario, esUsuarioValido, limpiarUsuario, problemaContrasena } from "../lib/panel/usuario";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

function escribir(texto: string) {
  process.stdout.write(`${texto}\n`);
}

function fallar(texto: string): never {
  process.stderr.write(`${texto}\n`);
  process.exit(1);
}

/** Lee una línea sin mostrar lo que se escribe (para la contraseña). */
function preguntarOculto(pregunta: string): Promise<string> {
  return new Promise((resolver) => {
    process.stdout.write(pregunta);
    const entrada = process.stdin;
    let texto = "";
    entrada.setRawMode?.(true);
    entrada.resume();
    entrada.setEncoding("utf8");
    const alEscribir = (tecla: string) => {
      for (const c of tecla) {
        if (c === "\r" || c === "\n") {
          entrada.setRawMode?.(false);
          entrada.pause();
          entrada.off("data", alEscribir);
          process.stdout.write("\n");
          resolver(texto);
          return;
        }
        if (c === "\u0003") fallar("\nCancelado.");
        if (c === "\u007f" || c === "\b") texto = texto.slice(0, -1);
        else texto += c;
      }
    };
    entrada.on("data", alEscribir);
  });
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
  rl.close();
  if (nombre.length < 2) fallar("Escribe el nombre.");
  if (!esUsuarioValido(usuario)) fallar("El usuario debe tener de 3 a 30 letras sin tildes, números, punto o guion.");

  const contrasena = await preguntarOculto("Contraseña: ");
  const repetida = await preguntarOculto("Repite la contraseña: ");
  const problema = problemaContrasena(contrasena, repetida);
  if (problema) fallar(problema);

  const creado = await admin.auth.admin.createUser({ email: correoDeUsuario(usuario), password: contrasena, email_confirm: true });
  if (creado.error || !creado.data.user) {
    fallar(
      creado.error?.code === "email_exists"
        ? "Ese usuario ya existe."
        : `Supabase no creó la cuenta (${creado.error?.code ?? "sin código"}: ${creado.error?.message ?? ""}).`,
    );
  }
  const id = creado.data.user.id;
  const registro = await admin.rpc("equipo_registrar", {
    p: { negocioId: negocio.id, usuarioId: id, nombre, usuario, dueno: true, barbero: null },
  });
  if (registro.error) {
    await admin.auth.admin.deleteUser(id);
    fallar(`No se pudo registrar la cuenta en el negocio: ${registro.error.code === "P0001" ? registro.error.message : registro.error.code}`);
  }
  // Él mismo escogió la contraseña: no tiene que cambiarla al entrar.
  const marcar = await admin.from("usuarios").update({ debe_cambiar_contrasena: false }).eq("id", id);
  if (marcar.error) fallar(`La cuenta quedó creada, pero pedirá cambiar la contraseña al entrar (${marcar.error.code}).`);

  escribir(`Listo. Entra en ${marca.sitio}/entrar con el usuario «${usuario}».`);
}

principal().catch((e: unknown) => fallar(e instanceof Error ? e.message : "Error inesperado."));
