import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { ListaVentas } from "@/components/panel/ListaVentas";
import { fechaOnull, uuidOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { VentasDelDia } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Ventas" };

type Props = { searchParams: Promise<{ fecha?: string; barbero?: string }> };

export default async function PaginaVentas({ searchParams }: Props) {
  await exigirUsuario();
  const q = await searchParams;
  const fecha = fechaOnull(q.fecha);
  const barbero = uuidOnull(q.barbero);
  const r = await datosPagina<VentasDelDia>("panel_ventas", { ...(fecha ? { fecha } : {}), ...(barbero ? { barberoId: barbero } : {}) });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <ListaVentas key={`${r.datos.fecha}-${r.datos.barberoId ?? ""}`} datos={r.datos} />;
}
