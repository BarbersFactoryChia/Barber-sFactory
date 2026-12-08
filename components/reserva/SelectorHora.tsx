"use client";

import { franja } from "@/lib/reserva/mensajes";
import type { Disponibilidad, HoraLibre } from "@/lib/reserva/tipos";
import { aviso } from "./estilos";
import { PastillaHora, TiraDias } from "./Pastillas";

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

/** Tira de días y horas libres en pastillas, por franjas (para cambiar la hora de una cita). */
export function SelectorHora({ disponibilidad, hoy, cargando, elegida, alElegirDia, alElegirHora }: Props) {
  const dias = disponibilidad?.dias ?? [];
  const horas = disponibilidad?.horas ?? [];
  const hayDiasLibres = dias.some((d) => d.libre);

  const grupos = new Map<string, HoraLibre[]>();
  for (const h of horas) grupos.set(franja(h.hora), [...(grupos.get(franja(h.hora)) ?? []), h]);
  let i = 0;

  return (
    <div className="space-y-4">
      <TiraDias dias={dias} hoy={hoy} elegida={disponibilidad?.fecha ?? null} alElegir={alElegirDia} />

      <div className="banda-llanta" data-cargando={cargando} aria-hidden="true" />

      <div aria-live="polite" aria-busy={cargando}>
        {disponibilidad && !hayDiasLibres ? (
          <p className={aviso}>No quedan horas libres en los próximos días.</p>
        ) : disponibilidad && horas.length === 0 ? (
          <p className={aviso}>Ese día ya no quedan horas. Elige otro día.</p>
        ) : (
          <div
            key={disponibilidad?.fecha}
            className={"space-y-3 transition-opacity duration-200" + (cargando ? " opacity-50" : "")}
          >
            {[...grupos].map(([nombre, lista]) => (
              <div key={nombre} role="group" aria-label={nombre}>
                <p className="mb-1.5 text-xs font-bold text-navaja">{nombre}</p>
                <div className="grid grid-cols-4 gap-2">
                  {lista.map((h) => (
                    <PastillaHora
                      key={h.inicio}
                      inicio={h.inicio}
                      elegida={h.inicio === elegida}
                      retraso={Math.min(i++ * 25, 600)}
                      deshabilitada={cargando}
                      sufijo={false}
                      alTocar={() => alElegirHora(h)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
