import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { GestionEquipo } from "@/components/panel/GestionEquipo";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { Equipo } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Equipo" };

export default async function PaginaEquipo() {
  await exigirDueno();
  const r = await datosPagina<Equipo>("panel_equipo");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-3xl font-bold uppercase leading-none">Equipo</h1>
      {r.ok ? <GestionEquipo equipo={r.datos} /> : <Aviso>{r.error}</Aviso>}
    </div>
  );
}
