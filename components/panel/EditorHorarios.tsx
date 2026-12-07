"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { guardarHorario } from "@/app/panel/acciones";
import type { Franja, HorarioBarbero } from "@/lib/panel/tipos";
import { esCelularColombiano, formatearTelefono, normalizarTelefono } from "@/lib/telefono";
import { Aviso } from "./Aviso";
import { botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";

// Lunes primero, domingo al final.
const DIAS = [
  { n: 1, nombre: "Lunes" },
  { n: 2, nombre: "Martes" },
  { n: 3, nombre: "Miércoles" },
  { n: 4, nombre: "Jueves" },
  { n: 5, nombre: "Viernes" },
  { n: 6, nombre: "Sábado" },
  { n: 0, nombre: "Domingo" },
] as const;

/** Horario semanal de cada barbero (sin franjas ese día, descansa), su reserva en línea y su WhatsApp. */
export function EditorHorarios({ barberos }: { barberos: HorarioBarbero[] }) {
  if (barberos.length === 0) return <Aviso tipo="aviso">No hay barberos activos.</Aviso>;
  return (
    <div className="space-y-6">
      {barberos.map((b) => (
        <HorarioDeBarbero key={b.id} barbero={b} />
      ))}
    </div>
  );
}

function HorarioDeBarbero({ barbero }: { barbero: HorarioBarbero }) {
  const id = useId();
  const [franjas, setFranjas] = useState<Franja[]>(barbero.franjas);
  const [acepta, setAcepta] = useState(barbero.aceptaReservas);
  const [whatsapp, setWhatsapp] = useState(formatearTelefono(barbero.whatsapp));
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "correcto"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  const delDia = (dia: number) => franjas.map((f, i) => ({ f, i })).filter((x) => x.f.dia === dia);

  function cambiar(i: number, campoFranja: "inicio" | "fin", valor: string) {
    setMensaje(null);
    setFranjas((fs) => fs.map((f, j) => (j === i ? { ...f, [campoFranja]: valor } : f)));
  }

  function copiarATodos(dia: number) {
    setMensaje(null);
    const base = franjas.filter((f) => f.dia === dia);
    setFranjas(DIAS.flatMap((d) => base.map((f) => ({ ...f, dia: d.n }))));
  }

  function guardar() {
    if (franjas.some((f) => !f.inicio || !f.fin)) {
      setMensaje({ tipo: "error", texto: "Completa las horas de todas las franjas." });
      return;
    }
    if (whatsapp.trim() && !esCelularColombiano(whatsapp)) {
      setMensaje({ tipo: "error", texto: "El WhatsApp debe ser un celular de 10 dígitos que empiece por 3." });
      return;
    }
    iniciar(async () => {
      const r = await guardarHorario({ barberoId: barbero.id, aceptaReservas: acepta, whatsapp: normalizarTelefono(whatsapp), franjas });
      setMensaje(r.ok ? { tipo: "correcto", texto: "Guardado." } : { tipo: "error", texto: r.error });
    });
  }

  return (
    <section aria-labelledby={`${id}-nombre`} className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-nombre`} className="font-display text-2xl font-bold uppercase leading-none">
          {barbero.nombre}
        </h2>
        <Link href={`/reservar/${barbero.slug}`} className="text-sm font-bold underline" target="_blank">
          /reservar/{barbero.slug}
        </Link>
      </div>
      <label className="toque flex items-center gap-3 font-bold">
        <input
          type="checkbox"
          checked={acepta}
          onChange={(e) => {
            setMensaje(null);
            setAcepta(e.target.checked);
          }}
          className="size-5 accent-llanta"
        />
        Recibe reservas en línea
      </label>
      <div className="max-w-xs">
        <label htmlFor={`${id}-whatsapp`} className={etiqueta}>
          WhatsApp
        </label>
        <input
          id={`${id}-whatsapp`}
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          value={whatsapp}
          onChange={(e) => {
            setMensaje(null);
            setWhatsapp(e.target.value);
          }}
          className={`${campo} cifras`}
        />
      </div>
      <ul className="divide-y divide-concreto">
        {DIAS.map((d) => {
          const lista = delDia(d.n);
          return (
            <li key={d.n} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{d.nombre}</span>
                {lista.length === 0 && <span className="text-sm text-navaja">Descansa</span>}
                <span className="ml-auto flex gap-1">
                  {lista.length > 0 && (
                    <button type="button" onClick={() => copiarATodos(d.n)} className="toque rounded-control px-2 text-sm underline">
                      Copiar a todos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMensaje(null);
                      setFranjas((fs) => [...fs, { dia: d.n, inicio: "", fin: "" }]);
                    }}
                    className="toque rounded-control px-2 text-sm font-bold underline"
                    aria-label={`Agregar franja el ${d.nombre.toLowerCase()}`}
                  >
                    + Franja
                  </button>
                </span>
              </div>
              {lista.map(({ f, i }) => (
                <div key={i} className="mt-2 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                  <input
                    type="time"
                    step={300}
                    value={f.inicio}
                    onChange={(e) => cambiar(i, "inicio", e.target.value)}
                    aria-label={`${d.nombre}: entrada`}
                    className={`${campo} cifras`}
                  />
                  <span aria-hidden="true">a</span>
                  <input
                    type="time"
                    step={300}
                    value={f.fin}
                    onChange={(e) => cambiar(i, "fin", e.target.value)}
                    aria-label={`${d.nombre}: salida`}
                    className={`${campo} cifras`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMensaje(null);
                      setFranjas((fs) => fs.filter((_, j) => j !== i));
                    }}
                    className="toque rounded-control font-bold ring-1 ring-aro"
                    aria-label={`Quitar franja del ${d.nombre.toLowerCase()}`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setFranjas(barbero.franjas);
            setAcepta(barbero.aceptaReservas);
            setWhatsapp(formatearTelefono(barbero.whatsapp));
            setMensaje(null);
          }}
          className={botonSecundario}
        >
          Deshacer
        </button>
        <button type="button" disabled={pendiente} onClick={guardar} className={`${botonPrincipal} flex-1`}>
          {pendiente ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </section>
  );
}
