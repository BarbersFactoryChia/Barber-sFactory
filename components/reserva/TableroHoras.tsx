"use client";

import { useState, type ReactNode } from "react";
import { Logo } from "@/components/marca/Logo";
import { franja } from "@/lib/reserva/mensajes";
import type { BarberoTablero, HoraTablero, Tablero } from "@/lib/reserva/tipos";
import { formatearFechaCorta, formatearFechaLarga } from "@/lib/tiempo";
import { enlaceTexto } from "./estilos";
import { IconoSiguiente } from "./Iconos";
import { PastillaHora, partesHora } from "./Pastillas";

/** Clave de la fila «El primero libre» (las demás filas usan el slug del barbero). */
export const PRIMERO = "primero";

/** La hora elegida y la fila donde se tocó (la misma hora puede estar en la fila del barbero y en «El primero libre»). */
type Eleccion = { fila: string; inicio: string } | null;

/** Una hora del tablero con el barbero que la atiende. */
type Turno = { hora: HoraTablero; barbero: BarberoTablero };

type Props = {
  tablero: Tablero;
  cargando: boolean;
  /** Entrada por el enlace de un barbero: su fila sola, con todas las horas a la vista. */
  fijo: boolean;
  elegida: Eleccion;
  nombreServicio: (id: string) => string | undefined;
  alElegirHora: (barbero: BarberoTablero, hora: HoraTablero, fila: string) => void;
  alIrAProxima: (barbero: BarberoTablero, inicio: string) => void;
};

/**
 * Las horas de todos, sin repetir: para cada hora, el barbero libre con más minutos por delante
 * (así alcanzan más servicios). Si empatan, el primero del orden del tablero.
 */
export function primerosLibres(barberos: readonly BarberoTablero[]): Turno[] {
  const porInicio = new Map<number, Turno>();
  for (const barbero of barberos) {
    for (const hora of barbero.horas) {
      const t = Date.parse(hora.inicio);
      const antes = porInicio.get(t);
      if (!antes || hora.hastaMin > antes.hora.hastaMin) porInicio.set(t, { hora, barbero });
    }
  }
  return [...porInicio.entries()].sort(([a], [b]) => a - b).map(([, turno]) => turno);
}

/** Una fila reglada por barbero con sus horas libres del día en pastillas, y al final «El primero libre». */
export function TableroHoras({ tablero, cargando, fijo, elegida, nombreServicio, alElegirHora, alIrAProxima }: Props) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(() => new Set());

  function alternar(clave: string, abrir: boolean) {
    setAbiertos((a) => {
      const s = new Set(a);
      if (abrir) s.add(clave);
      else s.delete(clave);
      return s;
    });
  }

  const primeros = !fijo && tablero.barberos.length > 1 ? primerosLibres(tablero.barberos) : [];

  return (
    // La lista se monta de nuevo con cada día para que las cifras vuelvan a enfocarse.
    <ul
      key={tablero.fecha}
      aria-busy={cargando}
      className={"border-b-2 border-llanta transition-opacity duration-200 " + (cargando ? "opacity-50" : "")}
    >
      {tablero.barberos.map((b, i) => (
        <Fila
          key={b.slug}
          clave={b.slug}
          nombre={b.nombre}
          disco={<Iniciales nombre={b.nombre} />}
          detalle={b.servicios
            .map((s) => nombreServicio(s.id))
            .filter(Boolean)
            .join(" · ")}
          deQuien={`de ${b.nombre}`}
          turnos={b.horas.map((hora) => ({ hora, barbero: b }))}
          vacia={<SinHoras barbero={b} deshabilitada={cargando} alIrAProxima={alIrAProxima} />}
          numero={i}
          abierta={fijo || abiertos.has(b.slug)}
          plegable={!fijo}
          elegida={elegida}
          deshabilitada={cargando}
          alAlternar={(abrir) => alternar(b.slug, abrir)}
          alElegirHora={alElegirHora}
        />
      ))}
      {primeros.length > 0 && (
        <Fila
          clave={PRIMERO}
          nombre="El primero libre"
          disco={
            <span className="flex size-11 shrink-0 rounded-full outline-2 outline-offset-2 outline-aro">
              <Logo variante="compacto" alto={44} decorativo className="size-11" />
            </span>
          }
          detalle="Cualquier barbero"
          deQuien="libres de todos"
          turnos={primeros}
          vacia={null}
          numero={tablero.barberos.length}
          abierta={abiertos.has(PRIMERO)}
          plegable
          elegida={elegida}
          deshabilitada={cargando}
          alAlternar={(abrir) => alternar(PRIMERO, abrir)}
          alElegirHora={alElegirHora}
        />
      )}
    </ul>
  );
}

type PropsFila = {
  clave: string;
  nombre: string;
  disco: ReactNode;
  detalle: string;
  /** Para el botón de ver todas: «de Barbero A», «libres de todos». */
  deQuien: string;
  turnos: Turno[];
  /** Lo que se muestra si la fila no tiene horas ese día. */
  vacia: ReactNode;
  /** Posición de la fila, para escalonar el enfoque de las cifras. */
  numero: number;
  abierta: boolean;
  plegable: boolean;
  elegida: Eleccion;
  deshabilitada: boolean;
  alAlternar: (abrir: boolean) => void;
  alElegirHora: Props["alElegirHora"];
};

