import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Aviso } from "@/components/panel/Aviso";
import { DetalleLiquidacion } from "@/components/panel/DetalleLiquidacion";
import { uuidOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { DetalleLiquidacion as Detalle } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Liquidación" };

export default async function PaginaLiquidacion({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const id = uuidOnull((await params).id);
  if (!id) notFound();
  const r = await datosPagina<Detalle>("panel_liquidacion", { id });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <DetalleLiquidacion liq={r.datos} />;
}
