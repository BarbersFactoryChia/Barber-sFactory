/**
 * Servidor de desarrollo en modo de demostración: la reserva usa una base en memoria con datos
 * ficticios (lib/reserva/demo.ts) en lugar de Supabase. Nada sale del computador.
 *
 *   npm run dev:demo
 */
import { spawn } from "node:child_process";

const hijo = spawn("npx", ["next", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, RESERVA_DEMO: "1" },
});
hijo.on("exit", (codigo) => process.exit(codigo ?? 1));
