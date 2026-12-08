import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { RevisarDuplicados } from "@/components/panel/RevisarDuplicados";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { Duplicados } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Clientes repetidos" };

export default async function PaginaDuplicados() {
  await exigirDueno();
  const r = await datosPagina<Duplicados>("panel_duplicados");
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <RevisarDuplicados datos={r.datos} />;
}
