"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { reservar } from "@/app/reservar/acciones";
import { Logo } from "@/components/marca/Logo";
import { MangoNavaja } from "@/components/marca/MangoNavaja";
import { enlaceWhatsappNegocio } from "@/config/brand";
import { formatearPesos } from "@/lib/dinero";
import { campoConError } from "@/lib/reserva/entradas";
import {
  mensajeCampo,
  mensajeError,
  mensajeHoraTomada,
  nombreServicios,
  textoCuando,
  textoMinutos,
  textoPrecio,
} from "@/lib/reserva/mensajes";
import type { CampoFormulario, Catalogo, HoraLibre, RespuestaCita, ResumenCita } from "@/lib/reserva/tipos";
import { AccionesCita } from "./AccionesCita";
import { SelectorHora } from "./SelectorHora";
import { TarjetaCita } from "./Tarjeta";
import { useHorasLibres } from "./useHorasLibres";

type Paso = "servicio" | "barbero" | "hora" | "datos" | "listo";

const NOMBRES: Record<Paso, string> = {
  servicio: "Servicio",
  barbero: "Barbero",
  hora: "Hora",
  datos: "Tus datos",
  listo: "Listo",
};

const TITULOS: Record<Paso, string> = {
  servicio: "¿Qué te vas a hacer?",
  barbero: "¿Con quién?",
  hora: "¿Qué día y a qué hora?",
  datos: "Tus datos",
  listo: "Tu cita quedó reservada",
};

const MAX_SERVICIOS = 5;

const botonPrincipal =
  "toque w-full rounded-control bg-llanta px-5 py-3 text-lg font-bold text-blanco disabled:bg-concreto disabled:text-navaja disabled:ring-1 disabled:ring-aro";

type Props = {
  catalogo: Catalogo;
  /** Slug del barbero cuando se entra por su enlace (/reservar/[barbero]): no se pregunta con quién. */
  barberoFijo: string | null;
};

