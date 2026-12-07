"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { borrarTemporada, guardarServicio, guardarTemporada } from "@/app/panel/acciones";
import { formatearPesos } from "@/lib/dinero";
import {
  estadoTemporada,
  formDeServicio,
  formDeTemporada,
  leerServicio,
  leerTemporada,
  pesosEnCampo,
  textoRango,
  type FilaBarbero,
  type FilaTemporada,
  type FormServicio,
  type FormTemporada,
} from "@/lib/panel/servicios";
import type { CatalogoPanel, ServicioPanel, TemporadaPanel } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonPeligro, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";

type Editor = { tipo: "servicio"; servicio: ServicioPanel | null } | { tipo: "temporada"; temporada: TemporadaPanel | null } | null;

const titulo2 = "font-display text-2xl font-bold uppercase leading-none";
const lista = "divide-y divide-concreto rounded-tarjeta bg-blanco ring-1 ring-aro";
const fila = "toque flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-concreto";

/** Servicios con su precio y duración, lo que cambia por barbero y las temporadas. */
export function GestionServicios({ catalogo }: { catalogo: CatalogoPanel }) {
  const [editor, setEditor] = useState<Editor>(null);
  const cerrar = () => setEditor(null);
  const activos = catalogo.servicios.filter((s) => s.activo);
  const inactivos = catalogo.servicios.filter((s) => !s.activo);
  const elegir = (servicio: ServicioPanel) => setEditor({ tipo: "servicio", servicio });

  const titulo =
    editor?.tipo === "servicio"
      ? editor.servicio
        ? editor.servicio.nombre
        : "Nuevo servicio"
      : editor?.tipo === "temporada"
        ? editor.temporada
          ? editor.temporada.nombre
          : "Nueva temporada"
        : "";

  return (
    <div className="space-y-8">
      <section aria-labelledby="titulo-servicios" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="titulo-servicios" className={titulo2}>
            Servicios
          </h2>
          <button type="button" onClick={() => setEditor({ tipo: "servicio", servicio: null })} className={botonSecundario}>
            Nuevo servicio
          </button>
        </div>
        {activos.length === 0 ? (
          <Aviso tipo="aviso">No hay servicios activos.</Aviso>
        ) : (
          <ListaServicios servicios={activos} alElegir={elegir} />
        )}
        {inactivos.length > 0 && (
          <details className="space-y-2">
            <summary className="toque flex cursor-pointer items-center font-bold text-navaja">Inactivos ({inactivos.length})</summary>
            <ListaServicios servicios={inactivos} alElegir={elegir} />
          </details>
        )}
      </section>

      <section aria-labelledby="titulo-temporadas" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="titulo-temporadas" className={titulo2}>
            Temporadas
          </h2>
          <button type="button" onClick={() => setEditor({ tipo: "temporada", temporada: null })} className={botonSecundario}>
            Nueva temporada
          </button>
        </div>
        {catalogo.temporadas.length === 0 ? (
          <p className="text-navaja">No hay temporadas.</p>
        ) : (
          <ul className={lista}>
            {catalogo.temporadas.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setEditor({ tipo: "temporada", temporada: t })} className={fila}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{t.nombre}</span>
                    <span className="block text-sm text-navaja">
                      {textoRango(t.desde, t.hasta)}
                      {t.servicios.length > 0 && ` · ${t.servicios.length === 1 ? "Cambia 1 servicio" : `Cambian ${t.servicios.length} servicios`}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold">{estadoTemporada(t, catalogo.hoy)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Hoja abierta={editor !== null} alCerrar={cerrar} titulo={titulo}>
        {editor?.tipo === "servicio" && (
          <EditorServicio
            key={editor.servicio?.id ?? "nuevo"}
            inicial={formDeServicio(editor.servicio, catalogo.barberos)}
            alTerminar={cerrar}
          />
        )}
        {editor?.tipo === "temporada" && (
          <EditorTemporada
            key={editor.temporada?.id ?? "nueva"}
            inicial={formDeTemporada(editor.temporada, catalogo.servicios)}
            alTerminar={cerrar}
          />
        )}
      </Hoja>
    </div>
  );
}

function ListaServicios({ servicios, alElegir }: { servicios: ServicioPanel[]; alElegir: (s: ServicioPanel) => void }) {
  return (
    <ul className={lista}>
      {servicios.map((s) => {
        const distintos = s.barberos.length;
        const detalles = [
          `${s.duracionMin} min`,
          !s.enReservas && "No se reserva en línea",
          s.soloEnTemporada && "Solo en temporada",
          distintos > 0 && (distintos === 1 ? "Distinto con 1 barbero" : `Distinto con ${distintos} barberos`),
        ].filter(Boolean);
        return (
          <li key={s.id}>
            <button type="button" onClick={() => alElegir(s)} className={fila}>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{s.nombre}</span>
                <span className="block text-sm text-navaja">{detalles.join(" · ")}</span>
              </span>
              <span className="cifras shrink-0 font-bold">{formatearPesos(s.precio)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Casilla({ marcada, alCambiar, children }: { marcada: boolean; alCambiar: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="toque flex cursor-pointer items-center gap-3">
      <input type="checkbox" checked={marcada} onChange={(e) => alCambiar(e.target.checked)} className="size-5 shrink-0 accent-llanta" />
      {children}
    </label>
  );
}

function Botones({ pendiente, alCancelar }: { pendiente: boolean; alCancelar: () => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" onClick={alCancelar} className={botonSecundario}>
        Cancelar
      </button>
      <button type="submit" disabled={pendiente} className={`${botonPrincipal} flex-1`}>
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </div>
  );
}

function EditorServicio({ inicial, alTerminar }: { inicial: FormServicio; alTerminar: () => void }) {
  const id = useId();
  const [f, setF] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const poner = (cambio: Partial<FormServicio>) => {
    setError(null);
    setF((x) => ({ ...x, ...cambio }));
  };
  const ponerBarbero = (i: number, cambio: Partial<FilaBarbero>) => {
    setError(null);
    setF((x) => ({ ...x, barberos: x.barberos.map((b, j) => (j === i ? { ...b, ...cambio } : b)) }));
  };

  function guardar(e: FormEvent) {
    e.preventDefault();
    const r = leerServicio(f);
    if (!r.ok) return setError(r.error);
    iniciar(async () => {
      const g = await guardarServicio(r.datos);
      if (g.ok) alTerminar();
      else setError(g.error);
    });
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${id}-nombre`} className={etiqueta}>
          Nombre
        </label>
        <input id={`${id}-nombre`} value={f.nombre} onChange={(e) => poner({ nombre: e.target.value })} maxLength={80} className={campo} />
      </div>
      <div>
        <label htmlFor={`${id}-descripcion`} className={etiqueta}>
          Descripción
        </label>
        <textarea
          id={`${id}-descripcion`}
          value={f.descripcion}
          onChange={(e) => poner({ descripcion: e.target.value })}
          maxLength={300}
          rows={2}
          className={campo}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-precio`} className={etiqueta}>
            Precio
          </label>
          <input
            id={`${id}-precio`}
            inputMode="numeric"
            autoComplete="off"
            value={f.precio}
            onChange={(e) => poner({ precio: e.target.value })}
            maxLength={13}
            className={`${campo} cifras`}
          />
        </div>
        <div>
          <label htmlFor={`${id}-duracion`} className={etiqueta}>
            Duración (min)
          </label>
          <input
            id={`${id}-duracion`}
            inputMode="numeric"
            autoComplete="off"
            value={f.duracion}
            onChange={(e) => poner({ duracion: e.target.value })}
            maxLength={3}
            className={`${campo} cifras`}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Casilla marcada={f.enReservas} alCambiar={(v) => poner({ enReservas: v })}>
          Se reserva en línea
        </Casilla>
        <Casilla marcada={f.soloEnTemporada} alCambiar={(v) => poner({ soloEnTemporada: v })}>
          Solo en temporada
        </Casilla>
        <Casilla marcada={f.activo} alCambiar={(v) => poner({ activo: v })}>
          Activo
        </Casilla>
      </div>

      {f.barberos.length > 0 && (
        <fieldset className="space-y-3 rounded-tarjeta bg-blanco p-3 ring-1 ring-aro">
          <legend className="px-1 font-bold">Por barbero</legend>
          {f.barberos.map((b, i) => (
            <div key={b.barberoId} className="space-y-2">
              <Casilla marcada={b.hace} alCambiar={(v) => ponerBarbero(i, { hace: v })}>
                <span className="font-bold">{b.nombre}</span>
                {!b.hace && <span className="text-sm text-navaja">No lo hace</span>}
              </Casilla>
              {b.hace && (
                <div className="grid grid-cols-2 gap-3 pl-8">
                  <div>
                    <label htmlFor={`${id}-${b.barberoId}-precio`} className={etiqueta}>
                      Precio<span className="sr-only"> de {b.nombre}</span>
                    </label>
                    <input
                      id={`${id}-${b.barberoId}-precio`}
                      inputMode="numeric"
                      autoComplete="off"
                      value={b.precio ?? f.precio}
                      onChange={(e) => ponerBarbero(i, { precio: e.target.value })}
                      maxLength={13}
                      className={`${campo} cifras`}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-${b.barberoId}-duracion`} className={etiqueta}>
                      Duración (min)<span className="sr-only"> de {b.nombre}</span>
                    </label>
                    <input
                      id={`${id}-${b.barberoId}-duracion`}
                      inputMode="numeric"
                      autoComplete="off"
                      value={b.duracion ?? f.duracion}
                      onChange={(e) => ponerBarbero(i, { duracion: e.target.value })}
                      maxLength={3}
                      className={`${campo} cifras`}
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </fieldset>
      )}

      {error && <Aviso>{error}</Aviso>}
      <Botones pendiente={pendiente} alCancelar={alTerminar} />
    </form>
  );
}

