import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { VistaAgenda } from "@/components/panel/VistaAgenda";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { Agenda } from "@/lib/panel/tipos";

// La plantilla «%s · Panel» del layout no alcanza a la página de su mismo segmento.
export const metadata: Metadata = { title: { absolute: "Agenda · Panel" } };

type Props = { searchParams: Promise<{ fecha?: string; barbero?: string }> };

export default async function PaginaAgenda({ searchParams }: Props) {
  const u = await exigirUsuario();
  const { fecha, barbero } = await searchParams;
  const r = await datosPagina<Agenda>("panel_agenda", fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? { fecha } : {});
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  const filtro = u.dueno && barbero && r.datos.barberos.some((b) => b.id === barbero) ? barbero : null;
  return <VistaAgenda agenda={r.datos} dueno={u.dueno} filtro={filtro} />;
}
