/**
 * Servidor de desarrollo en modo de demostración: la reserva y el panel usan una base en memoria
 * con datos ficticios (lib/demo/base.ts) en lugar de Supabase. Nada sale del computador.
 *
 *   npm run dev:demo      Reserva en /reservar; panel en /entrar (se entra como un usuario ficticio).
 */
import { spawn } from "node:child_process";

const hijo = spawn("npx", ["next", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, RESERVA_DEMO: "1" },
});
hijo.on("exit", (codigo) => process.exit(codigo ?? 1));
