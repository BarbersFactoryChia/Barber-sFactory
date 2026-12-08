import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { GestionInventario } from "@/components/panel/GestionInventario";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { Inventario } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Inventario" };

export default async function PaginaInventario() {
  await exigirDueno();
  const r = await datosPagina<Inventario>("panel_inventario");
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  return <GestionInventario datos={r.datos} />;
}