function EditorTemporada({ inicial, alTerminar }: { inicial: FormTemporada; alTerminar: () => void }) {
  const id = useId();
  const [f, setF] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [pendiente, iniciar] = useTransition();

  const poner = (cambio: Partial<FormTemporada>) => {
    setError(null);
    setF((x) => ({ ...x, ...cambio }));
  };
  const ponerServicio = (i: number, cambio: Partial<FilaTemporada>) => {
    setError(null);
    setF((x) => ({ ...x, servicios: x.servicios.map((s, j) => (j === i ? { ...s, ...cambio } : s)) }));
  };

  function guardar(e: FormEvent) {
    e.preventDefault();
    const r = leerTemporada(f);
    if (!r.ok) return setError(r.error);
    iniciar(async () => {
      const g = await guardarTemporada(r.datos);
      if (g.ok) alTerminar();
      else setError(g.error);
    });
  }

  function borrar() {
    if (!f.id) return;
    const temporadaId = f.id;
    iniciar(async () => {
      const g = await borrarTemporada(temporadaId);
      if (g.ok) alTerminar();
      else {
        setConfirmarBorrado(false);
        setError(g.error);
      }
    });
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${id}-nombre`} className={etiqueta}>
          Nombre
        </label>
        <input id={`${id}-nombre`} value={f.nombre} onChange={(e) => poner({ nombre: e.target.value })} maxLength={60} className={campo} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-desde`} className={etiqueta}>
            Desde
          </label>
          <input id={`${id}-desde`} type="date" value={f.desde} onChange={(e) => poner({ desde: e.target.value })} className={`${campo} cifras`} />
        </div>
        <div>
          <label htmlFor={`${id}-hasta`} className={etiqueta}>
            Hasta
          </label>
          <input id={`${id}-hasta`} type="date" value={f.hasta} onChange={(e) => poner({ hasta: e.target.value })} className={`${campo} cifras`} />
        </div>
      </div>

      {f.servicios.length > 0 && (
        <fieldset className="space-y-2 rounded-tarjeta bg-blanco p-3 ring-1 ring-aro">
          <legend className="px-1 font-bold">Servicios en la temporada</legend>
          {f.servicios.map((s, i) => (
            <div key={s.servicioId} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Casilla marcada={s.disponible} alCambiar={(v) => ponerServicio(i, { disponible: v })}>
                  <span className="min-w-0">
                    <span className="block font-bold">{s.nombre}</span>
                    {!s.disponible && <span className="block text-sm text-navaja">No se ofrece</span>}
                  </span>
                </Casilla>
              </div>
              {s.disponible && (
                <div className="w-32 shrink-0">
                  <input
                    aria-label={`Precio de ${s.nombre}`}
                    inputMode="numeric"
                    autoComplete="off"
                    value={s.precio ?? pesosEnCampo(s.precioGeneral)}
                    onChange={(e) => ponerServicio(i, { precio: e.target.value })}
                    maxLength={13}
                    className={`${campo} cifras`}
                  />
                </div>
              )}
            </div>
          ))}
        </fieldset>
      )}

      {error && <Aviso>{error}</Aviso>}
      <Botones pendiente={pendiente} alCancelar={alTerminar} />

      {f.id &&
        (confirmarBorrado ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full font-bold">¿Borrar la temporada? Sus precios dejan de aplicar.</p>
            <button type="button" onClick={() => setConfirmarBorrado(false)} className={botonSecundario}>
              No
            </button>
            <button type="button" disabled={pendiente} onClick={borrar} className={botonPeligro}>
              Sí, borrar
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmarBorrado(true)} className={botonPeligro}>
            Borrar temporada
          </button>
        ))}
    </form>
  );
}
