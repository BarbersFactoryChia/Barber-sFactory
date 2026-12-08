import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { Crecer } from "@/components/panel/Crecer";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { PantallaCrecer } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Crecer" };

export default async function PaginaCrecer() {
  await exigirDueno();
  const r = await datosPagina<PantallaCrecer>("panel_crecer");
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <Crecer datos={r.datos} />;
}