export function FlujoReserva({ catalogo, barberoFijo }: Props) {
  const orden: Paso[] = barberoFijo ? ["servicio", "hora", "datos", "listo"] : ["servicio", "barbero", "hora", "datos", "listo"];
  const [paso, setPaso] = useState<Paso>("servicio");
  const [servicios, setServicios] = useState<string[]>([]);
  const [barbero, setBarbero] = useState<string | null>(barberoFijo);
  const [hora, setHora] = useState<HoraLibre | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const horas = useHorasLibres();

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [autorizacion, setAutorizacion] = useState(false);
  const [sitio, setSitio] = useState("");
  const [errores, setErrores] = useState<Partial<Record<CampoFormulario, string>>>({});
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ cita: ResumenCita; enlace: string } | null>(null);

  const titulo = useRef<HTMLHeadingElement>(null);
  const primeraVez = useRef(true);
  useEffect(() => {
    // Al cambiar de paso, el foco va al título para que el lector de pantalla lo anuncie.
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    titulo.current?.focus();
  }, [paso]);

  const fijo = barberoFijo ? catalogo.barberos.find((b) => b.slug === barberoFijo) : undefined;
  const elegido = catalogo.barberos.find((b) => b.slug === barbero);
  const visibles = fijo ? catalogo.servicios.filter((s) => !fijo.noHace.includes(s.id)) : catalogo.servicios;
  const seleccion = servicios
    .map((id) => catalogo.servicios.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const indice = orden.indexOf(paso);
  const ir = (p: Paso) => {
    setFallo(null);
    setPaso(p);
  };
  const siguiente = () => (orden[indice + 1] === "hora" ? irAHoras() : ir(orden[indice + 1]!));
  const atras = () => ir(orden[indice - 1]!);

  function alternarServicio(id: string) {
    setServicios((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < MAX_SERVICIOS ? [...s, id] : s));
    setHora(null);
    horas.setDisponibilidad(null);
  }

  function elegirBarbero(slug: string | null) {
    setBarbero(slug);
    setHora(null);
    horas.setDisponibilidad(null);
  }

  function irAHoras() {
    setAviso(null);
    ir("hora");
    if (!horas.disponibilidad) void horas.pedir({ servicios, barbero, fecha: undefined });
  }

  function elegirDia(fecha: string) {
    setHora(null);
    setAviso(null);
    void horas.pedir({ servicios, barbero, fecha });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!hora) return;
    const campo = campoConError({ nombre, telefono, autorizacion });
    if (campo) {
      setErrores({ [campo]: mensajeCampo(campo) });
      document.getElementById(`campo-${campo}`)?.focus();
      return;
    }
    setErrores({});
    setFallo(null);
    iniciar(async () => {
      let r: RespuestaCita;
      try {
        r = await reservar({ servicios, barbero, inicio: hora.inicio, nombre, telefono, autorizacion, sitio });
      } catch {
        r = { ok: false, error: "sin_conexion" };
      }
      if (r.ok) {
        setResultado({ cita: r.cita, enlace: r.enlace });
        setPaso("listo");
      } else if (r.error === "hora_no_disponible") {
        const quedan = (r.disponibilidad?.horas.length ?? 0) > 0;
        setAviso(mensajeHoraTomada(hora.inicio, quedan));
        if (r.disponibilidad) horas.setDisponibilidad(r.disponibilidad);
        setHora(null);
        setPaso("hora");
      } else if (r.error === "datos_invalidos" && r.campo && r.campo !== "inicio") {
        setErrores({ [r.campo]: mensajeCampo(r.campo) });
        document.getElementById(`campo-${r.campo}`)?.focus();
      } else {
        setFallo(mensajeError(r));
      }
    });
  }

  function otraReserva() {
    setServicios([]);
    setBarbero(barberoFijo);
    setHora(null);
    horas.setDisponibilidad(null);
    setResultado(null);
    setAviso(null);
    setAutorizacion(false);
    ir("servicio");
  }

  // Resumen de lo elegido para la barra inferior.
  const precioDesde = seleccion.reduce((t, s) => t + s.precio.desde, 0);
  const precioVaria = seleccion.some((s) => s.precio.desde !== s.precio.hasta);
  const minutos = {
    desde: seleccion.reduce((t, s) => t + s.minutos.desde, 0),
    hasta: seleccion.reduce((t, s) => t + s.minutos.hasta, 0),
  };
  const whatsappNegocio = enlaceWhatsappNegocio("Hola, quiero reservar una cita.");

  return (
    <div className="mx-auto max-w-md px-4 pb-40 pt-4">
      {paso !== "listo" && (
        <div className="space-y-3">
          <MangoNavaja pasos={orden.map((p) => NOMBRES[p])} actual={indice} />
          {indice > 0 && (
            <button type="button" onClick={atras} className="toque -ml-2 px-2 font-bold underline underline-offset-4">
              ← Atrás
            </button>
          )}
        </div>
      )}

      <h1 ref={titulo} tabIndex={-1} className="mt-2 font-display text-4xl font-bold uppercase leading-none">
        {TITULOS[paso]}
      </h1>
      {fijo && paso !== "listo" && <p className="mt-1 text-navaja">Con {fijo.nombre}</p>}

      {fallo && (
        <p role="alert" className="mt-4 rounded-control bg-blanco px-4 py-3 text-rojo-taller ring-1 ring-rojo-taller">
          {fallo}
        </p>
      )}

      {paso === "servicio" && (
        <fieldset className="mt-5">
          <legend className="sr-only">Servicios</legend>
          <ul className="space-y-2">
            {visibles.map((s) => {
              const marcado = servicios.includes(s.id);
              const bloqueado = !marcado && servicios.length >= MAX_SERVICIOS;
              return (
                <li key={s.id}>
                  <label
                    className={
                      "flex cursor-pointer items-start gap-3 rounded-tarjeta bg-blanco p-4 " +
                      (marcado ? "ring-2 ring-llanta" : "ring-1 ring-aro") +
                      (bloqueado ? " cursor-not-allowed opacity-60" : "")
                    }
                  >
                    <input
                      type="checkbox"
                      checked={marcado}
                      disabled={bloqueado}
                      onChange={() => alternarServicio(s.id)}
                      className="mt-1 size-5 shrink-0 accent-llanta"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-2xl font-bold uppercase leading-tight">{s.nombre}</span>
                      {s.descripcion && <span className="mt-0.5 block text-sm text-navaja">{s.descripcion}</span>}
                      <span className="cifras mt-1 block text-sm text-navaja">{textoMinutos(s.minutos)}</span>
                    </span>
                    <span className="cifras shrink-0 text-right font-bold">{textoPrecio(s.precio)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {visibles.length === 0 && (
            <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">
              Por ahora no hay servicios para reservar en línea.
            </p>
          )}
        </fieldset>
      )}

      {paso === "barbero" && (
        <fieldset className="mt-5">
          <legend className="sr-only">Barbero</legend>
          <ul className="space-y-2">
            {[null, ...catalogo.barberos].map((b) => {
              const slug = b?.slug ?? null;
              const noHace = b ? seleccion.filter((s) => b.noHace.includes(s.id)) : [];
              const deshabilitado = noHace.length > 0;
              const marcado = barbero === slug;
              return (
                <li key={slug ?? "primero"}>
                  <label
                    className={
                      "flex items-center gap-3 rounded-tarjeta bg-blanco p-4 " +
                      (marcado ? "ring-2 ring-llanta" : "ring-1 ring-aro") +
                      (deshabilitado ? " cursor-not-allowed opacity-60" : " cursor-pointer")
                    }
                  >
                    <input
                      type="radio"
                      name="barbero"
                      checked={marcado}
                      disabled={deshabilitado}
                      onChange={() => elegirBarbero(slug)}
                      className="size-5 shrink-0 accent-llanta"
                    />
                    {b ? (
                      <span
                        aria-hidden="true"
                        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-llanta font-display text-lg font-bold uppercase text-blanco"
                      >
                        {iniciales(b.nombre)}
                      </span>
                    ) : (
                      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-concreto">
                        <Logo variante="compacto" alto={28} decorativo />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{b ? b.nombre : "El primero que esté libre"}</span>
                      {deshabilitado && (
                        <span className="block text-sm text-navaja">
                          No hace {nombreServicios(noHace.map((s) => s.nombre)).toLowerCase()}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      {paso === "hora" && (
        <div className="mt-5 space-y-4">
          {!fijo && <p className="text-navaja">Con {elegido ? elegido.nombre : "el primero que esté libre"}</p>}
          {aviso && (
            <p role="alert" className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">
              {aviso}
            </p>
          )}
          {horas.fallo ? (
            <div role="alert" className="space-y-3 rounded-control bg-blanco px-4 py-3 ring-1 ring-rojo-taller">
              <p className="text-rojo-taller">{mensajeError(horas.fallo)}</p>
              <button
                type="button"
                onClick={() => void horas.pedir({ servicios, barbero, fecha: horas.disponibilidad?.fecha })}
                className="toque font-bold underline underline-offset-4"
              >
                Intentar de nuevo
              </button>
            </div>
          ) : (
            <SelectorHora
              disponibilidad={horas.disponibilidad}
              hoy={catalogo.hoy}
              cargando={horas.cargando}
              elegida={hora?.inicio ?? null}
              alElegirDia={elegirDia}
              alElegirHora={(h) => {
                setHora(h);
                setAviso(null);
              }}
            />
          )}
        </div>
      )}

      {paso === "datos" && hora && (
        <form id="form-datos" onSubmit={enviar} noValidate className="mt-5 space-y-5">
          <div className="rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
            <p className="font-bold first-letter:uppercase">{textoCuando(hora.inicio)}</p>
            <p className="text-sm text-navaja">
              {nombreServicios(seleccion.map((s) => s.nombre))} · {elegido ? elegido.nombre : "el primero que esté libre"}
            </p>
          </div>

          <div>
            <label htmlFor="campo-nombre" className="block font-bold">
              Nombre
            </label>
            <input
              id="campo-nombre"
              name="nombre"
              autoComplete="name"
              maxLength={80}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              aria-invalid={Boolean(errores.nombre)}
              aria-describedby={errores.nombre ? "error-nombre" : undefined}
              className="mt-1 block w-full rounded-control bg-blanco px-4 py-3 text-lg ring-1 ring-aro aria-invalid:ring-2 aria-invalid:ring-rojo-taller"
            />
            {errores.nombre && (
              <p id="error-nombre" className="mt-1 text-sm text-rojo-taller">
                {errores.nombre}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="campo-telefono" className="block font-bold">
              Celular
            </label>
            <input
              id="campo-telefono"
              name="telefono"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={16}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              aria-invalid={Boolean(errores.telefono)}
              aria-describedby={errores.telefono ? "error-telefono" : undefined}
              className="cifras mt-1 block w-full rounded-control bg-blanco px-4 py-3 text-lg ring-1 ring-aro aria-invalid:ring-2 aria-invalid:ring-rojo-taller"
            />
            {errores.telefono && (
              <p id="error-telefono" className="mt-1 text-sm text-rojo-taller">
                {errores.telefono}
              </p>
            )}
          </div>

          <div>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                id="campo-autorizacion"
                type="checkbox"
                checked={autorizacion}
                onChange={(e) => setAutorizacion(e.target.checked)}
                aria-invalid={Boolean(errores.autorizacion)}
                aria-describedby={errores.autorizacion ? "error-autorizacion" : undefined}
                className="mt-0.5 size-6 shrink-0 accent-llanta"
              />
              <span>
                Autorizo el tratamiento de mis datos personales según la{" "}
                <Link href="/politica-de-datos" target="_blank" className="font-bold underline underline-offset-4">
                  política de datos
                </Link>
                .
              </span>
            </label>
            {errores.autorizacion && (
              <p id="error-autorizacion" className="mt-1 text-sm text-rojo-taller">
                {errores.autorizacion}
              </p>
            )}
          </div>

          {/* Campo trampa para robots: no se ve ni se alcanza con el teclado. */}
          <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
            <label>
              Sitio web
              <input tabIndex={-1} autoComplete="off" value={sitio} onChange={(e) => setSitio(e.target.value)} />
            </label>
          </div>
        </form>
      )}

      {paso === "listo" && resultado && (
        <div className="mt-5 space-y-5">
          <TarjetaCita cita={resultado.cita} />
          <AccionesCita cita={resultado.cita} enlace={resultado.enlace} />
          {whatsappNegocio && (
            <a
              href={whatsappNegocio}
              target="_blank"
              rel="noopener noreferrer"
              className="toque flex items-center justify-center font-bold underline underline-offset-4"
            >
              Escribir a la barbería
            </a>
          )}
          <button type="button" onClick={otraReserva} className="toque w-full font-bold underline underline-offset-4">
            Hacer otra reserva
          </button>
        </div>
      )}

      {paso !== "listo" && (
        <div className="fixed inset-x-0 bottom-0 border-t border-aro bg-blanco pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-md space-y-2 px-4 py-3">
            {paso === "servicio" && seleccion.length > 0 && (
              <p className="flex justify-between gap-3 text-sm" aria-live="polite">
                <span className="min-w-0 truncate font-bold">{nombreServicios(seleccion.map((s) => s.nombre))}</span>
                <span className="cifras shrink-0">
                  {precioVaria ? "Desde " : ""}
                  {formatearPesos(precioDesde)} · {textoMinutos(minutos)}
                </span>
              </p>
            )}
            {(paso === "hora" || paso === "datos") && hora && (
              <p className="flex justify-between gap-3 text-sm" aria-live="polite">
                <span className="min-w-0 truncate font-bold first-letter:uppercase">{textoCuando(hora.inicio)}</span>
                <span className="cifras shrink-0">
                  {formatearPesos(hora.precio)} · {textoMinutos(hora.duracionMin)}
                </span>
              </p>
            )}

            {paso === "servicio" && (
              <button type="button" disabled={seleccion.length === 0} onClick={siguiente} className={botonPrincipal}>
                Continuar
              </button>
            )}
            {paso === "barbero" && (
              <button type="button" onClick={siguiente} className={botonPrincipal}>
                Continuar
              </button>
            )}
            {paso === "hora" && (
              <button type="button" disabled={!hora} onClick={siguiente} className={botonPrincipal}>
                Continuar
              </button>
            )}
            {paso === "datos" && (
              <>
                <div className="banda-llanta" data-cargando={enviando} aria-hidden="true" hidden={!enviando} />
                <button type="submit" form="form-datos" disabled={enviando} className={botonPrincipal}>
                  {enviando ? "Reservando…" : "Reservar"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** "Barbero A" → "BA" */
function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("");
}
