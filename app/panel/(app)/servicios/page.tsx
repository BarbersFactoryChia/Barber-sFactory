import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { GestionServicios } from "@/components/panel/GestionServicios";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { CatalogoPanel } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Servicios" };

export default async function Servicios() {
  await exigirDueno();
  const r = await datosPagina<CatalogoPanel>("panel_servicios");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-3xl font-bold uppercase leading-none">Servicios y precios</h1>
      {r.ok ? <GestionServicios catalogo={r.datos} /> : <Aviso>{r.error}</Aviso>}
    </div>
  );
}
