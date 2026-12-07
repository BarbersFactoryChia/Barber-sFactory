"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { accionCita, moverCita } from "@/app/panel/acciones";
import { formatearPesos } from "@/lib/dinero";
import { enlaceRecordatorio, NOMBRE_ESTADO } from "@/lib/panel/agenda";
import type { CitaPanel, HoraPanel } from "@/lib/panel/tipos";
import { textoMinutos } from "@/lib/reserva/mensajes";
import { fechaNegocio, formatearFechaLarga, formatearHora } from "@/lib/tiempo";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPeligro, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { SelectorDiaHora } from "./SelectorDiaHora";

type Props = {
  cita: CitaPanel | null;
  nombreBarbero: string;
  /** Barberos a los que se puede pasar la cita (el dueño ve a todos; el barbero, solo a sí mismo). */
  barberos: { id: string; nombre: string }[];
  hoy: string;
  /** Al mover la cita a otro día, la agenda va a ese día. */
  alMover: (fecha: string) => void;
  alCerrar: () => void;
};

type Modo = "detalle" | "cancelar" | "mover";

export function HojaCita({ cita, nombreBarbero, barberos, hoy, alMover, alCerrar }: Props) {
  return (
    <Hoja abierta={cita !== null} alCerrar={alCerrar} titulo="Cita">
      {cita && (
        <Contenido
          key={cita.id}
          cita={cita}
          nombreBarbero={nombreBarbero}
          barberos={barberos}
          hoy={hoy}
          alMover={alMover}
          alCerrar={alCerrar}
        />
      )}
    </Hoja>
  );
}

