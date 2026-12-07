import type { Metadata } from "next";
import { Encabezado } from "@/components/reserva/Encabezado";
import { marca } from "@/config/brand";
import { POLITICA_ES_BORRADOR, SECCIONES_POLITICA, VERSION_POLITICA } from "@/lib/reserva/politica";

export const metadata: Metadata = {
  title: "Política de tratamiento de datos",
  description: `Cómo ${marca.nombre} trata los datos personales de sus clientes.`,
};

export default function PoliticaDeDatos() {
  return (
    <>
      <Encabezado />
      <main className="mx-auto max-w-prose px-4 pb-16 pt-6">
        {POLITICA_ES_BORRADOR && (
          <p role="note" className="mb-6 rounded-control bg-aviso-fondo px-4 py-3 font-bold text-aviso-texto">
            BORRADOR: texto pendiente de revisión legal.
          </p>
        )}
        <h1 className="font-display text-4xl font-bold uppercase leading-none">Política de tratamiento de datos personales</h1>
        <p className="cifras mt-2 text-sm text-navaja">Versión {VERSION_POLITICA}</p>
        <div className="mt-8 space-y-8">
          {SECCIONES_POLITICA.map((s) => (
            <section key={s.titulo}>
              <h2 className="font-display text-2xl font-bold uppercase">{s.titulo}</h2>
              {s.parrafos.map((p) => (
                <p key={p} className="mt-2 leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
