"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { agendarCita } from "@/app/panel/acciones";
import { formatearPesos } from "@/lib/dinero";
import type { ClienteCobro, HoraPanel, PreparacionCobro } from "@/lib/panel/tipos";
import { formatearFechaLarga, formatearHora, fechaNegocio } from "@/lib/tiempo";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { SelectorCliente } from "./SelectorCliente";
import { SelectorDiaHora } from "./SelectorDiaHora";

const MAX_SERVICIOS = 5;

type Props = { prep: PreparacionCobro; fechaInicial: string };

/** Agendar una cita desde el panel: cliente, servicios, día y hora libre. */
export function FlujoAgendar({ prep, fechaInicial }: Props) {
  const router = useRouter();
  const id = useId();
  const [cliente, setCliente] = useState<ClienteCobro | null>(null);
  const [servicios, setServicios] = useState<string[]>([]);
  const [hora, setHora] = useState<HoraPanel | null>(null);
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const barbero = prep.barbero;

  function alternar(servicioId: string) {
    setHora(null);
    setServicios((s) => (s.includes(servicioId) ? s.filter((x) => x !== servicioId) : s.length < MAX_SERVICIOS ? [...s, servicioId] : s));
  }

  function agendar() {
    if (!cliente) return setError("Elige o crea el cliente.");
    if (!hora || !barbero) return setError("Elige la hora.");
    setError(null);
    iniciar(async () => {
      const r = await agendarCita({
        barberoId: barbero.id,
        clienteId: cliente.id,
        servicios,
        inicio: hora.inicio,
        ...(notas.trim() ? { notas: notas.trim() } : {}),
      });
      if (!r.ok) {
        setError(r.error);
        setHora(null);
        return;
      }
      const fecha = fechaNegocio(new Date(r.datos.cita.inicio));
      router.push(fecha === prep.fecha ? "/panel" : `/panel?fecha=${fecha}`);
    });
  }

  return (
    <div className="mx-auto max-w-lg space-y-5 pb-28">
      <div className="flex items-center gap-3">
        <Link href="/panel" className={botonSecundario} aria-label="Volver a la agenda">
          ‹
        </Link>
        <h1 className="font-display text-3xl font-bold uppercase leading-none">Agendar</h1>
      </div>

      {prep.barberos.length > 0 ? (
        <div role="group" aria-label="Barbero" className="flex flex-wrap gap-2">
          {prep.barberos.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={b.id === barbero?.id}
              onClick={() => b.id !== barbero?.id && router.replace(`/panel/agendar?barbero=${b.id}&fecha=${fechaInicial}`)}
              className={botonOpcion(b.id === barbero?.id)}
            >
              {b.nombre}
            </button>
          ))}
        </div>
      ) : (
        barbero && (
          <p className="text-navaja">
            Barbero: <span className="font-bold text-llanta">{barbero.nombre}</span>
          </p>
        )
      )}

      <SelectorCliente cliente={cliente} alElegir={setCliente} />

      <section aria-labelledby={`${id}-servicios`} className="space-y-2">
        <h2 id={`${id}-servicios`} className={etiqueta}>
          Servicios
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {prep.servicios.map((s) => {
            const elegido = servicios.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={elegido}
                onClick={() => alternar(s.id)}
                className={`${botonOpcion(elegido)} flex-col !items-start text-left`}
              >
                <span className="font-bold leading-tight">{s.nombre}</span>
                <span className={`cifras text-sm ${elegido ? "" : "text-navaja"}`}>
                  {formatearPesos(s.precio)} · {s.duracionMin} min
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {servicios.length > 0 && barbero && (
        <section aria-label="Día y hora">
          <SelectorDiaHora
            hoy={prep.fecha}
            fechaInicial={fechaInicial}
            consulta={{ servicios }}
            barberoId={barbero.id}
            elegida={hora?.inicio ?? null}
            alElegir={setHora}
          />
        </section>
      )}

      {hora && (
        <div>
          <label htmlFor={`${id}-notas`} className={etiqueta}>
            Notas
          </label>
          <input id={`${id}-notas`} value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={300} className={campo} />
        </div>
      )}

      {error && <Aviso>{error}</Aviso>}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-blanco/95 px-3 py-3 shadow-[0_-2px_12px_rgb(0_0_0/0.08)] backdrop-blur">
        <div className="mx-auto max-w-lg">
          <button type="button" disabled={pendiente || !hora || !cliente} onClick={agendar} className={`${botonPrincipal} w-full text-lg`}>
            {pendiente
              ? "Agendando…"
              : hora
                ? `Agendar ${formatearFechaLarga(new Date(hora.inicio))}, ${formatearHora(new Date(hora.inicio))}`
                : "Agendar"}
          </button>
        </div>
      </div>
    </div>
  );
}
