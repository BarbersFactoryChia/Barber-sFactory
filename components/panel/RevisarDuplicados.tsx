"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { descartarDuplicado, fusionarClientes } from "@/app/panel/acciones";
import { diaYMes, fechaConAnio } from "@/lib/panel/formato";
import type { ClienteComparado, Duplicados } from "@/lib/panel/tipos";
import { formatearTelefono } from "@/lib/telefono";
import { Aviso } from "./Aviso";
import { botonPrincipal, botonSecundario } from "./estilos";
import { Hoja } from "./Hoja";
import { Titulo, Vacio } from "./Piezas";

type Sugerencia = Duplicados["sugerencias"][number];

const AUTORIZACION = { otorgada: "Autorizó", pendiente: "Pendiente", denegada: "No autorizó", revocada: "Retiró la autorización" } as const;

/** Clientes que parecen la misma persona (nombre parecido y mismo celular, por ejemplo). Se fusionan a mano. */
export function RevisarDuplicados({ datos }: { datos: Duplicados }) {
  const [fusion, setFusion] = useState<{ s: Sugerencia; queda: ClienteComparado; sale: ClienteComparado } | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function descartar(s: Sugerencia) {
    setError(null);
    iniciar(async () => {
      const r = await descartarDuplicado(s.id);
      if (r.ok) setHecho(`Listo: ${s.a.nombre} y ${s.b.nombre} quedan como personas distintas.`);
      else setError(r.error);
    });
  }

  function fusionar() {
    if (!fusion) return;
    setError(null);
    iniciar(async () => {
      const r = await fusionarClientes({ conservarId: fusion.queda.id, fusionarId: fusion.sale.id });
      if (r.ok) {
        setHecho(`Listo: el historial de ${fusion.sale.nombre} quedó en la ficha de ${fusion.queda.nombre}.`);
        setFusion(null);
      } else setError(r.error);
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/panel/clientes" className="toque -ml-2 inline-flex items-center rounded-control px-2 text-sm font-bold text-navaja hover:text-llanta">
        ‹ Clientes
      </Link>
      <Titulo detalle={datos.total > 0 ? `${datos.total} por revisar` : undefined}>Clientes repetidos</Titulo>
      {hecho && <Aviso tipo="correcto">{hecho}</Aviso>}
      {error && <Aviso>{error}</Aviso>}
      {datos.sugerencias.length === 0 ? (
        <Vacio
          accion={
            <Link href="/panel/clientes" className={botonSecundario}>
              Ver clientes
            </Link>
          }
        >
          No hay clientes repetidos por revisar.
        </Vacio>
      ) : (
        <ul className="space-y-4">
          {datos.sugerencias.map((s) => (
            <li key={s.id} className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
              <p className="text-sm font-bold text-navaja">{s.motivo}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[s.a, s.b].map((c, i) => (
                  <div key={c.id} className="space-y-2 rounded-control bg-concreto p-3">
                    <Comparado cliente={c} />
                    <button
                      type="button"
                      disabled={pendiente}
                      onClick={() => setFusion({ s, queda: c, sale: i === 0 ? s.b : s.a })}
                      className={`${botonSecundario} w-full`}
                    >
                      Quedarse con esta ficha
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" disabled={pendiente} onClick={() => descartar(s)} className="toque text-sm font-bold underline">
                No son la misma persona
              </button>
            </li>
          ))}
        </ul>
      )}

      <Hoja abierta={fusion !== null} alCerrar={() => setFusion(null)} titulo="Unir fichas">
        {fusion && (
          <div className="space-y-4">
            <p>
              Queda la ficha de <span className="font-bold">{fusion.queda.nombre}</span>. Las visitas y citas de{" "}
              <span className="font-bold">{fusion.sale.nombre}</span> pasan a ella; el celular, el cumpleaños y las notas que falten se
              completan con los de la otra. Esto no se puede deshacer.
            </p>
            {error && <Aviso>{error}</Aviso>}
            <button type="button" disabled={pendiente} onClick={fusionar} className={`${botonPrincipal} w-full`}>
              {pendiente ? "Uniendo…" : "Unir fichas"}
            </button>
          </div>
        )}
      </Hoja>
    </div>
  );
}

function Comparado({ cliente: c }: { cliente: ClienteComparado }) {
  return (
    <dl className="space-y-1 text-sm">
      <dt className="sr-only">Nombre</dt>
      <dd className="text-base font-bold">
        <Link href={`/panel/clientes/${c.id}`} className="underline-offset-2 hover:underline">
          {c.nombre}
        </Link>
      </dd>
      <dt className="sr-only">Celular</dt>
      <dd className="cifras">{c.telefono ? formatearTelefono(c.telefono) : <span className="font-ui text-navaja">Sin celular</span>}</dd>
      <dt className="sr-only">Datos</dt>
      <dd className="text-navaja">
        {c.visitas} {c.visitas === 1 ? "visita" : "visitas"}
        {c.ultimaVisita && <> · última {fechaConAnio(c.ultimaVisita)}</>}
        {c.cumple && <> · cumple {diaYMes(c.cumple.dia, c.cumple.mes)}</>}
      </dd>
      <dd className="text-navaja">
        {AUTORIZACION[c.autorizacion]}
        {c.barberos && <> · {c.barberos}</>}
      </dd>
    </dl>
  );
}
