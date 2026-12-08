// Entrada del worker en Cloudflare: la de OpenNext (que genera `npm run cf:build`) más el
// despertador diario de Supabase. El horario está en `triggers.crons` de wrangler.jsonc.
import next from "./.open-next/worker.js";

const SITIO = "https://reservas.barbersfactory.workers.dev";

const worker = {
  fetch: next.fetch,

  /** El Cron Trigger llama la ruta /api/despertar dentro del mismo worker, sin salir a internet. */
  async scheduled(_evento, env, ctx) {
    const respuesta = await next.fetch(new Request(`${SITIO}/api/despertar`), env, ctx);
    // Si la base no respondió, la ejecución queda marcada como fallida en Observability.
    if (!respuesta.ok) throw new Error(`despertador: la base respondió ${respuesta.status}`);
  },
};

export default worker;
