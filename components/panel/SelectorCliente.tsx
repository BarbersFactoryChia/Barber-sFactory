"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { buscarClientes, crearCliente } from "@/app/panel/acciones";
import type { ClienteBuscado, ClienteCobro } from "@/lib/panel/tipos";
import { formatearFechaCorta, instanteBogota } from "@/lib/tiempo";
import { Aviso } from "./Aviso";
import { botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";

type Props = {
  cliente: ClienteCobro | null;
  alElegir: (cliente: ClienteCobro | null) => void;
};

/**
 * Cliente de la visita: buscar por nombre o celular (del celular solo se ven los últimos 4
 * dígitos) o crear uno nuevo con nombre y celular.
 */
export function SelectorCliente({ cliente, alElegir }: Props) {
  const id = useId();
  const [q, setQ] = useState("");
  const [resultado, setResultado] = useState<{ q: string; clientes: ClienteBuscado[]; error: string | null } | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [errorNuevo, setErrorNuevo] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const consulta = q.trim();
  const buscando = consulta.length >= 2 && resultado?.q !== consulta;

  // Busca medio segundo después de la última tecla.
  useEffect(() => {
    if (consulta.length < 2) return;
    let vigente = true;
    const t = setTimeout(async () => {
      const r = await buscarClientes(consulta);
      if (vigente) setResultado({ q: consulta, clientes: r.ok ? r.datos.clientes : [], error: r.ok ? null : r.error });
    }, 350);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [consulta]);

  function guardarNuevo(datos: FormData) {
    const nombre = String(datos.get("nombre") ?? "").trim();
    const telefono = String(datos.get("telefono") ?? "").trim();
    if (nombre.length < 2) {
      setErrorNuevo("Escribe el nombre del cliente.");
      return;
    }
    setErrorNuevo(null);
    iniciar(async () => {
      const r = await crearCliente(telefono ? { nombre, telefono } : { nombre });
      if (!r.ok) {
        setErrorNuevo(r.error);
        return;
      }
      setNuevo(false);
      setQ("");
      alElegir(r.datos.cliente);
    });
  }

  if (cliente) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
        <p>
          <span className="block text-sm text-navaja">Cliente</span>
          <span className="font-bold">{cliente.nombre}</span>
          {cliente.telefonoFinal && <span className="cifras text-navaja"> · ···{cliente.telefonoFinal}</span>}
        </p>
        <button type="button" onClick={() => alElegir(null)} className={botonSecundario}>
          Cambiar
        </button>
      </div>
    );
  }

  if (nuevo) {
    return (
      <form action={guardarNuevo} noValidate className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
        <h3 className="font-bold">Cliente nuevo</h3>
        <div>
          <label htmlFor={`${id}-nombre`} className={etiqueta}>
            Nombre
          </label>
          <input id={`${id}-nombre`} name="nombre" autoComplete="off" maxLength={80} defaultValue={/\d/.test(q) ? "" : q} className={campo} />
        </div>
        <div>
          <label htmlFor={`${id}-telefono`} className={etiqueta}>
            Celular
          </label>
          <input
            id={`${id}-telefono`}
            name="telefono"
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            defaultValue={/^[\d\s+()-]+$/.test(q) ? q : ""}
            className={campo}
          />
        </div>
        {errorNuevo && <Aviso>{errorNuevo}</Aviso>}
        <div className="flex gap-2">
          <button type="button" onClick={() => setNuevo(false)} className={botonSecundario}>
            Volver
          </button>
          <button type="submit" disabled={guardando} className={`${botonPrincipal} flex-1`}>
            {guardando ? "Guardando…" : "Guardar cliente"}
          </button>
        </div>
      </form>
    );
  }

  const clientes = consulta.length >= 2 && resultado?.q === consulta ? resultado.clientes : [];
  return (
    <div className="space-y-2">
      <label htmlFor={`${id}-buscar`} className={etiqueta}>
        Cliente
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-buscar`}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          maxLength={80}
          className={campo}
          aria-describedby={`${id}-estado`}
        />
        <button type="button" onClick={() => setNuevo(true)} className={`${botonSecundario} shrink-0`}>
          Nuevo
        </button>
      </div>
      <div id={`${id}-estado`} aria-live="polite">
        {buscando && <div className="banda-llanta" data-cargando="true" aria-hidden="true" />}
        {!buscando && resultado?.error && <Aviso>{resultado.error}</Aviso>}
        {!buscando && consulta.length >= 2 && resultado?.q === consulta && clientes.length === 0 && !resultado.error && (
          <p className="text-sm text-navaja">Sin resultados.</p>
        )}
      </div>
      {clientes.length > 0 && (
        <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {clientes.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  alElegir({ id: c.id, nombre: c.nombre, telefonoFinal: c.telefonoFinal, autorizacion: c.autorizacion });
                }}
                className="toque flex w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-concreto"
              >
                <span>
                  <span className="font-bold">{c.nombre}</span>
                  {c.telefonoFinal && <span className="cifras text-navaja"> · ···{c.telefonoFinal}</span>}
                </span>
                {c.ultimaVisita && (
                  <span className="shrink-0 text-sm text-navaja">{formatearFechaCorta(instanteBogota(c.ultimaVisita, "12:00"))}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
