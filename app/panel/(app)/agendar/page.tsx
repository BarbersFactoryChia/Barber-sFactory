import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { ElegirBarbero } from "@/components/panel/ElegirBarbero";
import { FlujoAgendar } from "@/components/panel/FlujoAgendar";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import { fechaOnull, uuidOnull } from "@/lib/panel/rutas";
import type { Agenda, PreparacionCobro } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Agendar" };

type Props = { searchParams: Promise<{ barbero?: string; fecha?: string }> };

export default async function Agendar({ searchParams }: Props) {
  const u = await exigirUsuario();
  const q = await searchParams;
  const barbero = uuidOnull(q.barbero);
  const fecha = fechaOnull(q.fecha);

  if (!barbero && !u.barbero) {
    const agenda = await datosPagina<Agenda>("panel_agenda");
    if (!agenda.ok) return <Aviso>{agenda.error}</Aviso>;
    if (agenda.datos.barberos.length === 0) return <Aviso tipo="aviso">No hay barberos activos.</Aviso>;
    const conFecha = fecha ? `&fecha=${fecha}` : "";
    return (
      <ElegirBarbero titulo="Agendar" barberos={agenda.datos.barberos} enlace={(id) => `/panel/agendar?barbero=${id}${conFecha}`} />
    );
  }

  const r = await datosPagina<PreparacionCobro>("panel_cobro_preparar", barbero ? { barberoId: barbero } : {});
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <FlujoAgendar key={barbero ?? ""} prep={r.datos} fechaInicial={fecha && fecha > r.datos.fecha ? fecha : r.datos.fecha} />;
}
