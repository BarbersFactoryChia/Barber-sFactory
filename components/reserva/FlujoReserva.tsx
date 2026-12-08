"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type CSSProperties, type FormEvent } from "react";
import { reservar } from "@/app/reservar/acciones";
import { MangoNavaja } from "@/components/marca/MangoNavaja";
import { formatearPesos } from "@/lib/dinero";
import { campoConError } from "@/lib/reserva/entradas";
import {
  etiquetaDia,
  mensajeCampo,
  mensajeError,
  mensajeHoraTomada,
  nombreServicios,
  textoCuandoCorto,
  textoMinutos,
} from "@/lib/reserva/mensajes";
import type {
  BarberoTablero,
  CampoFormulario,
  Catalogo,
  HoraTablero,
  RespuestaCita,
  RespuestaTablero,
  ResumenCita,
} from "@/lib/reserva/tipos";
import { fechaNegocio, formatearFechaLarga, formatearHora, instanteBogota } from "@/lib/tiempo";
import { AccionesCita } from "./AccionesCita";
import { Encabezado } from "./Encabezado";
import { EscribirleAlBarbero } from "./EscribirleAlBarbero";
import { alerta, aviso as claseAviso, botonPrincipal, enlaceTexto, tituloPaso } from "./estilos";
import { IconoAtras, IconoMarca, IconoSiguiente } from "./Iconos";
import { HoraGrande, TiraDias } from "./Pastillas";
import { Pie } from "./Pie";
import { TableroHoras } from "./TableroHoras";
import { TarjetaCita } from "./Tarjeta";
import { useTablero } from "./useTablero";

type Paso = "hora" | "servicio" | "datos" | "listo";

const PASOS: readonly Paso[] = ["hora", "servicio", "datos", "listo"];
const NOMBRES: Record<Paso, string> = { hora: "Hora", servicio: "Servicio", datos: "Tus datos", listo: "Listo" };
const MAX_SERVICIOS = 5;

/**
 * La hora tocada en el tablero, con la fila de su barbero (servicios y precios de ese día) y la
 * fila donde se tocó (la del barbero o «El primero libre»).
 */
type Eleccion = { barbero: BarberoTablero; hora: HoraTablero; fila: string };

type Props = {
  catalogo: Catalogo;
  /** Slug del barbero cuando se entra por su enlace (/reservar/[barbero]): el tablero muestra solo su fila. */
  barberoFijo: string | null;
  /** El tablero del primer día con horas, armado en el servidor para que la página abra con las horas puestas. */
  tableroInicial: RespuestaTablero;
  /** Hora tocada en la portada (/?barbero&hora): si sigue libre, la página abre con ella elegida. */
  preeleccion?: { barbero: string; hora: string } | null;
};

function eleccionInicial(tablero: RespuestaTablero, pre: Props["preeleccion"]): Eleccion | null {
  if (!pre || !tablero.ok) return null;
  const barbero = tablero.barberos.find((b) => b.slug === pre.barbero);
  const hora = barbero?.horas.find((h) => Date.parse(h.inicio) === Date.parse(pre.hora));
  return barbero && hora ? { barbero, hora, fila: barbero.slug } : null;
}

