"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { canjearFidelidad, guardarCliente, registrarAutorizacion } from "@/app/panel/acciones";
import { formatearPesos } from "@/lib/dinero";
import { diaDe, diaYMes, fechaConAnio, fechaCorta, haceDias, horaDe } from "@/lib/panel/formato";
import type { EstadoFidelidad, FichaCliente as Ficha } from "@/lib/panel/tipos";
import { enlaceWhatsapp, formatearTelefono } from "@/lib/telefono";
import { Aviso } from "./Aviso";
import { botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { Dato, Insignia, Seccion, Titulo, Vacio } from "./Piezas";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const AUTORIZACION = {
  otorgada: { texto: "Autorizó sus datos", tono: "verde" },
  pendiente: { texto: "Autorización pendiente", tono: "aviso" },
  denegada: { texto: "No autorizó sus datos", tono: "rojo" },
  revocada: { texto: "Retiró la autorización", tono: "rojo" },
} as const;

const ESTADO_CITA = { reservada: "Reservada", en_curso: "En curso", completada: "Atendida", cancelada: "Cancelada", no_llego: "No llegó" } as const;

export function FichaCliente({ ficha, fidelidad }: { ficha: Ficha; fidelidad: EstadoFidelidad }) {
  const router = useRouter();
  const { cliente: c, resumen: r, dueno } = ficha;
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canje, setCanje] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const whatsapp = dueno && c.telefonoValido ? enlaceWhatsapp(c.telefono, `Hola ${c.nombre.split(" ")[0]}, `) : null;
  const citasProximas = ficha.citas.filter((x) => x.estado === "reservada" || x.estado === "en_curso");

  function autorizar(decision: "otorgada" | "denegada") {
    iniciar(async () => {
      const res = await registrarAutorizacion({ clienteId: c.id, decision });
      if (res.ok) router.refresh();
      else setError(res.error);
    });
  }

  function canjear() {
    iniciar(async () => {
      const res = await canjearFidelidad(c.id);
      if (!res.ok) return setError(res.error);
      setCanje(res.datos.premio);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Link href="/panel/clientes" className="toque -ml-2 inline-flex items-center rounded-control px-2 text-sm font-bold text-navaja hover:text-llanta">
          ‹ Clientes
        </Link>
        <Titulo
          detalle={
            <span className="cifras">
              {c.telefono ? formatearTelefono(c.telefono) : c.telefonoFinal ? `···${c.telefonoFinal}` : <span className="font-ui">Sin celular</span>}
              {c.cumpleDia && c.cumpleMes && <span className="font-ui"> · cumple el {diaYMes(c.cumpleDia, c.cumpleMes)}</span>}
            </span>
          }
          accion={
            <div className="flex flex-wrap gap-2">
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noopener" className={botonSecundario}>
                  WhatsApp
                </a>
              )}
              <button type="button" onClick={() => setEditando(true)} className={botonSecundario}>
                {dueno ? "Editar" : "Notas"}
              </button>
            </div>
          }
        >
          {c.nombre}
        </Titulo>
        <div className="flex flex-wrap gap-2">
          {c.autorizacion && <Insignia tono={AUTORIZACION[c.autorizacion].tono}>{AUTORIZACION[c.autorizacion].texto}</Insignia>}
          {c.fusionados > 0 && <Insignia>Unido con {c.fusionados} {c.fusionados === 1 ? "ficha repetida" : "fichas repetidas"}</Insignia>}
        </div>
      </div>

      {dueno && c.autorizacion === "pendiente" && (
        <div className="space-y-2 rounded-tarjeta bg-aviso-fondo px-4 py-3 text-aviso-texto">
          <p className="font-bold">
            Sin autorización de datos no entra en campañas ·{" "}
            <a href="/politica-de-datos" target="_blank" rel="noopener" className="underline">
              política
            </a>
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={pendiente} onClick={() => autorizar("otorgada")} className={`${botonSecundario} flex-1 text-llanta`}>
              Autoriza
            </button>
            <button type="button" disabled={pendiente} onClick={() => autorizar("denegada")} className={`${botonSecundario} flex-1 text-llanta`}>
              No autoriza
            </button>
          </div>
        </div>
      )}

      {error && <Aviso>{error}</Aviso>}
      {canje && <Aviso tipo="correcto">Premio entregado: {canje}. La tarjeta vuelve a empezar.</Aviso>}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Dato oscuro etiqueta="Visitas" valor={r.visitas} detalle={r.primeraVisita ? `desde ${fechaConAnio(r.primeraVisita)}` : undefined} />
        <Dato
          etiqueta="Última visita"
          valor={r.diasSinVenir === null ? "—" : haceDias(r.diasSinVenir)}
          detalle={r.ultimaVisita ? fechaCorta(r.ultimaVisita) : undefined}
        />
        <Dato etiqueta="Viene cada" valor={r.frecuenciaDias ? `${r.frecuenciaDias} días` : "—"} />
        {r.gastoTotal !== null && (
          <Dato etiqueta="Ha gastado" valor={formatearPesos(r.gastoTotal)} detalle={r.ticketPromedio ? `${formatearPesos(r.ticketPromedio)} por visita` : undefined} />
        )}
      </div>

      {fidelidad.activa && <Tarjeta fidelidad={fidelidad} pendiente={pendiente} alCanjear={canjear} />}

      {c.notas && (
        <Seccion titulo="Notas" id="ficha-notas">
          <p className="whitespace-pre-line rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">{c.notas}</p>
        </Seccion>
      )}

      {citasProximas.length > 0 && (
        <Seccion titulo="Próximas citas" id="ficha-citas">
          <ul className="divide-y divide-concreto rounded-tarjeta bg-blanco ring-1 ring-aro">
            {citasProximas.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <span>
                  <span className="font-bold">{diaDe(x.inicio)}</span> · <span className="cifras">{horaDe(x.inicio)}</span>
                </span>
                <span className="text-navaja">{x.barbero}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {(ficha.servicios.length > 0 || ficha.barberos.length > 0) && (
        <div className="grid gap-6 sm:grid-cols-2">
          {ficha.servicios.length > 0 && (
            <Seccion titulo="Lo que más pide" id="ficha-servicios">
              <ul className="flex flex-wrap gap-2">
                {ficha.servicios.map((s) => (
                  <li key={s.nombre} className="rounded-full bg-blanco px-3 py-1 ring-1 ring-aro">
                    {s.nombre} <span className="cifras text-navaja">×{s.veces}</span>
                  </li>
                ))}
              </ul>
            </Seccion>
          )}
          {ficha.barberos.length > 0 && (
            <Seccion titulo="Lo atiende" id="ficha-barberos">
              <ul className="flex flex-wrap gap-2">
                {ficha.barberos.map((b) => (
                  <li key={b.nombre} className="rounded-full bg-blanco px-3 py-1 ring-1 ring-aro">
                    {b.nombre} <span className="cifras text-navaja">×{b.visitas}</span>
                  </li>
                ))}
              </ul>
            </Seccion>
          )}
        </div>
      )}

      {ficha.duplicados.length > 0 && (
        <Seccion titulo="¿Es la misma persona?" id="ficha-duplicados">
          <ul className="space-y-2">
            {ficha.duplicados.map((d) => (
              <li key={d.sugerenciaId}>
                <Link
                  href="/panel/clientes/duplicados"
                  className="toque flex items-center justify-between gap-3 rounded-tarjeta bg-aviso-fondo px-4 py-2 text-aviso-texto"
                >
                  <span>
                    <span className="font-bold">{d.otro.nombre}</span>
                    {d.otro.telefonoFinal && <span className="cifras"> ···{d.otro.telefonoFinal}</span>} · {d.motivo}
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion titulo="Historial" id="ficha-historial">
        {ficha.visitas.length === 0 ? (
          <Vacio>Todavía no tiene visitas cobradas.</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {ficha.visitas.map((v) => (
              <li key={v.id} className="flex items-start gap-3 px-4 py-2.5">
                <span className="w-24 shrink-0 text-sm">
                  <span className="block font-bold">{fechaCorta(v.fecha)}</span>
                  <span className="cifras text-navaja">{v.fecha.slice(0, 4)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block ${v.estado === "anulada" ? "text-navaja line-through" : ""}`}>{v.detalle}</span>
                  <span className="text-sm text-navaja">
                    {v.barbero} · N.º {v.numero}
                  </span>
                </span>
                {v.estado === "anulada" ? (
                  <Insignia tono="rojo">Anulada</Insignia>
                ) : (
                  <span className="cifras shrink-0 font-bold">{formatearPesos(v.total)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      {ficha.citas.some((x) => x.estado === "cancelada" || x.estado === "no_llego") && (
        <p className="text-sm text-navaja">
          Citas sin atender:{" "}
          {ficha.citas
            .filter((x) => x.estado === "cancelada" || x.estado === "no_llego")
            .map((x) => `${diaDe(x.inicio)} (${ESTADO_CITA[x.estado].toLowerCase()})`)
            .join(" · ")}
        </p>
      )}

      {editando && <HojaEditar ficha={ficha} alCerrar={() => setEditando(false)} />}
    </div>
  );
}

function Tarjeta({ fidelidad, pendiente, alCanjear }: { fidelidad: Extract<EstadoFidelidad, { activa: true }>; pendiente: boolean; alCanjear: () => void }) {
  const sellos = Math.min(fidelidad.visitas, fidelidad.cada);
  return (
    <section aria-label="Tarjeta de sellos" className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase leading-none">Tarjeta de sellos</h2>
        <p className="text-sm text-navaja">
          Premio: <span className="font-bold text-llanta">{fidelidad.premio}</span>
        </p>
      </div>
      <ol className="flex flex-wrap gap-1.5" aria-label={`${sellos} de ${fidelidad.cada} visitas`}>
        {Array.from({ length: fidelidad.cada }, (_, i) => (
          <li
            key={i}
            aria-hidden="true"
            className={`grid size-9 place-items-center rounded-full text-sm font-bold ${i < sellos ? "bg-llanta text-blanco" : "bg-concreto text-aro ring-1 ring-aro"}`}
          >
            {i + 1}
          </li>
        ))}
      </ol>
      {fidelidad.leToca ? (
        <button type="button" disabled={pendiente} onClick={alCanjear} className={`${botonPrincipal} w-full`}>
          Entregar premio: {fidelidad.premio}
        </button>
      ) : (
        <p className="font-bold">
          {fidelidad.faltan === 1 ? "Le falta 1 visita" : `Le faltan ${fidelidad.faltan} visitas`} para el premio.
        </p>
      )}
    </section>
  );
}

function HojaEditar({ ficha, alCerrar }: { ficha: Ficha; alCerrar: () => void }) {
  const id = useId();
  const { cliente: c, dueno } = ficha;
  const [nombre, setNombre] = useState(c.nombre);
  const [telefono, setTelefono] = useState(c.telefono ?? "");
  const [dia, setDia] = useState(c.cumpleDia ? String(c.cumpleDia) : "");
  const [mes, setMes] = useState(c.cumpleMes ? String(c.cumpleMes) : "");
  const [notas, setNotas] = useState(c.notas ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (dueno && (dia === "") !== (mes === "")) return setError("Para el cumpleaños escribe el día y elige el mes.");
    iniciar(async () => {
      const r = await guardarCliente(
        dueno
          ? {
              id: c.id,
              nombre: nombre.trim(),
              telefono: telefono.trim(),
              cumpleDia: dia ? Number(dia) : null,
              cumpleMes: mes ? Number(mes) : null,
              notas: notas.trim(),
            }
          : { id: c.id, notas: notas.trim() },
      );
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  return (
    <Hoja abierta alCerrar={alCerrar} titulo={dueno ? "Editar cliente" : "Notas del cliente"}>
      <form onSubmit={guardar} className="space-y-4">
        {dueno && (
          <>
            <div>
              <label htmlFor={`${id}-nombre`} className={etiqueta}>
                Nombre
              </label>
              <input id={`${id}-nombre`} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" className={campo} />
            </div>
            <div>
              <label htmlFor={`${id}-tel`} className={etiqueta}>
                Celular
              </label>
              <input
                id={`${id}-tel`}
                inputMode="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                maxLength={20}
                autoComplete="off"
                className={`${campo} cifras`}
              />
            </div>
            <fieldset className="grid grid-cols-[6rem_1fr] gap-2">
              <legend className={etiqueta}>Cumpleaños</legend>
              <div>
                <label htmlFor={`${id}-dia`} className="sr-only">
                  Día
                </label>
                <input
                  id={`${id}-dia`}
                  inputMode="numeric"
                  value={dia}
                  onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  className={`${campo} cifras text-center`}
                  aria-label="Día"
                />
              </div>
              <div>
                <label htmlFor={`${id}-mes`} className="sr-only">
                  Mes
                </label>
                <select id={`${id}-mes`} value={mes} onChange={(e) => setMes(e.target.value)} className={campo} aria-label="Mes">
                  <option value="" />
                  {MESES.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </fieldset>
          </>
        )}
        <div>
          <label htmlFor={`${id}-notas`} className={etiqueta}>
            Notas
          </label>
          <textarea id={`${id}-notas`} rows={4} value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={1000} className={campo} />
        </div>
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Guardando…" : "Guardar"}
        </button>
      </form>
    </Hoja>
  );
}
