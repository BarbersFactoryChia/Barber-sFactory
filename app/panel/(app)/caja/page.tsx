import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { CajaDiaria } from "@/components/panel/CajaDiaria";
import { uuidOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { PantallaCaja } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Caja" };

type Props = { searchParams: Promise<{ id?: string }> };

export default async function PaginaCaja({ searchParams }: Props) {
  await exigirUsuario();
  const id = uuidOnull((await searchParams).id);
  const r = await datosPagina<PantallaCaja>("panel_caja", id ? { id } : {});
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <CajaDiaria key={id ?? "hoy"} datos={r.datos} />;
}
