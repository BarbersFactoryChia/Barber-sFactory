"use client";

import { useState, useTransition, type FormEvent } from "react";
import { crearBloqueo, quitarBloqueo } from "@/app/panel/acciones";
import { sumarDias } from "@/lib/panel/agenda";
import type { Bloqueo } from "@/lib/panel/tipos";
import { DESFASE_BOGOTA, formatearFechaLarga, formatearHora } from "@/lib/tiempo";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPeligro, botonPrincipal, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";

const TIPOS = ["Almuerzo", "Ausencia", "Día libre", "Otro"] as const;
const TODOS = "todos";
type Tipo = (typeof TIPOS)[number];

type PropsNuevo = {
  abierta: boolean;
  alCerrar: () => void;
  fecha: string;
  /** El dueño elige el barbero o todo el negocio; el barbero solo se bloquea a sí mismo. */
  barberos: { id: string; nombre: string }[];
  dueno: boolean;
};

/** Bloquear un tramo de la agenda: almuerzo, ausencia, día libre u otro motivo. */
export function HojaNuevoBloqueo({ abierta, alCerrar, fecha, barberos, dueno }: PropsNuevo) {
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo="Bloquear">
      <FormularioBloqueo key={fecha} fecha={fecha} barberos={barberos} dueno={dueno} alCerrar={alCerrar} />
    </Hoja>
  );
}

function FormularioBloqueo({ fecha, barberos, dueno, alCerrar }: Omit<PropsNuevo, "abierta">) {
  // Id del barbero, TODOS (todo el negocio, solo el dueño) o null mientras no se elige.
  const [para, setPara] = useState<string | null>(!dueno && barberos.length === 1 ? barberos[0]!.id : null);
  const [tipo, setTipo] = useState<Tipo>("Almuerzo");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const desdeFecha = String(d.get("desdeFecha") ?? "");
    const hastaFecha = String(d.get("hastaFecha") ?? desdeFecha);
    const desde = String(d.get("desde") ?? "");
    const hasta = String(d.get("hasta") ?? "");
    const detalle = String(d.get("motivo") ?? "").trim();
    if (para === null) {
      setError("Elige a quién bloquear.");
      return;
    }
    if (!desdeFecha || (tipo === "Día libre" ? !hastaFecha : !desde || !hasta)) {
      setError(tipo === "Día libre" ? "Elige los días." : "Elige el día y las horas.");
      return;
    }
    if (tipo === "Otro" && !detalle) {
      setError("Escribe el motivo.");
      return;
    }
    const inicio = tipo === "Día libre" ? `${desdeFecha}T00:00:00${DESFASE_BOGOTA}` : `${desdeFecha}T${desde}:00${DESFASE_BOGOTA}`;
    const fin =
      tipo === "Día libre"
        ? `${sumarDias(hastaFecha, 1)}T00:00:00${DESFASE_BOGOTA}`
        : `${desdeFecha}T${hasta}:00${DESFASE_BOGOTA}`;
    if (new Date(fin) <= new Date(inicio)) {
      setError("El final debe ser después del inicio.");
      return;
    }
    setError(null);
    iniciar(async () => {
      const r = await crearBloqueo({
        barberoId: para === TODOS ? null : para,
        inicio,
        fin,
        motivo: tipo === "Otro" ? detalle : detalle ? `${tipo}: ${detalle}` : tipo,
      });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4">
      {dueno || barberos.length > 1 ? (
        <fieldset>
          <legend className={etiqueta}>Para</legend>
          <div className="flex flex-wrap gap-2">
            {barberos.map((b) => (
              <button key={b.id} type="button" aria-pressed={para === b.id} onClick={() => setPara(b.id)} className={botonOpcion(para === b.id)}>
                {b.nombre}
              </button>
            ))}
            {dueno && (
              <button type="button" aria-pressed={para === TODOS} onClick={() => setPara(TODOS)} className={botonOpcion(para === TODOS)}>
                Todo el negocio
              </button>
            )}
          </div>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className={etiqueta}>Tipo</legend>
        <div className="grid grid-cols-2 gap-2">
          {TIPOS.map((t) => (
            <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)} className={botonOpcion(tipo === t)}>
              {t}
            </button>
          ))}
        </div>
      </fieldset>

      {tipo === "Día libre" ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="desdeFecha" className={etiqueta}>
              Desde el día
            </label>
            <input id="desdeFecha" name="desdeFecha" type="date" defaultValue={fecha} className={campo} />
          </div>
          <div>
            <label htmlFor="hastaFecha" className={etiqueta}>
              Hasta el día
            </label>
            <input id="hastaFecha" name="hastaFecha" type="date" defaultValue={fecha} className={campo} />
          </div>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="desdeFecha" className={etiqueta}>
              Día
            </label>
            <input id="desdeFecha" name="desdeFecha" type="date" defaultValue={fecha} className={campo} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="desde" className={etiqueta}>
                Desde
              </label>
              <input id="desde" name="desde" type="time" step={300} className={campo} />
            </div>
            <div>
              <label htmlFor="hasta" className={etiqueta}>
                Hasta
              </label>
              <input id="hasta" name="hasta" type="time" step={300} className={campo} />
            </div>
          </div>
        </>
      )}

      <div>
        <label htmlFor="motivo" className={etiqueta}>
          {tipo === "Otro" ? "Motivo" : "Detalle"}
        </label>
        <input id="motivo" name="motivo" maxLength={150} className={campo} />
      </div>

      {error && <Aviso>{error}</Aviso>}
      <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full text-lg`}>
        {pendiente ? "Guardando…" : "Bloquear"}
      </button>
    </form>
  );
}

type PropsDetalle = { bloqueo: Bloqueo | null; nombre: string; alCerrar: () => void };

/** Un bloqueo de la agenda y el botón para quitarlo. */
export function HojaBloqueo({ bloqueo, nombre, alCerrar }: PropsDetalle) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function quitar() {
    if (!bloqueo) return;
    setError(null);
    iniciar(async () => {
      const r = await quitarBloqueo(bloqueo.id);
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  const cuando = (iso: string) => `${formatearFechaLarga(new Date(iso))}, ${formatearHora(new Date(iso))}`;
  return (
    <Hoja abierta={bloqueo !== null} alCerrar={alCerrar} titulo="Bloqueo">
      {bloqueo && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
            <dt className="text-sm text-navaja">Motivo</dt>
            <dd className="font-bold">{bloqueo.motivo}</dd>
            <dt className="text-sm text-navaja">Para</dt>
            <dd>{bloqueo.todoElNegocio ? "Todo el negocio" : nombre}</dd>
            <dt className="text-sm text-navaja">Desde</dt>
            <dd className="first-letter:uppercase">{cuando(bloqueo.inicio)}</dd>
            <dt className="text-sm text-navaja">Hasta</dt>
            <dd className="first-letter:uppercase">{cuando(bloqueo.fin)}</dd>
          </dl>
          {error && <Aviso>{error}</Aviso>}
          <button type="button" disabled={pendiente} onClick={quitar} className={`${botonPeligro} w-full`}>
            Quitar bloqueo
          </button>
        </>
      )}
    </Hoja>
  );
}
