"use client";

import { useEffect, useState } from "react";
import { horasLibres } from "@/app/panel/acciones";
import { sumarDias } from "@/lib/panel/agenda";
import type { HoraPanel } from "@/lib/panel/tipos";
import { etiquetaDia, franja } from "@/lib/reserva/mensajes";
import { formatearHora } from "@/lib/tiempo";
import { Aviso } from "./Aviso";

const DIAS_VISIBLES = 21;

type Props = {
  hoy: string;
  fechaInicial: string;
  /** Mover una cita (sus servicios) o agendar unos servicios. */
  consulta: { citaId: string } | { servicios: string[] };
  barberoId?: string;
  elegida: string | null;
  alElegir: (hora: HoraPanel) => void;
};

/** Tira de días y horas libres del barbero, para agendar o mover una cita desde el panel. */
export function SelectorDiaHora({ hoy, fechaInicial, consulta, barberoId, elegida, alElegir }: Props) {
  const [fecha, setFecha] = useState(fechaInicial < hoy ? hoy : fechaInicial);
  const clave = JSON.stringify([consulta, barberoId ?? null, fecha]);
  const [resultado, setResultado] = useState<{ clave: string; horas: HoraPanel[]; error: string | null } | null>(null);
  const cargando = resultado?.clave !== clave;

  useEffect(() => {
    let vigente = true;
    horasLibres({ ...JSON.parse(clave)[0], ...(barberoId ? { barberoId } : {}), fecha }).then((r) => {
      if (vigente) setResultado({ clave, horas: r.ok ? r.datos.horas : [], error: r.ok ? null : r.error });
    });
    return () => {
      vigente = false;
    };
  }, [clave, barberoId, fecha]);

  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoy, i));
  const horas = cargando ? [] : (resultado?.horas ?? []);
  const grupos = new Map<string, HoraPanel[]>();
  for (const h of horas) grupos.set(franja(h.hora), [...(grupos.get(franja(h.hora)) ?? []), h]);

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Día" className="flex snap-x gap-2 overflow-x-auto pb-1">
        {dias.map((d) => {
          const e = etiquetaDia(d, hoy);
          const activo = d === fecha;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={activo}
              aria-label={e.completo}
              onClick={() => setFecha(d)}
              className={
                "toque flex w-14 shrink-0 snap-start flex-col items-center justify-center rounded-control py-2 " +
                (activo ? "bg-llanta text-blanco" : "bg-blanco ring-1 ring-aro")
              }
            >
              <span className="text-xs">{e.nombre}</span>
              <span className="cifras text-xl font-bold leading-none">{e.numero}</span>
            </button>
          );
        })}
      </div>
      <div className="banda-llanta" data-cargando={cargando} aria-hidden="true" />
      <div aria-live="polite" aria-busy={cargando}>
        {!cargando && resultado?.error ? (
          <Aviso>{resultado.error}</Aviso>
        ) : !cargando && horas.length === 0 ? (
          <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">Ese día no hay horas libres.</p>
        ) : (
          <div className="space-y-3">
            {[...grupos].map(([nombre, lista]) => (
              <section key={nombre} aria-label={nombre}>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-navaja">{nombre}</h3>
                <div className="grid grid-cols-3 gap-2">
                  {lista.map((h) => {
                    const texto = formatearHora(new Date(h.inicio));
                    const activa = h.inicio === elegida;
                    return (
                      <button
                        key={h.inicio}
                        type="button"
                        aria-pressed={activa}
                        onClick={() => alElegir(h)}
                        className={
                          "toque rounded-control px-1 py-2 " +
                          (activa ? "bg-llanta text-blanco" : "bg-blanco ring-1 ring-aro hover:ring-llanta")
                        }
                      >
                        <span className="cifras text-lg font-bold">{texto.slice(0, texto.indexOf(" "))}</span>{" "}
                        <span className="text-xs">{texto.slice(texto.indexOf(" ") + 1)}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
