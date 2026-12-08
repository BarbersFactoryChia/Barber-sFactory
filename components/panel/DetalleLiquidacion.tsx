"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { anularLiquidacion, aprobarLiquidacion, descartarLiquidacion, pagarLiquidacion } from "@/app/panel/acciones";
import { aPesos, formatearPesos, formatearPesosConSigno } from "@/lib/dinero";
import { diaDe, fechaConAnio, fechaCorta } from "@/lib/panel/formato";
import type { DetalleLiquidacion as Detalle } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPeligro, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { HojaMotivo } from "./HojaMotivo";
import { ESTADO_LIQUIDACION } from "./Liquidaciones";
import { Insignia } from "./Piezas";

/** Liquidación de un barbero: se revisa, se aprueba (queda congelada), se paga y se imprime. */
export function DetalleLiquidacion({ liq }: { liq: Detalle }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<"pagar" | "anular" | "descartar" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const t = liq.totales;
  const saldo = liq.totales.neto - liq.pagado;
  const estado = ESTADO_LIQUIDACION[liq.estado];

  function aprobar() {
    setError(null);
    iniciar(async () => {
      const r = await aprobarLiquidacion(liq.id);
      if (!r.ok) setError(r.error);
    });
  }

  function descartar() {
    iniciar(async () => {
      const r = await descartarLiquidacion(liq.id);
      if (r.ok) router.push("/panel/liquidaciones");
      else setError(r.error);
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 print:max-w-none">
      <Link
        href="/panel/liquidaciones"
        className="toque -ml-2 inline-flex items-center rounded-control px-2 text-sm font-bold text-navaja hover:text-llanta print:hidden"
      >
        ‹ Liquidaciones
      </Link>

      <article className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro print:rounded-none print:ring-0">
        <header className="sobre-oscuro flex flex-wrap items-end justify-between gap-3 bg-llanta px-5 py-4 text-blanco print:bg-blanco print:px-0 print:text-llanta">
          <div>
            <p className="text-sm text-aro print:text-navaja">{liq.negocio} · Liquidación</p>
            <h1 className="font-display text-3xl font-bold uppercase leading-none sm:text-4xl">{liq.barbero.nombre}</h1>
            <p className="mt-1 text-aro print:text-navaja">
              Del {fechaConAnio(liq.desde)} al {fechaConAnio(liq.hasta)}
            </p>
          </div>
          <Insignia tono={liq.estado === "aprobada" ? "neutro" : estado.tono}>{estado.texto}</Insignia>
        </header>

        <div className="space-y-4 px-5 py-4 print:px-0">
          <table className="cifras w-full">
            <caption className="sr-only">Conceptos</caption>
            <tbody className="divide-y divide-concreto">
              {liq.conceptos.map((c, i) => (
                <tr key={i}>
                  <th scope="row" className="py-2 pr-3 text-left font-ui font-normal">
                    {c.descripcion}
                  </th>
                  <td className={`py-2 text-right ${c.monto < 0 ? "text-rojo-taller" : ""}`}>{formatearPesosConSigno(c.monto)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-llanta">
                <th scope="row" className="pt-3 text-left font-ui text-lg">
                  Neto a pagar
                </th>
                <td className="pt-3 text-right text-2xl font-bold">{formatearPesosConSigno(t.neto)}</td>
              </tr>
            </tfoot>
          </table>

          {(liq.pagos.length > 0 || liq.estado === "aprobada") && (
            <div className="space-y-1 rounded-control bg-concreto px-4 py-3 print:bg-blanco print:px-0">
              {liq.pagos.map((p, i) => (
                <p key={i} className="cifras flex justify-between text-sm">
                  <span className="font-ui">
                    Pagado por {p.metodo} el {diaDe(p.pagadoEn)}
                  </span>
                  <span>{formatearPesos(p.monto)}</span>
                </p>
              ))}
              {liq.estado === "aprobada" && (
                <p className="cifras flex justify-between font-bold">
                  <span className="font-ui">Falta por pagar</span>
                  <span>{formatearPesos(saldo)}</span>
                </p>
              )}
            </div>
          )}

          {liq.observaciones && (
            <p className="text-sm">
              <span className="font-bold">Observaciones: </span>
              {liq.observaciones}
            </p>
          )}
          {liq.motivoAnulacion && (
            <p className="text-sm text-rojo-taller">
              <span className="font-bold">Anulada: </span>
              {liq.motivoAnulacion}
            </p>
          )}
          <p className="text-xs text-navaja">
            Preparada el {diaDe(liq.creadaEn)}
            {liq.aprobadaEn && (
              <>
                {" "}
                · aprobada el {diaDe(liq.aprobadaEn)}
                {liq.aprobadaPor && <> por {liq.aprobadaPor}</>}
              </>
            )}
          </p>

          <div className="hidden grid-cols-2 gap-10 pt-14 print:grid">
            <p className="border-t border-llanta pt-1 text-sm">Entrega · {liq.negocio}</p>
            <p className="border-t border-llanta pt-1 text-sm">Recibe · {liq.barbero.nombre}</p>
          </div>
        </div>
      </article>

      {error && <Aviso>{error}</Aviso>}

      <div className="flex flex-wrap gap-2 print:hidden">
        {liq.dueno && liq.estado === "borrador" && (
          <>
            <button type="button" disabled={pendiente} onClick={aprobar} className={`${botonPrincipal} flex-1`}>
              {pendiente ? "Aprobando…" : "Aprobar liquidación"}
            </button>
            <button type="button" disabled={pendiente} onClick={() => setHoja("descartar")} className={botonPeligro}>
              Descartar borrador
            </button>
          </>
        )}
        {liq.dueno && liq.estado === "aprobada" && saldo > 0 && (
          <button type="button" onClick={() => setHoja("pagar")} className={`${botonPrincipal} flex-1`}>
            Pagar {formatearPesos(saldo)}
          </button>
        )}
        <button type="button" onClick={() => window.print()} className={botonSecundario}>
          Imprimir
        </button>
        {liq.dueno && (liq.estado === "aprobada" || liq.estado === "pagada") && liq.pagos.length === 0 && (
          <button type="button" onClick={() => setHoja("anular")} className={botonPeligro}>
            Anular
          </button>
        )}
      </div>
      {liq.estado === "borrador" && (
        <p className="text-sm text-navaja print:hidden">Al aprobarla, los valores quedan fijos.</p>
      )}

      {liq.ventas.length > 0 && (
        <details className="rounded-tarjeta bg-blanco ring-1 ring-aro print:hidden">
          <summary className="toque flex cursor-pointer items-center px-4 font-bold">
            Ventas incluidas ({new Set(liq.ventas.map((v) => v.numero)).size})
          </summary>
          <ul className="cifras divide-y divide-concreto border-t border-concreto text-sm">
            {liq.ventas.map((v, i) => (
              <li key={i} className="grid grid-cols-[4.5rem_1fr_auto] gap-2 px-4 py-1.5">
                <span className="font-ui text-navaja">{fechaCorta(v.fecha).slice(4)}</span>
                <span className="truncate font-ui">
                  N.º {v.numero} · {v.descripcion}
                  {v.cantidad > 1 && ` ×${v.cantidad}`}
                </span>
                <span className="text-right font-bold">{formatearPesos(v.comision)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {hoja === "pagar" && <HojaPago liq={liq} saldo={saldo} alCerrar={() => setHoja(null)} />}
      <HojaMotivo
        abierta={hoja === "anular"}
        alCerrar={() => setHoja(null)}
        titulo="Anular liquidación"
        boton="Anular liquidación"
        maximo={300}
        accion={(motivo) => anularLiquidacion({ id: liq.id, motivo })}
      >
        <p>Las ventas, propinas y cargos vuelven a quedar pendientes para una nueva liquidación.</p>
      </HojaMotivo>
      <Hoja abierta={hoja === "descartar"} alCerrar={() => setHoja(null)} titulo="Descartar borrador">
        <p>Las ventas, propinas y cargos de este borrador vuelven a quedar pendientes.</p>
        <button type="button" disabled={pendiente} onClick={descartar} className={`${botonPeligro} w-full`}>
          {pendiente ? "Descartando…" : "Descartar borrador"}
        </button>
      </Hoja>
    </div>
  );
}

function HojaPago({ liq, saldo, alCerrar }: { liq: Detalle; saldo: number; alCerrar: () => void }) {
  const id = useId();
  // Con la caja cerrada no se puede pagar en efectivo: se propone el otro medio.
  const [metodo, setMetodo] = useState<string | null>(
    (liq.cajaAbierta ? liq.metodos[0] : (liq.metodos.find((m) => !m.esEfectivo) ?? liq.metodos[0]))?.id ?? null,
  );
  const [monto, setMonto] = useState(String(saldo));
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const elegido = liq.metodos.find((m) => m.id === metodo);
  const valor = aPesos(monto);

  function pagar(e: React.FormEvent) {
    e.preventDefault();
    if (!metodo) return setError("Elige con qué se paga.");
    if (valor === null || valor <= 0) return setError("Escribe el valor en pesos, sin decimales.");
    iniciar(async () => {
      const r = await pagarLiquidacion({ id: liq.id, pagos: [{ metodoPagoId: metodo, monto: valor }] });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  return (
    <Hoja abierta alCerrar={alCerrar} titulo="Pagar liquidación">
      <form onSubmit={pagar} className="space-y-4">
        <fieldset>
          <legend className={etiqueta}>Con qué se paga</legend>
          <div className="grid grid-cols-2 gap-2">
            {liq.metodos.map((m) => (
              <button key={m.id} type="button" aria-pressed={metodo === m.id} onClick={() => setMetodo(m.id)} className={`${botonOpcion(metodo === m.id)} py-3 font-bold`}>
                {m.nombre}
              </button>
            ))}
          </div>
        </fieldset>
        {elegido?.esEfectivo && !liq.cajaAbierta && <Aviso tipo="aviso">La caja está cerrada: ábrela para pagar en efectivo, o paga por otro medio.</Aviso>}
        {elegido?.esEfectivo && liq.cajaAbierta && <p className="text-sm text-navaja">Sale de la caja de hoy.</p>}
        <div>
          <label htmlFor={`${id}-monto`} className={etiqueta}>
            Valor
          </label>
          <input id={`${id}-monto`} inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} className={`${campo} cifras text-xl`} />
        </div>
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente || (elegido?.esEfectivo && !liq.cajaAbierta)} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Pagando…" : valor ? `Pagar ${formatearPesos(valor)}` : "Pagar"}
        </button>
      </form>
    </Hoja>
  );
}