function Fila({
  clave,
  nombre,
  disco,
  detalle,
  deQuien,
  turnos,
  vacia,
  numero,
  abierta,
  plegable,
  elegida,
  deshabilitada,
  alAlternar,
  alElegirHora,
}: PropsFila) {
  const n = turnos.length;

  const pastilla = ({ hora, barbero }: Turno, retraso: number, opciones: { className?: string; sufijo?: boolean } = {}) => (
    <PastillaHora
      key={hora.inicio}
      inicio={hora.inicio}
      elegida={elegida?.fila === clave && elegida.inicio === hora.inicio}
      retraso={retraso}
      deshabilitada={deshabilitada}
      etiqueta={`${partesHora(hora.inicio).completo} con ${barbero.nombre}`}
      alTocar={() => alElegirHora(barbero, hora, clave)}
      className={opciones.className}
      sufijo={opciones.sufijo}
    />
  );

  let horas: ReactNode;
  if (n === 0) {
    horas = vacia;
  } else if (abierta) {
    // Todas las horas del día, por franjas: la franja ya dice si es a. m. o p. m.
    const grupos = new Map<string, Turno[]>();
    for (const t of turnos) grupos.set(franja(t.hora.hora), [...(grupos.get(franja(t.hora.hora)) ?? []), t]);
    let i = 0;
    horas = (
      <div className="space-y-3">
        {[...grupos].map(([franjaDia, lista]) => (
          <div key={franjaDia} role="group" aria-label={franjaDia}>
            <p className="mb-1.5 text-xs font-bold text-navaja">{franjaDia}</p>
            <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
              {lista.map((t) => pastilla(t, Math.min(numero * 90 + i++ * 25, 700), { sufijo: false }))}
            </div>
          </div>
        ))}
        {plegable && n > 4 && (
          <button type="button" onClick={() => alAlternar(false)} aria-expanded="true" className={"toque " + enlaceTexto}>
            Ver menos
          </button>
        )}
      </div>
    );
  } else {
    // Las primeras horas y una pastilla más para ver todas: 3 en celular, 7 en pantallas anchas.
    const enCelular = n <= 4 ? n : 3;
    const enAncha = n <= 8 ? n : 7;
    horas = (
      <div className="grid grid-cols-4 gap-2 md:grid-cols-8">
        {turnos
          .slice(0, enAncha)
          .map((t, i) =>
            pastilla(t, Math.min(numero * 90 + i * 45, 900), { className: i >= enCelular ? "max-md:hidden" : undefined }),
          )}
        {n > 4 && (
          <button
            type="button"
            onClick={() => alAlternar(true)}
            aria-expanded="false"
            aria-label={`Ver las ${n} horas ${deQuien}`}
            className={
              "toque flex items-center justify-center gap-0.5 rounded-full bg-blanco ring-[1.5px] ring-llanta ring-inset transition-colors duration-150 hover:bg-concreto" +
              (n <= 8 ? " md:hidden" : "")
            }
          >
            <span className="cifras text-base font-bold tracking-tight min-[390px]:text-lg">
              <span className="md:hidden">+{n - 3}</span>
              <span className="max-md:hidden">+{n - 7}</span>
            </span>
            <span className="text-xs font-bold text-navaja">más</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <li className="border-t-2 border-llanta py-4 md:grid md:grid-cols-[16rem_1fr] md:items-start md:gap-8 md:py-5">
      <div className="flex items-center gap-3">
        {disco}
        <div className="min-w-0">
          <h2 className="font-display text-[34px] leading-[0.9] font-extrabold uppercase md:text-[40px]">{nombre}</h2>
          {detalle && <p className="mt-0.5 truncate text-xs text-navaja">{detalle}</p>}
        </div>
      </div>
      <div className="mt-3 md:mt-1">{horas}</div>
    </li>
  );
}

/** Disco negro con las iniciales y el aro gris del logo (la llanta). */
function Iniciales({ nombre }: { nombre: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-llanta font-display text-xl font-extrabold text-blanco uppercase outline-2 outline-offset-2 outline-aro"
    >
      {iniciales(nombre)}
    </span>
  );
}

function SinHoras({
  barbero: b,
  deshabilitada,
  alIrAProxima,
}: {
  barbero: BarberoTablero;
  deshabilitada: boolean;
  alIrAProxima: Props["alIrAProxima"];
}) {
  if (!b.proxima) return <p className="py-3 text-sm text-navaja">Sin horas libres en los próximos días.</p>;
  const proxima = b.proxima;
  const d = new Date(proxima);
  const h = partesHora(proxima);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm text-navaja">Sin horas este día.</p>
      <button
        type="button"
        disabled={deshabilitada}
        onClick={() => alIrAProxima(b, proxima)}
        aria-label={`Próxima hora de ${b.nombre}: ${formatearFechaLarga(d)}, ${h.completo}`}
        className="toque inline-flex items-center gap-2 rounded-full bg-blanco pr-3 pl-4 ring-[1.5px] ring-llanta ring-inset transition-colors duration-150 hover:bg-concreto disabled:cursor-wait"
      >
        <span className="text-sm font-bold">Próxima</span>
        <span className="cifras font-bold">
          {formatearFechaCorta(d)} · {h.cifra}
          <span className="text-xs">{h.sufijo}</span>
        </span>
        <IconoSiguiente className="size-4" />
      </button>
    </div>
  );
}

/** "Barbero A" → "BA" */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("");
}
