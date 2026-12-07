import type { Metadata } from "next";
import { Aviso } from "@/components/panel/Aviso";
import { EditorHorarios } from "@/components/panel/EditorHorarios";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { HorarioBarbero } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Horarios" };

export default async function Horarios() {
  await exigirDueno();
  const r = await datosPagina<{ barberos: HorarioBarbero[] }>("panel_horarios");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-3xl font-bold uppercase leading-none">Horarios</h1>
      {r.ok ? <EditorHorarios barberos={r.datos.barberos} /> : <Aviso>{r.error}</Aviso>}
    </div>
  );
}