function Contenido({ cita, nombreBarbero, barberos, hoy, alMover, alCerrar }: Props & { cita: CitaPanel }) {
  const [modo, setModo] = useState<Modo>("detalle");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [barberoDestino, setBarberoDestino] = useState(cita.barberoId);
  const [hora, setHora] = useState<HoraPanel | null>(null);

  const inicio = new Date(cita.inicio);
  const recordatorio = enlaceRecordatorio(cita, nombreBarbero);
  const activa = cita.estado === "reservada" || cita.estado === "en_curso";

  function hacer(accion: "iniciar" | "no_llego" | "cancelar" | "deshacer") {
    setError(null);
    iniciar(async () => {
      const r = await accionCita({ citaId: cita.id, accion, ...(accion === "cancelar" && motivo.trim() ? { motivo } : {}) });
      if (!r.ok) setError(r.error);
      else if (accion === "cancelar") alCerrar();
      else setModo("detalle");
    });
  }

  function mover() {
    if (!hora) return;
    setError(null);
    iniciar(async () => {
      const r = await moverCita({
        citaId: cita.id,
        inicio: hora.inicio,
        ...(barberoDestino !== cita.barberoId ? { barberoId: barberoDestino } : {}),
      });
      if (!r.ok) {
        setError(r.error);
        setHora(null);
        return;
      }
      alCerrar();
      alMover(fechaNegocio(new Date(hora.inicio)));
    });
  }

  if (modo === "mover") {
    return (
      <>
        <p className="font-bold">
          {cita.cliente?.nombre ?? "Cliente sin registrar"} · {cita.servicios.map((s) => s.nombre).join(" + ")}
        </p>
        {barberos.length > 1 && (
          <div role="group" aria-label="Barbero" className="flex flex-wrap gap-2">
            {barberos.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={b.id === barberoDestino}
                onClick={() => {
                  setBarberoDestino(b.id);
                  setHora(null);
                }}
                className={botonOpcion(b.id === barberoDestino)}
              >
                {b.nombre}
              </button>
            ))}
          </div>
        )}
        <SelectorDiaHora
          hoy={hoy}
          fechaInicial={fechaNegocio(inicio)}
          consulta={{ citaId: cita.id }}
          barberoId={barberoDestino}
          elegida={hora?.inicio ?? null}
          alElegir={setHora}
        />
        {error && <Aviso>{error}</Aviso>}
        <div className="sticky bottom-0 -mx-4 flex gap-2 bg-concreto px-4 py-3">
          <button type="button" onClick={() => setModo("detalle")} className={botonSecundario}>
            Volver
          </button>
          <button type="button" disabled={!hora || pendiente} onClick={mover} className={`${botonPrincipal} flex-1`}>
            {hora
              ? `Mover a ${formatearFechaLarga(new Date(hora.inicio))}, ${formatearHora(new Date(hora.inicio))}`
              : "Elige la nueva hora"}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
        <div className="flex items-end justify-between gap-3 bg-llanta px-4 py-3 text-blanco">
          <div>
            <p className="text-sm first-letter:uppercase">{formatearFechaLarga(inicio)}</p>
            <p className="cifras text-3xl font-bold">{formatearHora(inicio)}</p>
          </div>
          <p className="rounded-control bg-blanco px-2 py-1 text-sm font-bold text-llanta">{NOMBRE_ESTADO[cita.estado]}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 py-3">
          <dt className="text-sm text-navaja">Cliente</dt>
          <dd className="font-bold">
            {cita.cliente ? (
              <>
                {cita.cliente.nombre}
                {cita.cliente.telefonoFinal && (
                  <span className="cifras font-normal text-navaja"> · ···{cita.cliente.telefonoFinal}</span>
                )}
              </>
            ) : (
              "Sin registrar"
            )}
          </dd>
          <dt className="text-sm text-navaja">Barbero</dt>
          <dd>{nombreBarbero}</dd>
          <dt className="text-sm text-navaja">Servicio</dt>
          <dd>
            {cita.servicios.map((s) => s.nombre).join(" + ")}
            <span className="cifras text-sm text-navaja"> · {textoMinutos(cita.duracionMin)}</span>
          </dd>
          <dt className="text-sm text-navaja">Total</dt>
          <dd className="cifras font-bold">{formatearPesos(cita.total)}</dd>
          {cita.notas && (
            <>
              <dt className="text-sm text-navaja">Notas</dt>
              <dd>{cita.notas}</dd>
            </>
          )}
          <dt className="text-sm text-navaja">Origen</dt>
          <dd>{cita.origen === "web" ? "Reserva en línea" : "Panel"}</dd>
          {cita.venta && (
            <>
              <dt className="text-sm text-navaja">Venta</dt>
              <dd className="cifras">
                N.º {cita.venta.numero} · {formatearPesos(cita.venta.total)}
              </dd>
            </>
          )}
        </dl>
      </div>

      {error && <Aviso>{error}</Aviso>}

      {modo === "cancelar" ? (
        <div className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
          <div>
            <label htmlFor="motivo-cancelar" className={etiqueta}>
              Motivo de la cancelación
            </label>
            <input
              id="motivo-cancelar"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={300}
              className={campo}
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo("detalle")} className={botonSecundario}>
              Volver
            </button>
            <button type="button" disabled={pendiente} onClick={() => hacer("cancelar")} className={`${botonPeligro} flex-1`}>
              Cancelar la cita
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {activa && !cita.venta && (
            <Link href={`/panel/cobrar/${cita.id}`} className={`${botonPrincipal} col-span-2 text-lg`}>
              Cobrar
            </Link>
          )}
          {cita.estado === "reservada" && (
            <>
              <button type="button" disabled={pendiente} onClick={() => hacer("iniciar")} className={botonSecundario}>
                Iniciar
              </button>
              <button type="button" disabled={pendiente} onClick={() => hacer("no_llego")} className={botonSecundario}>
                No llegó
              </button>
              <button type="button" onClick={() => setModo("mover")} className={botonSecundario}>
                Mover
              </button>
            </>
          )}
          {(cita.estado === "en_curso" || cita.estado === "no_llego") && !cita.venta && (
            <button type="button" disabled={pendiente} onClick={() => hacer("deshacer")} className={botonSecundario}>
              Volver a reservada
            </button>
          )}
          {activa && !cita.venta && (
            <button type="button" onClick={() => setModo("cancelar")} className={botonPeligro}>
              Cancelar
            </button>
          )}
          {recordatorio && activa && (
            <a
              href={recordatorio}
              target="_blank"
              rel="noopener noreferrer"
              className={`${botonSecundario} col-span-2`}
            >
              Recordar por WhatsApp
            </a>
          )}
        </div>
      )}
    </>
  );
}
