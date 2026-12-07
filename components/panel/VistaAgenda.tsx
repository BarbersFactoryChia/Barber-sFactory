"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { minutoDelDia, NOMBRE_ESTADO, sumarDias, tramoDelDia, tramoEnElDia } from "@/lib/panel/agenda";
import type { Agenda, BarberoAgenda, Bloqueo, CitaPanel } from "@/lib/panel/tipos";
import { etiquetaDia } from "@/lib/reserva/mensajes";
import { formatearFechaLarga, formatearHora, instanteBogota } from "@/lib/tiempo";
import { botonOpcion, botonPrincipal, botonSecundario } from "./estilos";
import { HojaBloqueo, HojaNuevoBloqueo } from "./HojaBloqueo";
import { HojaCita } from "./HojaCita";

/** Píxeles por minuto: una cita de 30 minutos mide 60 px. */
const PX = 2;
const ALTO_ENCABEZADO = 44;

type Props = {
  agenda: Agenda;
  dueno: boolean;
  /** Barbero elegido en el filtro del dueño (null: todos). */
  filtro: string | null;
};

/** La hora de ahora, que avanza cada medio minuto (empieza con la del servidor). */
function useAhora(inicial: string): Date {
  const [ahora, setAhora] = useState(() => new Date(inicial));
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

function enlace(fecha: string, hoy: string, filtro: string | null): string {
  const q = new URLSearchParams();
  if (fecha !== hoy) q.set("fecha", fecha);
  if (filtro) q.set("barbero", filtro);
  const s = q.toString();
  return s ? `/panel?${s}` : "/panel";
}

/** "9 a. m." para la columna de horas. */
function horaCorta(minuto: number): string {
  const h = Math.floor(minuto / 60) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "a. m." : "p. m."}`;
}

/** Agenda del día: una columna por barbero con su horario, bloqueos y citas, y la línea de «ahora». */
export function VistaAgenda({ agenda, dueno, filtro }: Props) {
  const router = useRouter();
  const ahora = useAhora(agenda.ahora);
  const [citaId, setCitaId] = useState<string | null>(null);
  const [bloqueoId, setBloqueoId] = useState<string | null>(null);
  const [bloqueando, setBloqueando] = useState(false);
  const marco = useRef<HTMLDivElement>(null);
  const lineaAhora = useRef<HTMLSpanElement>(null);

  // Al abrir la agenda de hoy, la agenda baja hasta la hora actual (sin mover el resto de la página).
  useEffect(() => {
    const m = marco.current;
    const l = lineaAhora.current;
    if (m && l) m.scrollTop += l.getBoundingClientRect().top - m.getBoundingClientRect().top - m.clientHeight / 3;
  }, [agenda.fecha]);

  // Otro celular pudo agendar o cobrar: la agenda se actualiza sola cada minuto mientras se ve.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => clearInterval(t);
  }, [router]);

  const barberos = filtro ? agenda.barberos.filter((b) => b.id === filtro) : agenda.barberos;
  const { desde, hasta } = tramoDelDia(barberos, agenda.fecha);
  const alto = (hasta - desde) * PX;
  const esHoy = agenda.fecha === agenda.hoy;
  const minutoAhora = esHoy ? minutoDelDia(ahora) : null;
  const horas = Array.from({ length: (hasta - desde) / 60 + 1 }, (_, i) => desde + i * 60);

  const todasLasCitas = agenda.barberos.flatMap((b) => b.citas.map((c) => ({ cita: c, barbero: b })));
  const abierta = todasLasCitas.find((x) => x.cita.id === citaId) ?? null;
  const bloqueo = agenda.barberos.flatMap((b) => b.bloqueos.map((x) => ({ x, b }))).find((y) => y.x.id === bloqueoId) ?? null;
  const etiqueta = etiquetaDia(agenda.fecha, agenda.hoy);
  // «Hoy · jueves 10 dic», «Mañana · viernes 11 dic» o «sábado · 12 dic».
  const largo = formatearFechaLarga(instanteBogota(agenda.fecha, "12:00"));
  const [titulo, detalle] =
    etiqueta.nombre === "Hoy" || etiqueta.nombre === "Mañana"
      ? [etiqueta.nombre, largo]
      : [largo.slice(0, largo.indexOf(" ")), largo.slice(largo.indexOf(" ") + 1)];
  const listaBarberos = agenda.barberos.map((b) => ({ id: b.id, nombre: b.nombre }));
  const agendar = `/panel/agendar?${new URLSearchParams({
    ...(esHoy ? {} : { fecha: agenda.fecha }),
    ...(filtro ? { barbero: filtro } : {}),
  }).toString()}`.replace(/\?$/, "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={enlace(sumarDias(agenda.fecha, -1), agenda.hoy, filtro)} className={botonSecundario} aria-label="Día anterior">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <span className="block font-display text-2xl font-bold uppercase leading-none">{titulo}</span>
          <span className="text-sm text-navaja">{detalle}</span>
        </h1>
        <Link href={enlace(sumarDias(agenda.fecha, 1), agenda.hoy, filtro)} className={botonSecundario} aria-label="Día siguiente">
          ›
        </Link>
        {!esHoy && (
          <Link href={enlace(agenda.hoy, agenda.hoy, filtro)} className={botonSecundario}>
            Hoy
          </Link>
        )}
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <button type="button" onClick={() => setBloqueando(true)} className={`${botonSecundario} flex-1 sm:flex-none`}>
            Bloquear
          </button>
          <Link href={agendar} className={`${botonPrincipal} flex-1 sm:flex-none`}>
            Agendar
          </Link>
        </div>
      </div>

      {dueno && agenda.barberos.length > 1 && (
        <div role="group" aria-label="Barbero" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
          <Link href={enlace(agenda.fecha, agenda.hoy, null)} aria-current={!filtro ? "true" : undefined} className={botonOpcion(!filtro)}>
            Todos
          </Link>
          {agenda.barberos.map((b) => (
            <Link
              key={b.id}
              href={enlace(agenda.fecha, agenda.hoy, b.id)}
              aria-current={filtro === b.id ? "true" : undefined}
              className={`${botonOpcion(filtro === b.id)} shrink-0`}
            >
              {b.nombre}
            </Link>
          ))}
        </div>
      )}

      {barberos.length === 0 ? (
        <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">No hay barberos activos.</p>
      ) : (
        // Desplazamiento propio: así los nombres de los barberos y la columna de horas quedan fijos.
        <div
          ref={marco}
          className="max-h-[calc(100dvh-9rem)] overflow-auto rounded-tarjeta bg-blanco ring-1 ring-aro sm:max-h-[calc(100dvh-6rem)]"
        >
          <div className="flex min-w-full">
            <div className="sticky left-0 z-20 w-[4.5rem] shrink-0 bg-blanco" aria-hidden="true">
              <div className="sticky top-0 z-20 border-b border-concreto bg-blanco" style={{ height: ALTO_ENCABEZADO }} />
              <div className="relative" style={{ height: alto }}>
                {horas.map((m) => (
                  <span
                    key={m}
                    className={`cifras absolute right-1.5 whitespace-nowrap text-xs text-navaja ${m === desde ? "" : "-translate-y-1/2"}`}
                    style={{ top: (m - desde) * PX }}
                  >
                    {horaCorta(m)}
                  </span>
                ))}
                {minutoAhora !== null && minutoAhora >= desde && minutoAhora <= hasta && (
                  <span
                    ref={lineaAhora}
                    className="cifras absolute right-1 z-10 -translate-y-1/2 rounded bg-rojo px-1 text-xs font-bold text-blanco"
                    style={{ top: (minutoAhora - desde) * PX }}
                  >
                    {formatearHora(ahora).split(" ")[0]}
                  </span>
                )}
              </div>
            </div>
            {barberos.map((b) => (
              <Columna
                key={b.id}
                barbero={b}
                fecha={agenda.fecha}
                desde={desde}
                alto={alto}
                horas={horas}
                minutoAhora={minutoAhora}
                varias={barberos.length > 1}
                alAbrirCita={setCitaId}
                alAbrirBloqueo={setBloqueoId}
              />
            ))}
          </div>
        </div>
      )}

      <HojaCita
        cita={abierta?.cita ?? null}
        nombreBarbero={abierta?.barbero.nombre ?? ""}
        barberos={dueno ? listaBarberos : abierta ? [{ id: abierta.barbero.id, nombre: abierta.barbero.nombre }] : []}
        hoy={agenda.hoy}
        alMover={(fecha) => {
          if (fecha !== agenda.fecha) router.push(enlace(fecha, agenda.hoy, filtro));
        }}
        alCerrar={() => setCitaId(null)}
      />
      <HojaBloqueo bloqueo={bloqueo?.x ?? null} nombre={bloqueo?.b.nombre ?? ""} alCerrar={() => setBloqueoId(null)} />
      <HojaNuevoBloqueo
        abierta={bloqueando}
        alCerrar={() => setBloqueando(false)}
        fecha={agenda.fecha}
        barberos={filtro ? barberos.map((b) => ({ id: b.id, nombre: b.nombre })) : listaBarberos}
        dueno={dueno}
      />
    </div>
  );
}

type PropsColumna = {
  barbero: BarberoAgenda;
  fecha: string;
  desde: number;
  alto: number;
  horas: number[];
  minutoAhora: number | null;
  varias: boolean;
  alAbrirCita: (id: string) => void;
  alAbrirBloqueo: (id: string) => void;
};

function Columna({ barbero, fecha, desde, alto, horas, minutoAhora, varias, alAbrirCita, alAbrirBloqueo }: PropsColumna) {
  const aMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const activas = barbero.citas.filter((c) => c.estado !== "no_llego").length;
  return (
    <section aria-label={barbero.nombre} className={`flex-1 border-l border-concreto ${varias ? "min-w-64" : "min-w-56"}`}>
      <h2
        className="sticky top-0 z-[15] flex items-center justify-between gap-2 border-b border-concreto bg-blanco px-3 font-bold"
        style={{ height: ALTO_ENCABEZADO }}
      >
        <span className="truncate">{barbero.nombre}</span>
        <span className="cifras text-sm font-normal text-navaja">
          {activas} {activas === 1 ? "cita" : "citas"}
        </span>
      </h2>
      {/* Fuera del horario: fondo gris rayado; dentro del horario: blanco. */}
      <div
        className="relative"
        style={{
          height: alto,
          backgroundImage:
            "repeating-linear-gradient(135deg, var(--color-concreto) 0 6px, var(--color-blanco) 6px 12px)",
        }}
      >
        {barbero.horario.map((h) => (
          <div
            key={h.inicio}
            className="absolute inset-x-0 bg-blanco"
            style={{ top: (aMin(h.inicio) - desde) * PX, height: (aMin(h.fin) - aMin(h.inicio)) * PX }}
          />
        ))}
        {horas.map((m) => (
          <div key={m} className="absolute inset-x-0 border-t border-concreto" style={{ top: (m - desde) * PX }} />
        ))}
        {barbero.horario.length === 0 && barbero.citas.length === 0 && (
          <p className="absolute inset-x-3 top-3 rounded-control bg-blanco px-3 py-2 text-sm text-navaja ring-1 ring-concreto">
            Sin horario este día
          </p>
        )}
        {barbero.bloqueos.map((b) => (
          <BloqueBloqueo key={b.id} bloqueo={b} fecha={fecha} desde={desde} alAbrir={() => alAbrirBloqueo(b.id)} />
        ))}
        {barbero.citas.map((c) => (
          <BloqueCita key={c.id} cita={c} desde={desde} alAbrir={() => alAbrirCita(c.id)} />
        ))}
        {minutoAhora !== null && minutoAhora >= desde && (
          <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-rojo" style={{ top: (minutoAhora - desde) * PX }} />
        )}
      </div>
    </section>
  );
}

function BloqueBloqueo({ bloqueo, fecha, desde, alAbrir }: { bloqueo: Bloqueo; fecha: string; desde: number; alAbrir: () => void }) {
  const t = tramoEnElDia(bloqueo.inicio, bloqueo.fin, fecha);
  const inicioDia = instanteBogota(fecha, "00:00");
  const top = Math.max(0, (t.desde - desde) * PX);
  const alto = Math.max(24, (t.hasta - Math.max(t.desde, desde)) * PX);
  return (
    <button
      type="button"
      onClick={alAbrir}
      className="absolute inset-x-1 overflow-hidden rounded-control px-2 py-1 text-left text-sm font-bold text-asfalto ring-1 ring-aro"
      style={{
        top,
        height: alto,
        backgroundImage: "repeating-linear-gradient(45deg, var(--color-aro) 0 2px, var(--color-concreto) 2px 10px)",
      }}
      aria-label={`Bloqueo: ${bloqueo.motivo}`}
    >
      <span className="rounded bg-blanco px-1">{bloqueo.motivo}</span>
      {t.desde > 0 && t.hasta < 1440 && (
        <span className="cifras ml-1 rounded bg-blanco px-1 text-xs font-normal">
          {formatearHora(new Date(inicioDia.getTime() + t.desde * 60_000))}
        </span>
      )}
    </button>
  );
}

const ESTILO_CITA: Record<CitaPanel["estado"], string> = {
  reservada: "bg-blanco ring-1 ring-aro border-l-4 border-llanta",
  en_curso: "bg-llanta text-blanco border-l-4 border-rojo",
  completada: "bg-concreto text-navaja ring-1 ring-aro border-l-4 border-correcto",
  no_llego: "bg-blanco text-navaja ring-1 ring-aro border-l-4 border-dashed border-aro",
  cancelada: "hidden",
};

function BloqueCita({ cita, desde, alAbrir }: { cita: CitaPanel; desde: number; alAbrir: () => void }) {
  const inicio = minutoDelDia(cita.inicio);
  const alto = Math.max(28, cita.duracionMin * PX - 2);
  const corto = alto < 56;
  const nombre = cita.cliente ? cita.cliente.nombre : "Sin registrar";
  const hora = formatearHora(new Date(cita.inicio));
  return (
    <button
      type="button"
      onClick={alAbrir}
      className={`absolute inset-x-1 z-[5] overflow-hidden rounded-control px-2 py-1 text-left leading-tight hover:z-[6] hover:shadow-md ${ESTILO_CITA[cita.estado]}`}
      style={{ top: (inicio - desde) * PX + 1, height: alto }}
      aria-label={`${hora}, ${nombre}, ${cita.servicios.map((s) => s.nombre).join(" + ")}, ${NOMBRE_ESTADO[cita.estado]}`}
    >
      <span className="flex items-baseline gap-2">
        <span className="cifras shrink-0 text-xs font-bold">{hora.split(" ")[0]}</span>
        <span className="truncate font-bold">{nombre}</span>
        {cita.estado !== "reservada" && <span className="ml-auto shrink-0 text-xs">{NOMBRE_ESTADO[cita.estado]}</span>}
      </span>
      {!corto && <span className="block truncate text-sm">{cita.servicios.map((s) => s.nombre).join(" + ")}</span>}
    </button>
  );
}
