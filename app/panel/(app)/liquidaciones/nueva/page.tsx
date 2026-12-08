import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Aviso } from "@/components/panel/Aviso";
import { NuevaLiquidacion } from "@/components/panel/NuevaLiquidacion";
import { fechaOnull, uuidOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { PreparacionLiquidacion } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Nueva liquidación" };

type Props = { searchParams: Promise<{ barbero?: string; desde?: string; hasta?: string }> };

export default async function PaginaNuevaLiquidacion({ searchParams }: Props) {
  await exigirDueno();
  const q = await searchParams;
  const barbero = uuidOnull(q.barbero);
  if (!barbero) redirect("/panel/liquidaciones");
  const desde = fechaOnull(q.desde);
  const hasta = fechaOnull(q.hasta);
  const r = await datosPagina<PreparacionLiquidacion>("panel_liquidacion_preparar", {
    barberoId: barbero,
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
  });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <NuevaLiquidacion key={`${r.datos.desde}-${r.datos.hasta}`} prep={r.datos} />;
}
