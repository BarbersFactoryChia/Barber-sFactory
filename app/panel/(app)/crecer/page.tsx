import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { Crecer } from "@/components/panel/Crecer";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { PantallaConcurso, PantallaCrecer } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Crecer" };

export default async function PaginaCrecer() {
  await exigirDueno();
  const [r, concurso] = await Promise.all([datosPagina<PantallaCrecer>("panel_crecer"), datosPagina<PantallaConcurso>("panel_concurso")]);
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  // Si el concurso no responde, el resto de Crecer sigue sirviendo.
  return <Crecer datos={r.datos} concurso={concurso.ok ? concurso.datos : null} />;
}