export function FlujoReserva({ catalogo, barberoFijo, tableroInicial, preeleccion = null }: Props) {
  const hoy = catalogo.hoy;
  const [paso, setPaso] = useState<Paso>("hora");
  const t = useTablero(tableroInicial);
  const [eleccion, setEleccion] = useState<Eleccion | null>(() => eleccionInicial(tableroInicial, preeleccion));
  const [servicios, setServicios] = useState<string[]>([]);
  // Si la hora tocada en la portada ya la tomaron, se avisa y se muestran las que siguen libres.
  const [aviso, setAviso] = useState<string | null>(() =>
    preeleccion && !eleccionInicial(tableroInicial, preeleccion) && !Number.isNaN(Date.parse(preeleccion.hora))
      ? mensajeHoraTomada(preeleccion.hora, true)
      : null,
  );

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [autorizacion, setAutorizacion] = useState(false);
  const [sitio, setSitio] = useState("");
  const [errores, setErrores] = useState<Partial<Record<CampoFormulario, string>>>({});
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ cita: ResumenCita; enlace: string } | null>(null);

  const titulo = useRef<HTMLHeadingElement>(null);
  const pasoAnterior = useRef(paso);
  useEffect(() => {
    // Al cambiar de paso se vuelve arriba y el foco va al título para que el lector de pantalla lo
    // anuncie. Se compara con el paso anterior (y no con «primera vez») para que al abrir la página
    // nunca se mueva el foco, aunque el efecto corra dos veces.
    if (pasoAnterior.current === paso) return;
    pasoAnterior.current = paso;
    window.scrollTo({ top: 0 });
    titulo.current?.focus({ preventScroll: true });
  }, [paso]);

  // Servicios del barbero elegido ese día, con nombre y descripción del catálogo.
  const delCatalogo = new Map(catalogo.servicios.map((s) => [s.id, s]));
  const ofertas = (eleccion?.barbero.servicios ?? []).flatMap((s) => {
    const c = delCatalogo.get(s.id);
    return c ? [{ ...s, nombre: c.nombre, descripcion: c.descripcion }] : [];
  });
  const elegidos = ofertas.filter((o) => servicios.includes(o.id));
  const minutos = elegidos.reduce((suma, o) => suma + o.duracionMin, 0);
  const total = elegidos.reduce((suma, o) => suma + o.precio, 0);

  const ir = (p: Paso) => {
    setFallo(null);
    setPaso(p);
  };

  function elegirHora(barbero: BarberoTablero, hora: HoraTablero, fila: string) {
    setEleccion({ barbero, hora, fila });
    setAviso(null);
    // Lo que ya había escogido se conserva si ese barbero lo hace y todavía alcanza a esa hora.
    setServicios((antes) => {
      let suma = 0;
      return antes.filter((id) => {
        const s = barbero.servicios.find((x) => x.id === id);
        if (!s || suma + s.duracionMin > hora.hastaMin) return false;
        suma += s.duracionMin;
        return true;
      });
    });
  }

  function tocarHora(barbero: BarberoTablero, hora: HoraTablero, fila: string) {
    if (eleccion?.fila === fila && eleccion.hora.inicio === hora.inicio) setEleccion(null);
    else elegirHora(barbero, hora, fila);
  }

  function elegirDia(fecha: string) {
    setEleccion(null);
    setAviso(null);
    void t.pedir({ barbero: barberoFijo, fecha });
  }

  /** Salta al día de la próxima hora libre de un barbero y la deja elegida. */
  async function irAProxima(barbero: BarberoTablero, inicio: string) {
    setEleccion(null);
    setAviso(null);
    const r = await t.pedir({ barbero: barberoFijo, fecha: fechaNegocio(new Date(inicio)) });
    if (!r?.ok) return;
    const delDia = r.barberos.find((b) => b.slug === barbero.slug);
    const hora = delDia?.horas.find((h) => Date.parse(h.inicio) === Date.parse(inicio));
    if (delDia && hora) elegirHora(delDia, hora, delDia.slug);
  }

  function alternarServicio(id: string) {
    setServicios((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < MAX_SERVICIOS ? [...s, id] : s));
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!eleccion || elegidos.length === 0) return;
    const campo = campoConError({ nombre, telefono, autorizacion });
    if (campo) {
      setErrores({ [campo]: mensajeCampo(campo) });
      document.getElementById(`campo-${campo}`)?.focus();
      return;
    }
    setErrores({});
    setFallo(null);
    const { barbero, hora } = eleccion;
    const ids = elegidos.map((o) => o.id);
    iniciar(async () => {
      let r: RespuestaCita;
      try {
        r = await reservar({ servicios: ids, barbero: barbero.slug, inicio: hora.inicio, nombre, telefono, autorizacion, sitio });
      } catch {
        r = { ok: false, error: "sin_conexion" };
      }
      if (r.ok) {
        setResultado({ cita: r.cita, enlace: r.enlace });
        setPaso("listo");
      } else if (r.error === "hora_no_disponible") {
        // Alguien la tomó mientras tanto: de vuelta al tablero de ese día, ya actualizado.
        setAviso(mensajeHoraTomada(hora.inicio, true));
        setEleccion(null);
        setPaso("hora");
        void t.pedir({ barbero: barberoFijo, fecha: fechaNegocio(new Date(hora.inicio)) });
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
    setEleccion(null);
    setResultado(null);
    setAviso(null);
    setAutorizacion(false);
    ir("hora");
    void t.pedir({ barbero: barberoFijo, fecha: undefined });
  }

  const indice = PASOS.indexOf(paso);
  const ancho = paso === "hora" ? "max-w-6xl" : "max-w-xl";
  const cuando = eleccion ? textoCuandoCorto(eleccion.hora.inicio, hoy) : "";

  return (
    <>
      <Encabezado cargando={t.cargando || enviando} />
      {/* Espacio al final para que la barra fija no tape el pie (solo cuando la barra está). */}
      <main className={paso === "listo" || (paso === "hora" && !eleccion) ? "pb-4" : "pb-36"}>
        {paso === "hora" && (
          <div className={`mx-auto ${ancho} px-4 pt-6 md:pt-10`}>
            <h1
              ref={titulo}
              tabIndex={-1}
              className="font-display text-[64px] leading-[0.86] font-extrabold uppercase md:text-8xl"
            >
              <span className="block md:inline">Horas</span> <span className="block text-rojo md:inline">libres</span>
            </h1>
            <LineaAhora hoy={hoy} />

            {aviso && (
              <p role="alert" className={claseAviso + " mt-5"}>
                {aviso}
              </p>
            )}

            {t.fallo ? (
              <div role="alert" className={alerta + " mt-6 space-y-1"}>
                <p>{mensajeError(t.fallo)}</p>
                {t.fallo.error === "barbero_no_disponible" && barberoFijo ? (
                  <Link href="/reservar" className={"toque inline-flex items-center text-llanta " + enlaceTexto}>
                    Ver las horas de todos los barberos
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => void t.pedir({ barbero: barberoFijo, fecha: t.tablero?.fecha })}
                    className={"toque text-llanta " + enlaceTexto}
                  >
                    Intentar de nuevo
                  </button>
                )}
              </div>
            ) : (
              t.tablero && (
                <>
                  <div className="mt-6">
                    <TiraDias dias={t.tablero.dias} hoy={hoy} elegida={t.tablero.fecha} alElegir={elegirDia} />
                  </div>
                  {!t.tablero.dias.some((d) => d.libre) && (
                    <p className={claseAviso + " mt-4"}>No quedan horas libres en los próximos días.</p>
                  )}
                  <div className="mt-4">
                    <TableroHoras
                      tablero={t.tablero}
                      cargando={t.cargando}
                      fijo={barberoFijo !== null}
                      elegida={eleccion ? { fila: eleccion.fila, inicio: eleccion.hora.inicio } : null}
                      nombreServicio={(id) => delCatalogo.get(id)?.nombre}
                      alElegirHora={tocarHora}
                      alIrAProxima={(b, inicio) => void irAProxima(b, inicio)}
                    />
                  </div>
                  {barberoFijo && (
                    <Link href="/reservar" className={"toque mt-3 inline-flex items-center " + enlaceTexto}>
                      Ver las horas de todos los barberos
                    </Link>
                  )}
                </>
              )
            )}
          </div>
        )}

        {(paso === "servicio" || paso === "datos") && eleccion && (
          <div className={`mx-auto ${ancho} px-4 pt-5`}>
            <MangoNavaja pasos={PASOS.map((p) => NOMBRES[p])} actual={indice} />
            <button
              type="button"
              onClick={() => ir(paso === "datos" ? "servicio" : "hora")}
              className="toque mt-2 -ml-2 inline-flex items-center gap-1 px-2 font-bold"
            >
              <IconoAtras />
              Atrás
            </button>
            <h1 ref={titulo} tabIndex={-1} className={tituloPaso + " mt-3"}>
              {paso === "servicio" ? "¿Qué te vas a hacer?" : "Tus datos"}
            </h1>

            {fallo && (
              <p role="alert" className={alerta + " mt-5"}>
                {fallo}
              </p>
            )}

            {paso === "servicio" && (
              <>
                <p className="mt-3 text-lg">
                  <span className="font-bold">{cuando}</span> con {eleccion.barbero.nombre}
                </p>
                <fieldset className="mt-6 border-t-2 border-llanta">
                  <legend className="sr-only">Servicios</legend>
                  {ofertas.map((o) => {
                    const marcado = servicios.includes(o.id);
                    const lleno = servicios.length >= MAX_SERVICIOS;
                    const cabe = marcado || (!lleno && minutos + o.duracionMin <= eleccion.hora.hastaMin);
                    const razon = cabe ? null : lleno ? `Máximo ${MAX_SERVICIOS} servicios` : "No alcanza a esa hora";
                    const tenue = marcado ? "text-aro" : "text-navaja";
                    return (
                      <label
                        key={o.id}
                        className={
                          "flex items-center gap-4 border-b border-aro px-3 py-4 transition-colors duration-150 [&:has(:focus-visible)]:outline-3 [&:has(:focus-visible)]:-outline-offset-4 [&:has(:focus-visible)]:outline-current " +
                          (marcado
                            ? "cursor-pointer bg-llanta text-blanco"
                            : cabe
                              ? "cursor-pointer hover:bg-blanco"
                              : "cursor-not-allowed text-navaja")
                        }
                      >
                        <input
                          type="checkbox"
                          checked={marcado}
                          disabled={!cabe}
                          onChange={() => alternarServicio(o.id)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={
                            "flex size-7 shrink-0 items-center justify-center rounded-full " +
                            (marcado ? "bg-blanco text-llanta" : "ring-2 ring-current ring-inset")
                          }
                        >
                          {marcado && <IconoMarca className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-3xl leading-none font-extrabold uppercase">{o.nombre}</span>
                          {o.descripcion && <span className={"mt-1 block text-sm " + tenue}>{o.descripcion}</span>}
                          <span className={"cifras mt-1 block text-sm " + tenue}>
                            {textoMinutos(o.duracionMin)}
                            {razon && ` · ${razon}`}
                          </span>
                        </span>
                        <span className="cifras shrink-0 text-lg font-bold">{formatearPesos(o.precio)}</span>
                      </label>
                    );
                  })}
                </fieldset>
                {ofertas.length === 0 && (
                  <p className={claseAviso + " mt-4"}>Por ahora no hay servicios para reservar en línea con este barbero.</p>
                )}
              </>
            )}

            {paso === "datos" && (
              <form id="form-datos" onSubmit={enviar} noValidate className="mt-6 space-y-6">
                <div className="flex items-end justify-between gap-4 border-y-2 border-llanta py-4">
                  <div className="min-w-0">
                    <p className="text-sm first-letter:uppercase">
                      {etiquetaDia(fechaNegocio(new Date(eleccion.hora.inicio)), hoy).completo}
                    </p>
                    <HoraGrande inicio={eleccion.hora.inicio} className="mt-0.5 text-5xl leading-none" />
                    <p className="mt-3 font-display text-2xl leading-none font-extrabold uppercase">{eleccion.barbero.nombre}</p>
                    <p className="mt-1 text-sm text-navaja">
                      {nombreServicios(elegidos.map((o) => o.nombre))} · {textoMinutos(minutos)}
                    </p>
                  </div>
                  <p className="cifras shrink-0 text-xl font-bold">{formatearPesos(total)}</p>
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
                    className="mt-1.5 block w-full rounded-control bg-blanco px-4 py-3 text-lg ring-1 ring-aro ring-inset aria-invalid:ring-2 aria-invalid:ring-rojo-taller"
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
                    className="cifras mt-1.5 block w-full rounded-control bg-blanco px-4 py-3 text-lg ring-1 ring-aro ring-inset aria-invalid:ring-2 aria-invalid:ring-rojo-taller"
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
                      <Link href="/politica-de-datos" target="_blank" className={enlaceTexto}>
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
          </div>
        )}

        {paso === "listo" && resultado && (
          <div className={`mx-auto ${ancho} px-4 pt-6`}>
            <h1 ref={titulo} tabIndex={-1} className={tituloPaso}>
              Tu cita quedó reservada
            </h1>
            <div className="mt-6 space-y-6">
              <TarjetaCita cita={resultado.cita} />
              <AccionesCita cita={resultado.cita} enlace={resultado.enlace} />
              <EscribirleAlBarbero cita={resultado.cita} />
              <button type="button" onClick={otraReserva} className={"toque w-full " + enlaceTexto}>
                Hacer otra reserva
              </button>
            </div>
          </div>
        )}

        <Pie />
      </main>

      {/* En el tablero la barra llega con la hora elegida; antes no ocupa la pantalla. */}
      {paso !== "listo" && (paso !== "hora" || eleccion) && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-aro bg-blanco pb-[env(safe-area-inset-bottom)]">
          <div
            className={
              `mx-auto flex ${ancho} flex-col gap-2.5 px-4 py-3` +
              (paso === "hora" ? " md:flex-row md:items-center md:justify-end md:gap-8" : "")
            }
          >
            <div className="min-w-0 flex-1 empty:hidden" aria-live="polite">
              {paso === "hora" && eleccion && (
                <p key={eleccion.barbero.slug + eleccion.hora.inicio} className="flex justify-between gap-3 text-sm">
                  <span className="enfoque font-bold first-letter:uppercase">{cuando}</span>
                  <span className="enfoque" style={{ "--retraso": "60ms" } as CSSProperties}>
                    {eleccion.barbero.nombre}
                  </span>
                </p>
              )}
              {paso === "servicio" &&
                (elegidos.length > 0 ? (
                  <p className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-bold">{nombreServicios(elegidos.map((o) => o.nombre))}</span>
                    <span className="cifras shrink-0">
                      {formatearPesos(total)} · {textoMinutos(minutos)}
                    </span>
                  </p>
                ) : (
                  <p className="truncate text-sm">
                    <span className="font-bold first-letter:uppercase">{cuando}</span> · {eleccion?.barbero.nombre}
                  </p>
                ))}
              {paso === "datos" && eleccion && (
                <p className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-bold">
                    {cuando} · {eleccion.barbero.nombre}
                  </span>
                  <span className="cifras shrink-0">{formatearPesos(total)}</span>
                </p>
              )}
            </div>

            {paso === "hora" && (
              <button
                type="button"
                disabled={!eleccion || t.cargando}
                onClick={() => ir("servicio")}
                className={botonPrincipal + " md:w-80 md:shrink-0"}
              >
                <span className="enfoque" style={{ "--retraso": "90ms" } as CSSProperties}>
                  Elegir servicio
                </span>
                <IconoSiguiente className="size-6" />
              </button>
            )}
            {paso === "servicio" && (
              <button
                type="button"
                disabled={elegidos.length === 0}
                onClick={() => ir("datos")}
                className={botonPrincipal}
              >
                Continuar
                <IconoSiguiente className="size-6" />
              </button>
            )}
            {paso === "datos" && (
              <button type="submit" form="form-datos" disabled={enviando} className={botonPrincipal}>
                {enviando ? "Reservando…" : "Reservar"}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const suscribirReloj = (avisar: () => void) => {
  const id = setInterval(avisar, 20_000);
  return () => clearInterval(id);
};
const horaActual = () => formatearHora(new Date());
const sinHora = () => null;

/** Debajo del título: hoy y la hora de ahora, con el punto rojo. */
function LineaAhora({ hoy }: { hoy: string }) {
  // La hora solo se conoce en el navegador (en el servidor no se pinta, para no desentonar al hidratar).
  const ahora = useSyncExternalStore(suscribirReloj, horaActual, sinHora);
  return (
    <p className="cifras mt-4 flex flex-wrap items-center gap-x-2 text-sm text-navaja">
      <span>hoy, {formatearFechaLarga(instanteBogota(hoy, "12:00"))}</span>
      {ahora && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full bg-rojo" />
            ahora {ahora}
          </span>
        </>
      )}
    </p>
  );
}
