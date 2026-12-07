import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Aviso } from "@/components/panel/Aviso";
import { Cobro } from "@/components/panel/Cobro";
import { ElegirBarbero } from "@/components/panel/ElegirBarbero";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import { uuidOnull } from "@/lib/panel/rutas";
import type { Agenda, PreparacionCobro } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Atender ahora" };

type Props = { searchParams: Promise<{ barbero?: string; otra?: string }> };

/** «Atender ahora»: cobro de un cliente sin cita. El barbero cobra a su nombre. */
export default async function Atender({ searchParams }: Props) {
  const u = await exigirUsuario();
  const q = await searchParams;
  const barbero = uuidOnull(q.barbero);

  if (!barbero && !u.barbero) {
    const agenda = await datosPagina<Agenda>("panel_agenda");
    if (!agenda.ok) return <Aviso>{agenda.error}</Aviso>;
    const barberos = agenda.datos.barberos;
    if (barberos.length === 1) redirect(`/panel/atender?barbero=${barberos[0]!.id}`);
    if (barberos.length === 0) return <Aviso tipo="aviso">No hay barberos activos.</Aviso>;
    return <ElegirBarbero titulo="Atender ahora" barberos={barberos} enlace={(id) => `/panel/atender?barbero=${id}`} />;
  }

  const r = await datosPagina<PreparacionCobro>("panel_cobro_preparar", barbero ? { barberoId: barbero } : {});
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <Cobro key={`${barbero ?? ""}-${q.otra ?? ""}`} prep={r.datos} />;
}
