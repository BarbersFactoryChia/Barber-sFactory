import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { Liquidaciones } from "@/components/panel/Liquidaciones";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { CargoPendiente, PantallaLiquidaciones } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Liquidaciones" };

export default async function PaginaLiquidaciones() {
  await exigirUsuario();
  const [r, cargos] = await Promise.all([
    datosPagina<PantallaLiquidaciones>("panel_liquidaciones"),
    datosPagina<{ cargos: CargoPendiente[] }>("panel_cargos"),
  ]);
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <Liquidaciones datos={r.datos} cargos={cargos.ok ? cargos.datos.cargos : []} />;
}
