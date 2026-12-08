"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { anularCargo, crearCargo } from "@/app/panel/acciones";
import { aPesos, formatearPesos, formatearPesosConSigno } from "@/lib/dinero";
import { fechaCorta, sumarDias } from "@/lib/panel/formato";
import type { CargoPendiente, EstadoLiquidacion, PantallaLiquidaciones, TipoCargo } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { HojaMotivo } from "./HojaMotivo";
import { Insignia, Seccion, Titulo, Vacio } from "./Piezas";

export const ESTADO_LIQUIDACION: Record<EstadoLiquidacion, { texto: string; tono: "neutro" | "oscuro" | "rojo" | "verde" | "aviso" }> = {
  borrador: { texto: "Borrador", tono: "aviso" },
  aprobada: { texto: "Por pagar", tono: "oscuro" },
  pagada: { texto: "Pagada", tono: "verde" },
  anulada: { texto: "Anulada", tono: "rojo" },
};

export const NOMBRE_CARGO: Record<TipoCargo, string> = {
  vale: "Vale",
  arriendo: "Arriendo",
  producto: "Producto",
  faltante: "Faltante de caja",
  otro: "Otro",
};

export function Liquidaciones({ datos, cargos }: { datos: PantallaLiquidaciones; cargos: CargoPendiente[] }) {
  const [nuevoCargo, setNuevoCargo] = useState(false);
  const [anulando, setAnulando] = useState<CargoPendiente | null>(null);
  const { dueno } = datos;

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <Titulo>{dueno ? "Liquidaciones" : "Mis liquidaciones"}</Titulo>

      <Seccion titulo={dueno ? "Por liquidar" : "Lo que llevas"} id="liq-pendiente">
        {datos.barberos.length === 0 ? (
          <Vacio>No hay barberos activos.</Vacio>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {datos.barberos.map((b) => {
              const p = b.pendiente;
              const aFavor = p.servicios + p.productos + p.propinas;
              const alDia = b.sugerida.desde > b.sugerida.hasta;
              const neto = aFavor - p.cargos - (alDia ? 0 : b.arriendo);
              return (
                <li key={b.id} className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-lg font-bold">{b.nombre}</h3>
                    <span className="text-sm text-navaja">
                      {alDia ? `Al día hasta el ${fechaCorta(sumarDias(b.sugerida.desde, -1))}` : `${fechaCorta(b.sugerida.desde)} – ${fechaCorta(b.sugerida.hasta)}`}
                    </span>
                  </div>
                  <dl className="cifras space-y-1 text-sm">
                    <Renglon nombre={`Comisiones · ${p.ventas} ${p.ventas === 1 ? "venta" : "ventas"}`} valor={formatearPesos(p.servicios + p.productos)} />
                    {p.propinas > 0 && <Renglon nombre="Propinas por QR" valor={formatearPesos(p.propinas)} />}
                    {p.cargos > 0 && <Renglon nombre="Vales y cargos" valor={`− ${formatearPesos(p.cargos)}`} />}
                    {!alDia && b.arriendo > 0 && <Renglon nombre="Arriendo" valor={`− ${formatearPesos(b.arriendo)}`} />}
                    <div className="flex items-baseline justify-between gap-3 border-t border-concreto pt-2">
                      <dt className="font-ui font-bold">{alDia ? "Pendiente" : "Neto estimado"}</dt>
                      <dd className={`text-lg font-bold ${neto < 0 ? "text-rojo-taller" : ""}`}>{formatearPesosConSigno(neto)}</dd>
                    </div>
                  </dl>
                  {dueno && !alDia && (
                    <Link href={`/panel/liquidaciones/nueva?barbero=${b.id}`} className={`${botonPrincipal} w-full`}>
                      Preparar liquidación
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Seccion>

      <Seccion
        titulo={dueno ? "Vales y cargos sin liquidar" : "Tus vales y cargos"}
        id="liq-cargos"
        accion={
          dueno && (
            <button type="button" onClick={() => setNuevoCargo(true)} className={botonSecundario}>
              Agregar cargo
            </button>
          )
        }
      >
        {cargos.length === 0 ? (
          <Vacio>{dueno ? "Sin vales ni cargos pendientes. Los vales se dan desde la caja." : "No tienes vales ni cargos pendientes."}</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {cargos.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">
                    {NOMBRE_CARGO[c.tipo]}
                    {dueno && <> · {c.barbero.nombre}</>}
                  </span>
                  <span className="block text-sm text-navaja">
                    {fechaCorta(c.fecha)}
                    {c.concepto && c.concepto !== "Vale" && <> · {c.concepto}</>}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="cifras font-bold">{formatearPesos(c.monto)}</span>
                  {c.puedeAnular && (
                    <button type="button" onClick={() => setAnulando(c)} className="toque -my-2 rounded-control px-2 text-sm font-bold underline">
                      Anular
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <Seccion titulo="Historial" id="liq-historial">
        {datos.liquidaciones.length === 0 ? (
          <Vacio>{dueno ? "Aquí quedan las liquidaciones que prepares." : "Aquí aparecen tus liquidaciones aprobadas."}</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {datos.liquidaciones.map((l) => (
              <li key={l.id}>
                <Link href={`/panel/liquidaciones/${l.id}`} className="toque flex items-center gap-3 px-4 py-2.5 hover:bg-concreto">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-bold">{dueno ? l.barbero : `${fechaCorta(l.desde)} – ${fechaCorta(l.hasta)}`}</span>
                      <Insignia tono={ESTADO_LIQUIDACION[l.estado].tono}>{ESTADO_LIQUIDACION[l.estado].texto}</Insignia>
                    </span>
                    {dueno && (
                      <span className="block text-sm text-navaja">
                        {fechaCorta(l.desde)} – {fechaCorta(l.hasta)}
                      </span>
                    )}
                  </span>
                  <span className={`cifras w-28 shrink-0 text-right font-bold ${l.estado === "anulada" ? "text-navaja line-through" : ""}`}>
                    {formatearPesos(l.neto)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      {nuevoCargo && <HojaCargo barberos={datos.barberos} hoy={datos.hoy} alCerrar={() => setNuevoCargo(false)} />}
      <HojaMotivo
        abierta={anulando !== null}
        alCerrar={() => setAnulando(null)}
        titulo="Anular cargo"
        boton="Anular cargo"
        accion={(motivo) => anularCargo({ cargoId: anulando!.id, motivo })}
      >
        {anulando && (
          <p>
            {NOMBRE_CARGO[anulando.tipo]} de {anulando.barbero.nombre} por <span className="cifras font-bold">{formatearPesos(anulando.monto)}</span>
          </p>
        )}
      </HojaMotivo>
    </div>
  );
}

function Renglon({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="font-ui text-navaja">{nombre}</dt>
      <dd>{valor}</dd>
    </div>
  );
}

function HojaCargo({ barberos, hoy, alCerrar }: { barberos: PantallaLiquidaciones["barberos"]; hoy: string; alCerrar: () => void }) {
  const id = useId();
  const [barbero, setBarbero] = useState<string | null>(barberos.length === 1 ? barberos[0]!.id : null);
  const [tipo, setTipo] = useState<"arriendo" | "faltante" | "otro">("otro");
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const valor = aPesos(monto);
    if (!barbero) return setError("Elige el barbero.");
    if (valor === null || valor <= 0) return setError("Escribe el valor en pesos, sin decimales.");
    if (concepto.trim().length < 3) return setError("Escribe el concepto.");
    iniciar(async () => {
      const r = await crearCargo({ barberoId: barbero, tipo, monto: valor, concepto: concepto.trim(), fecha });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  return (
    <Hoja abierta alCerrar={alCerrar} titulo="Agregar cargo">
      <form onSubmit={guardar} className="space-y-4">
        <fieldset>
          <legend className={etiqueta}>Barbero</legend>
          <div className="grid grid-cols-2 gap-2">
            {barberos.map((b) => (
              <button key={b.id} type="button" aria-pressed={barbero === b.id} onClick={() => setBarbero(b.id)} className={botonOpcion(barbero === b.id)}>
                {b.nombre}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className={etiqueta}>Tipo</legend>
          <div className="grid grid-cols-3 gap-2">
            {(["arriendo", "faltante", "otro"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)} className={`${botonOpcion(tipo === t)} px-2`}>
                {t === "faltante" ? "Faltante" : NOMBRE_CARGO[t]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-monto`} className={etiqueta}>
              Valor
            </label>
            <input id={`${id}-monto`} inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} className={`${campo} cifras`} />
          </div>
          <div>
            <label htmlFor={`${id}-fecha`} className={etiqueta}>
              Fecha
            </label>
            <input id={`${id}-fecha`} type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} className={campo} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-concepto`} className={etiqueta}>
            Concepto
          </label>
          <input id={`${id}-concepto`} value={concepto} onChange={(e) => setConcepto(e.target.value)} maxLength={200} className={campo} />
        </div>
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Guardando…" : "Agregar cargo"}
        </button>
      </form>
    </Hoja>
  );
}
