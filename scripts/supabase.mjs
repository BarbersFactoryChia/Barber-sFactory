/**
 * Corre la CLI de Supabase con el acceso de ESTE proyecto, leído de .env.local:
 *   SUPABASE_ACCESS_TOKEN  token personal de la cuenta de la barbería (Account → Access Tokens)
 *   SUPABASE_PROJECT_REF   identificador del proyecto (lo que va antes de .supabase.co)
 *
 * Así no se toca la sesión global de la CLI, que en este computador puede ser de otra cuenta.
 * Con `--remote` sin valor, apunta al proyecto de SUPABASE_PROJECT_REF.
 *
 *   npm run db:pendientes   muestra las migraciones que faltan por aplicar
 *   npm run db:migrar       las aplica
 *
 * Nunca imprime el token.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const VERSION_CLI = "3.5.0";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const ref = process.env.SUPABASE_PROJECT_REF?.trim();
const faltan = [!token && "SUPABASE_ACCESS_TOKEN", !ref && "SUPABASE_PROJECT_REF"].filter(Boolean);
if (faltan.length > 0) {
  console.error(`Falta en .env.local: ${faltan.join(", ")}. Revisa .env.example.`);
  process.exit(1);
}
if (!/^[a-z0-9]{20}$/.test(ref)) {
  console.error("SUPABASE_PROJECT_REF no parece un identificador de proyecto de Supabase (20 letras y números).");
  process.exit(1);
}

const argumentos = process.argv.slice(2).map((a) => (a === "--remote" ? `--remote=${ref}` : a));
const r = spawnSync("npx", ["--yes", `supabase@${VERSION_CLI}`, ...argumentos], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, SUPABASE_ACCESS_TOKEN: token },
});
process.exit(r.status ?? 1);
