import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Aviso } from "@/components/panel/Aviso";
import { Cobro } from "@/components/panel/Cobro";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import { uuidOnull } from "@/lib/panel/rutas";
import type { PreparacionCobro } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Cobrar cita" };

export default async function CobrarCita({ params }: { params: Promise<{ cita: string }> }) {
  await exigirUsuario();
  const citaId = uuidOnull((await params).cita);
  if (!citaId) notFound();
  const r = await datosPagina<PreparacionCobro>("panel_cobro_preparar", { citaId });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <Cobro prep={r.datos} citaId={citaId} />;
}
