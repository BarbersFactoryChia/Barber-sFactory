/**
 * Despertador de Supabase. El plan gratis pausa el proyecto después de una semana sin uso; un Cron
 * Trigger de Cloudflare (worker.ts) llama esta ruta una vez al día y hace una consulta mínima a la
 * base. No devuelve datos: solo si la base respondió.
 */
import { registrarFallo } from "@/lib/registro";
import { clienteAdmin } from "@/lib/supabase/admin";

const SIN_CACHE = { "Cache-Control": "no-store" };

export async function GET() {
  // En el modo de demostración local no hay Supabase que despertar.
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    return Response.json({ ok: true }, { headers: SIN_CACHE });
  }
  try {
    const { error } = await clienteAdmin().from("negocios").select("id", { count: "exact", head: true });
    if (error) {
      registrarFallo("despertar", error.code || "sin_codigo", error.message);
      return Response.json({ ok: false }, { status: 503, headers: SIN_CACHE });
    }
  } catch (e) {
    registrarFallo("despertar", "sin_conexion", e instanceof Error ? e.message : "");
    return Response.json({ ok: false }, { status: 503, headers: SIN_CACHE });
  }
  return Response.json({ ok: true }, { headers: SIN_CACHE });
}
