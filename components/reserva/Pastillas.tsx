"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { etiquetaDia } from "@/lib/reserva/mensajes";
import type { DiaReserva } from "@/lib/reserva/tipos";
import { formatearHora } from "@/lib/tiempo";

/** "3:30 p. m." → cifra "3:30" y sufijo "pm" (la pastilla es angosta); `completo` va al lector de pantalla. */
export function partesHora(inicio: string): { cifra: string; sufijo: string; completo: string } {
  const completo = formatearHora(new Date(inicio));
  return {
    cifra: completo.slice(0, completo.indexOf(" ")),
    sufijo: completo.endsWith("a. m.") ? "am" : "pm",
    completo,
  };
}

/** "9:15 a. m." con las cifras grandes y «a. m.» más chico, sin partirse en dos líneas. */
export function HoraGrande({ inicio, className = "" }: { inicio: string; className?: string }) {
  const completo = formatearHora(new Date(inicio));
  const i = completo.indexOf(" ");
  return (
    <span className={"inline-flex items-baseline gap-1.5 whitespace-nowrap" + (className ? ` ${className}` : "")}>
      <span className="cifras font-bold">{completo.slice(0, i)}</span>
      <span className="text-[0.42em] font-bold">{completo.slice(i + 1)}</span>
    </span>
  );
}

type PropsDias = {
  dias: DiaReserva[];
  /** Fecha de hoy en Bogotá, para decir «Hoy» y «Mañana». */
  hoy: string;
  elegida: string | null;
  alElegir: (fecha: string) => void;
};

/** Tira de días en pastillas. Los días sin horas libres quedan tachados y no se pueden tocar. */
export function TiraDias({ dias, hoy, elegida, alElegir }: PropsDias) {
  const activo = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Si el día elegido quedó fuera de la vista (por ejemplo al saltar a la próxima hora), se trae.
    activo.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [elegida]);

  return (
    <div role="group" aria-label="Día" className="desliza -mx-4 flex snap-x scroll-px-4 gap-2 px-4 pb-2">
      {dias.map((d) => {
        const e = etiquetaDia(d.fecha, hoy);
        const esElegido = d.fecha === elegida;
        return (
          <button
            key={d.fecha}
            ref={esElegido ? activo : undefined}
            type="button"
            disabled={!d.libre}
            aria-pressed={esElegido}
            aria-label={d.libre ? e.completo : `${e.completo}, sin horas libres`}
            onClick={() => alElegir(d.fecha)}
            className={
              "flex h-16 w-14 shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-full transition-colors duration-150 " +
              (esElegido
                ? "bg-llanta text-blanco"
                : d.libre
                  ? "bg-blanco ring-[1.5px] ring-aro ring-inset hover:ring-llanta"
                  : "cursor-not-allowed text-navaja line-through")
            }
          >
            <span className="text-xs font-bold">{e.nombre}</span>
            <span className="cifras text-xl leading-none font-bold">{e.numero}</span>
          </button>
        );
      })}
    </div>
  );
}

type PropsHora = {
  inicio: string;
  elegida: boolean;
  alTocar: () => void;
  /** Milisegundos antes de que las cifras se enfoquen (escalonado por fila y columna). */
  retraso?: number;
  deshabilitada?: boolean;
  /** Nombre completo para el lector de pantalla, si la hora sola no basta («3:30 p. m. con Barbero A»). */
  etiqueta?: string;
  /** Sin «am»/«pm» cuando la franja (mañana, tarde) ya lo dice: deja aire en celulares angostos. */
  sufijo?: boolean;
  className?: string;
};

/** Una hora libre. Al tocarla se llena de negro. */
export function PastillaHora({
  inicio,
  elegida,
  alTocar,
  retraso = 0,
  deshabilitada,
  etiqueta,
  sufijo = true,
  className = "",
}: PropsHora) {
  const h = partesHora(inicio);
  return (
    <button
      type="button"
      aria-pressed={elegida}
      aria-label={etiqueta ?? h.completo}
      disabled={deshabilitada}
      onClick={alTocar}
      className={
        "toque flex items-center justify-center rounded-full px-1 transition-colors duration-150 disabled:cursor-wait " +
        (elegida ? "bg-llanta text-blanco" : "bg-blanco ring-[1.5px] ring-aro ring-inset hover:ring-llanta") +
        (className ? ` ${className}` : "")
      }
    >
      <span className="flex items-baseline gap-0.5">
        <span className="enfoque cifras text-base font-bold tracking-tight min-[390px]:text-lg" style={{ "--retraso": `${retraso}ms` } as CSSProperties}>
          {h.cifra}
        </span>
        {sufijo && (
          <span className={"text-xs font-bold max-[359px]:hidden " + (elegida ? "text-aro" : "text-navaja")}>{h.sufijo}</span>
        )}
      </span>
    </button>
  );
}
