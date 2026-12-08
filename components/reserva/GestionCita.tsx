"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelar, mover } from "@/app/reservar/acciones";
import { formatearPesos } from "@/lib/dinero";
import { enlaceWhatsappBarbero, mensajeError, mensajeHoraTomada, textoCuando, textoMinutos } from "@/lib/reserva/mensajes";
import type { HoraLibre, RespuestaCancelar, RespuestaCita, ResumenCita } from "@/lib/reserva/tipos";
import { fechaNegocio, formatearHora } from "@/lib/tiempo";
import { AccionesCita } from "./AccionesCita";
import { EscribirleAlBarbero } from "./EscribirleAlBarbero";
import { alerta, aviso as claseAviso, botonPrincipal, botonSecundario, tituloPaso } from "./estilos";
import { IconoAtras } from "./Iconos";
import { SelectorHora } from "./SelectorHora";
import { TarjetaCita } from "./Tarjeta";
import { useHorasLibres } from "./useHorasLibres";

type Modo = "ver" | "confirmarCancelacion" | "mover";

const ESTADOS: Record<ResumenCita["estado"], string> = {
  reservada: "Reservada",
  en_curso: "En curso",
  completada: "Atendida",
  no_llego: "No llegó",
  cancelada: "Cancelada",
};

type Props = { token: string; citaInicial: ResumenCita; recienMovida: boolean };

