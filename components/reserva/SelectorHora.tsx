"use client";

import { etiquetaDia, franja } from "@/lib/reserva/mensajes";
import type { Disponibilidad, HoraLibre } from "@/lib/reserva/tipos";
import { formatearHora } from "@/lib/tiempo";

type Props = {
  disponibilidad: Disponibilidad | null;
  /** Fecha de hoy en Bogotá (AAAA-MM-DD), para decir «Hoy» y «Mañana». */
  hoy: string;
  cargando: boolean;
  /** Inicio de la hora elegida. */
  elegida: string | null;
  alElegirDia: (fecha: string) => void;
  alElegirHora: (hora: HoraLibre) => void;
};

/** Tira de días y botones de horas libres. */
export function SelectorHora({ disponibilidad, hoy, cargando, elegida, alElegirDia, alElegirHora }: Props) {
  const dias = disponibilidad?.dias ?? [];
  const horas = disponibilidad?.horas ?? [];
  const hayDiasLibres = dias.some((d) => d.libre);

  const grupos = new Map<string, HoraLibre[]>();
  for (const h of horas) {
    const f = franja(h.hora);
    grupos.set(f, [...(grupos.get(f) ?? []), h]);
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Día" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
        {dias.map((d) => {
          const e = etiquetaDia(d.fecha, hoy);
          const activo = d.fecha === disponibilidad?.fecha;
          return (
            <button
              key={d.fecha}
              type="button"
              disabled={!d.libre}
              aria-pressed={activo}
              aria-label={d.libre ? e.completo : `${e.completo}, sin horas libres`}
              onClick={() => alElegirDia(d.fecha)}
              className={
                "toque flex w-14 shrink-0 snap-start flex-col items-center justify-center rounded-control py-2 " +
                (activo
                  ? "bg-llanta text-blanco"
                  : d.libre
                    ? "bg-blanco ring-1 ring-aro"
                    : "bg-concreto text-navaja line-through ring-1 ring-concreto")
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
        {disponibilidad && !hayDiasLibres ? (
          <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">
            No quedan horas libres en los próximos días.
          </p>
        ) : disponibilidad && horas.length === 0 ? (
          <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">Ese día ya no quedan horas. Elige otro día.</p>
        ) : (
          <div className={"space-y-4" + (cargando ? " opacity-50" : "")}>
            {[...grupos].map(([nombre, lista]) => (
              <section key={nombre} aria-label={nombre}>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-navaja">{nombre}</h3>
                <div className="grid grid-cols-3 gap-2">
                  {lista.map((h) => {
                    const [cifra, sufijo] = splitHora(formatearHora(new Date(h.inicio)));
                    const activa = h.inicio === elegida;
                    return (
                      <button
                        key={h.inicio}
                        type="button"
                        aria-pressed={activa}
                        disabled={cargando}
                        onClick={() => alElegirHora(h)}
                        className={
                          "toque rounded-control px-1 py-2 " +
                          (activa ? "bg-llanta text-blanco" : "bg-blanco ring-1 ring-aro hover:ring-llanta")
                        }
                      >
                        <span className="cifras text-lg font-bold">{cifra}</span>{" "}
                        <span className="text-xs">{sufijo}</span>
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

/** "3:30 p. m." → ["3:30", "p. m."] */
function splitHora(texto: string): [string, string] {
  const i = texto.indexOf(" ");
  return [texto.slice(0, i), texto.slice(i + 1)];
}
