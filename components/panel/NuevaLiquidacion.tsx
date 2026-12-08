"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { crearLiquidacion } from "@/app/panel/acciones";
import { aPesos, formatearPesos, formatearPesosConSigno } from "@/lib/dinero";
import { fechaCorta, sumarDias } from "@/lib/panel/formato";
import type { PreparacionLiquidacion } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { NOMBRE_CARGO } from "./Liquidaciones";
import { Seccion, Titulo, Vacio } from "./Piezas";

type Ajuste = { clave: number; descripcion: string; monto: string; signo: 1 | -1 };

export function NuevaLiquidacion({ prep }: { prep: PreparacionLiquidacion }) {
  const router = useRouter();
  const id = useId();
  const { barbero: b, pendiente: p } = prep;
  const [desde, setDesde] = useState(prep.desde);
  const [hasta, setHasta] = useState(prep.hasta);
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [arriendo, setArriendo] = useState(b.arriendo > 0);
  const [ajustes, setAjustes] = useState<Ajuste[]>([]);
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const cargos = p.detalleCargos.filter((c) => !excluidos.has(c.id)).reduce((t, c) => t + c.monto, 0);
  const montosAjuste = ajustes.map((a) => (a.monto.trim() === "" ? 0 : aPesos(a.monto)));
  const sumaAjustes = ajustes.reduce((t, a, i) => t + (montosAjuste[i] ?? 0) * a.signo, 0);
  const neto = p.servicios + p.productos + p.propinas - cargos - (arriendo ? b.arriendo : 0) + sumaAjustes;
  const fechasCambiaron = desde !== prep.desde || hasta !== prep.hasta;

  function verPeriodo(e: React.FormEvent) {
    e.preventDefault();
    router.push(`/panel/liquidaciones/nueva?barbero=${b.id}&desde=${desde}&hasta=${hasta}`);
  }

  function guardar() {
    if (montosAjuste.some((m) => m === null)) return setError("Los ajustes deben ser en pesos, sin decimales.");
    if (ajustes.some((a, i) => a.descripcion.trim().length < 3 || !montosAjuste[i])) return setError("Cada ajuste necesita descripción y valor.");
    setError(null);
    iniciar(async () => {
      const r = await crearLiquidacion({
        barberoId: b.id,
        desde: prep.desde,
        hasta: prep.hasta,
        arriendo,
        cargosExcluidos: [...excluidos],
        ajustes: ajustes.map((a, i) => ({ descripcion: a.descripcion.trim(), monto: (montosAjuste[i] ?? 0) * a.signo })),
        ...(observaciones.trim() ? { observaciones: observaciones.trim() } : {}),
      });
      if (r.ok) router.push(`/panel/liquidaciones/${r.datos.id}`);
      else setError(r.error);
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-32">
      <Link href="/panel/liquidaciones" className="toque -ml-2 inline-flex items-center rounded-control px-2 text-sm font-bold text-navaja hover:text-llanta">
        ‹ Liquidaciones
      </Link>
      <Titulo detalle={b.corte ? `Liquida desde el ${fechaCorta(b.corte)}` : undefined}>Liquidar a {b.nombre}</Titulo>

      <form onSubmit={verPeriodo} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <div className="min-w-0">
          <label htmlFor={`${id}-desde`} className={etiqueta}>
            Desde
          </label>
          <input id={`${id}-desde`} type="date" value={desde} max={prep.hoy} onChange={(e) => setDesde(e.target.value)} className={`${campo} min-w-0`} />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-hasta`} className={etiqueta}>
            Hasta
          </label>
          <input id={`${id}-hasta`} type="date" value={hasta} max={prep.hoy} onChange={(e) => setHasta(e.target.value)} className={`${campo} min-w-0`} />
        </div>
        <button type="submit" disabled={!fechasCambiaron} className={`${botonSecundario} col-span-2 sm:col-span-1`}>
          Ver
        </button>
      </form>

      {prep.alDia && <Aviso tipo="aviso">{b.nombre} ya está liquidado hasta el {fechaCorta(sumarDias(prep.desde, -1))}.</Aviso>}
      {prep.cruce && (
        <Aviso>
          Ya hay una liquidación del {fechaCorta(prep.cruce.desde)} al {fechaCorta(prep.cruce.hasta)} que cruza estas fechas. Cambia el periodo.
        </Aviso>
      )}

      <Seccion titulo="A favor" id="nueva-favor">
        <dl className="cifras divide-y divide-concreto rounded-tarjeta bg-blanco ring-1 ring-aro">
          <Linea nombre={`Comisión de servicios · ${p.ventas} ${p.ventas === 1 ? "venta" : "ventas"}`} valor={p.servicios} />
          {p.productos > 0 && <Linea nombre="Comisión de productos" valor={p.productos} />}
          {p.propinas > 0 && <Linea nombre="Propinas por QR" valor={p.propinas} />}
        </dl>
        {p.detalleVentas.length > 0 && (
          <details className="rounded-tarjeta bg-blanco ring-1 ring-aro">
            <summary className="toque flex cursor-pointer items-center px-4 font-bold">Ver las ventas</summary>
            <ul className="cifras divide-y divide-concreto border-t border-concreto text-sm">
              {p.detalleVentas.map((v, i) => (
                <li key={i} className="grid grid-cols-[4.5rem_1fr_auto] gap-2 px-4 py-1.5">
                  <span className="font-ui text-navaja">{fechaCorta(v.fecha).slice(4)}</span>
                  <span className="truncate font-ui">
                    {v.descripcion}
                    {v.cantidad > 1 && ` ×${v.cantidad}`} <span className="text-navaja">· {formatearPesos(v.subtotal)}</span>
                  </span>
                  <span className="text-right font-bold">{formatearPesos(v.comision)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Seccion>

      <Seccion titulo="Descuentos" id="nueva-descuentos">
        {p.detalleCargos.length === 0 && b.arriendo === 0 ? (
          <Vacio>Sin vales ni cargos en el periodo.</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {p.detalleCargos.map((c) => {
              const incluido = !excluidos.has(c.id);
              return (
                <li key={c.id}>
                  <label className="toque flex cursor-pointer items-center gap-3 px-4 py-2">
                    <input
                      type="checkbox"
                      checked={incluido}
                      onChange={() => {
                        const s = new Set(excluidos);
                        if (incluido) s.add(c.id);
                        else s.delete(c.id);
                        setExcluidos(s);
                      }}
                      className="size-5 accent-llanta"
                    />
                    <span className={`min-w-0 flex-1 ${incluido ? "" : "text-navaja"}`}>
                      <span className="block font-bold">{NOMBRE_CARGO[c.tipo]}</span>
                      <span className="block text-sm text-navaja">
                        {fechaCorta(c.fecha)}
                        {c.concepto && c.concepto !== "Vale" && <> · {c.concepto}</>}
                        {!incluido && <> · queda para la próxima</>}
                      </span>
                    </span>
                    <span className={`cifras font-bold ${incluido ? "" : "text-navaja line-through"}`}>− {formatearPesos(c.monto)}</span>
                  </label>
                </li>
              );
            })}
            {b.arriendo > 0 && (
              <li>
                <label className="toque flex cursor-pointer items-center gap-3 px-4 py-2">
                  <input type="checkbox" checked={arriendo} onChange={(e) => setArriendo(e.target.checked)} className="size-5 accent-llanta" />
                  <span className={`flex-1 font-bold ${arriendo ? "" : "text-navaja"}`}>Arriendo del periodo</span>
                  <span className={`cifras font-bold ${arriendo ? "" : "text-navaja line-through"}`}>− {formatearPesos(b.arriendo)}</span>
                </label>
              </li>
            )}
          </ul>
        )}
      </Seccion>

      <Seccion
        titulo="Ajustes"
        id="nueva-ajustes"
        accion={
          <button
            type="button"
            onClick={() => setAjustes([...ajustes, { clave: Date.now(), descripcion: "", monto: "", signo: -1 }])}
            className={botonSecundario}
          >
            Agregar ajuste
          </button>
        }
      >
        {ajustes.length > 0 && (
          <ul className="space-y-2">
            {ajustes.map((a, i) => (
              <li key={a.clave} className="space-y-2 rounded-tarjeta bg-blanco p-3 ring-1 ring-aro">
                <div className="grid grid-cols-2 gap-2">
                  {([-1, 1] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={a.signo === s}
                      onClick={() => setAjustes(ajustes.map((x) => (x.clave === a.clave ? { ...x, signo: s } : x)))}
                      className={botonOpcion(a.signo === s)}
                    >
                      {s === -1 ? "Descuento" : "A favor"}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-[1fr_8rem] gap-2">
                  <div>
                    <label htmlFor={`${id}-aj${a.clave}-d`} className={etiqueta}>
                      Descripción
                    </label>
                    <input
                      id={`${id}-aj${a.clave}-d`}
                      value={a.descripcion}
                      maxLength={200}
                      onChange={(e) => setAjustes(ajustes.map((x) => (x.clave === a.clave ? { ...x, descripcion: e.target.value } : x)))}
                      className={campo}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-aj${a.clave}-m`} className={etiqueta}>
                      Valor
                    </label>
                    <input
                      id={`${id}-aj${a.clave}-m`}
                      inputMode="numeric"
                      value={a.monto}
                      onChange={(e) => setAjustes(ajustes.map((x) => (x.clave === a.clave ? { ...x, monto: e.target.value } : x)))}
                      aria-invalid={montosAjuste[i] === null ? true : undefined}
                      className={`${campo} cifras`}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAjustes(ajustes.filter((x) => x.clave !== a.clave))}
                  className="toque text-sm font-bold underline"
                >
                  Quitar ajuste
                </button>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <div>
        <label htmlFor={`${id}-obs`} className={etiqueta}>
          Observaciones
        </label>
        <textarea id={`${id}-obs`} rows={2} maxLength={500} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className={campo} />
      </div>

      {error && <Aviso>{error}</Aviso>}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-blanco/95 px-3 py-3 shadow-[0_-2px_12px_rgb(0_0_0/0.08)] backdrop-blur">
        <div className="mx-auto max-w-2xl space-y-2">
          <p className="flex items-baseline justify-between">
            <span className="font-bold">Neto a pagar</span>
            <span className={`cifras text-2xl font-bold ${neto < 0 ? "text-rojo-taller" : ""}`}>{formatearPesosConSigno(neto)}</span>
          </p>
          {neto < 0 && <p className="text-sm text-navaja">Queda debiendo: el saldo pasa a la próxima liquidación.</p>}
          <button
            type="button"
            disabled={pendiente || prep.alDia || prep.cruce !== null || fechasCambiaron}
            onClick={guardar}
            className={`${botonPrincipal} w-full text-lg`}
          >
            {pendiente ? "Guardando…" : fechasCambiaron ? "Toca «Ver» para el nuevo periodo" : "Guardar borrador"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Linea({ nombre, valor }: { nombre: string; valor: number }) {
  return (
    <div className="flex justify-between gap-3 px-4 py-2">
      <dt className="font-ui text-navaja">{nombre}</dt>
      <dd className="font-bold">{formatearPesos(valor)}</dd>
    </div>
  );
}