export function GestionCita({ token, citaInicial, recienMovida }: Props) {
  const router = useRouter();
  const [cita, setCita] = useState(citaInicial);
  const [modo, setModo] = useState<Modo>("ver");
  const [fallo, setFallo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [trabajando, iniciar] = useTransition();

  const [conMismoBarbero, setConMismoBarbero] = useState(true);
  const [hora, setHora] = useState<HoraLibre | null>(null);
  const horas = useHorasLibres();
  const barbero = conMismoBarbero ? cita.barbero.slug : null;
  const hoy = fechaNegocio(new Date());

  const activa = cita.estado === "reservada";
  const whatsapp = enlaceWhatsappBarbero(
    cita,
    `Hola, ${cita.barbero.nombre}. Tengo una cita contigo el ${textoCuando(cita.inicio)} y necesito cambiarla.`,
  );

  function abrirMover() {
    setFallo(null);
    setAviso(null);
    setHora(null);
    setModo("mover");
    void horas.pedir({ token, barbero, fecha: undefined });
  }

  function cambiarBarbero(mismo: boolean) {
    setConMismoBarbero(mismo);
    setHora(null);
    void horas.pedir({ token, barbero: mismo ? cita.barbero.slug : null, fecha: horas.disponibilidad?.fecha });
  }

  function confirmarCancelacion() {
    setFallo(null);
    iniciar(async () => {
      let r: RespuestaCancelar;
      try {
        r = await cancelar(token);
      } catch {
        r = { ok: false, error: "sin_conexion" };
      }
      if (r.ok) {
        setCita(r.cita);
        setModo("ver");
      } else {
        if (r.cita) setCita(r.cita);
        setFallo(mensajeError(r));
        setModo("ver");
      }
    });
  }

  function confirmarMovimiento() {
    if (!hora) return;
    setFallo(null);
    iniciar(async () => {
      let r: RespuestaCita;
      try {
        r = await mover({ token, barbero, inicio: hora.inicio });
      } catch {
        r = { ok: false, error: "sin_conexion" };
      }
      if (r.ok) {
        // El enlace anterior ya no sirve: se pasa al nuevo y se avisa que hay que guardarlo.
        router.replace(`${r.enlace}?movida=1`);
      } else if (r.error === "hora_no_disponible") {
        setAviso(mensajeHoraTomada(hora.inicio, (r.disponibilidad?.horas.length ?? 0) > 0));
        if (r.disponibilidad) horas.setDisponibilidad(r.disponibilidad);
        setHora(null);
      } else {
        if (r.cita) setCita(r.cita);
        setFallo(mensajeError(r));
        if (r.error === "fuera_de_plazo" || r.error === "no_encontrada") setModo("ver");
      }
    });
  }

  if (modo === "mover") {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setModo("ver")} className="toque -ml-2 inline-flex items-center gap-1 px-2 font-bold">
          <IconoAtras />
          Atrás
        </button>
        <h1 className={tituloPaso}>Cambiar la hora</h1>
        <p className="text-navaja first-letter:uppercase">
          Ahora: {textoCuando(cita.inicio)} con {cita.barbero.nombre}
        </p>

        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Barbero</legend>
          {[true, false].map((mismo) => (
            <label
              key={String(mismo)}
              className={
                "toque inline-flex cursor-pointer items-center rounded-full px-4 text-sm font-bold transition-colors duration-150 [&:has(:focus-visible)]:outline-3 [&:has(:focus-visible)]:outline-offset-2 [&:has(:focus-visible)]:outline-llanta " +
                (conMismoBarbero === mismo ? "bg-llanta text-blanco" : "bg-blanco ring-[1.5px] ring-aro ring-inset hover:ring-llanta")
              }
            >
              <input
                type="radio"
                name="barbero"
                checked={conMismoBarbero === mismo}
                onChange={() => cambiarBarbero(mismo)}
                className="sr-only"
              />
              {mismo ? `Con ${cita.barbero.nombre}` : "Con el primero libre"}
            </label>
          ))}
        </fieldset>

        {aviso && (
          <p role="alert" className={claseAviso}>
            {aviso}
          </p>
        )}
        {fallo && (
          <p role="alert" className={alerta}>
            {fallo}
          </p>
        )}
        {horas.fallo ? (
          <p role="alert" className={alerta}>
            {mensajeError(horas.fallo)}
          </p>
        ) : (
          <SelectorHora
            disponibilidad={horas.disponibilidad}
            hoy={hoy}
            cargando={horas.cargando}
            elegida={hora?.inicio ?? null}
            alElegirDia={(fecha) => {
              setHora(null);
              setAviso(null);
              void horas.pedir({ token, barbero, fecha });
            }}
            alElegirHora={(h) => {
              setHora(h);
              setAviso(null);
            }}
          />
        )}

        <div className="space-y-2">
          {hora && (
            <p className="flex justify-between gap-3 text-sm" aria-live="polite">
              <span className="font-bold first-letter:uppercase">{textoCuando(hora.inicio)}</span>
              <span className="cifras">
                {formatearPesos(hora.precio)} · {textoMinutos(hora.duracionMin)}
              </span>
            </p>
          )}
          <div className="banda-llanta" data-cargando={trabajando} aria-hidden="true" hidden={!trabajando} />
          <button type="button" disabled={!hora || trabajando} onClick={confirmarMovimiento} className={botonPrincipal}>
            {trabajando ? "Cambiando…" : hora ? `Pasar a las ${formatearHora(new Date(hora.inicio))}` : "Elige una hora"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className={tituloPaso}>Tu cita</h1>
        <span
          className={
            "rounded-full px-3 py-1 text-sm font-bold " +
            (activa ? "bg-llanta text-blanco" : "bg-concreto text-navaja ring-1 ring-aro")
          }
        >
          {ESTADOS[cita.estado]}
        </span>
      </div>

      {recienMovida && activa && (
        <p role="status" className={claseAviso}>
          Cambiamos tu cita. El enlace anterior ya no sirve: guarda este.
        </p>
      )}
      {fallo && (
        <p role="alert" className={alerta}>
          {fallo}
        </p>
      )}

      <TarjetaCita cita={cita} tachada={cita.estado === "cancelada"} />

      {activa && cita.puedeCambiar && modo === "ver" && (
        <div className="space-y-3">
          <button type="button" onClick={abrirMover} className={botonPrincipal}>
            Cambiar la hora
          </button>
          <button type="button" onClick={() => setModo("confirmarCancelacion")} className={botonSecundario}>
            Cancelar la cita
          </button>
        </div>
      )}

      {activa && modo === "confirmarCancelacion" && (
        <div role="group" aria-labelledby="pregunta-cancelar" className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-2 ring-rojo-taller">
          <p id="pregunta-cancelar" className="font-bold">
            ¿Cancelar la cita del {textoCuando(cita.inicio)}?
          </p>
          <div className="banda-llanta" data-cargando={trabajando} aria-hidden="true" hidden={!trabajando} />
          <button
            type="button"
            disabled={trabajando}
            onClick={confirmarCancelacion}
            className="toque inline-flex w-full items-center justify-center rounded-full bg-rojo-taller px-6 py-3 font-display text-2xl leading-none font-extrabold text-blanco uppercase transition-colors duration-150 hover:bg-llanta disabled:cursor-wait disabled:opacity-60"
          >
            {trabajando ? "Cancelando…" : "Sí, cancelar"}
          </button>
          <button type="button" disabled={trabajando} onClick={() => setModo("ver")} className={botonSecundario}>
            No, mantenerla
          </button>
        </div>
      )}

      {activa && !cita.puedeCambiar && (
        <p className={claseAviso}>
          Ya no se puede cambiar en línea porque falta poco para la cita.
          {whatsapp && (
            <>
              {" "}
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-4">
                Escríbele a {cita.barbero.nombre} por WhatsApp
              </a>
              .
            </>
          )}
        </p>
      )}

      {activa && cita.puedeCambiar && (
        <p className="text-sm text-navaja first-letter:uppercase">Puedes cambiarla o cancelarla hasta el {textoCuando(cita.cambiosHasta)}</p>
      )}

      {activa && recienMovida && <AccionesCita cita={cita} enlace={`/cita/${token}`} />}

      {activa && cita.puedeCambiar && <EscribirleAlBarbero cita={cita} />}

      {!activa && (
        <Link href="/reservar" className={botonPrincipal}>
          Reservar otra cita
        </Link>
      )}
    </div>
  );
}
