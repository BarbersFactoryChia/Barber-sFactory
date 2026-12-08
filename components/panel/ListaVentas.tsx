"use client";

import Link from "next/link";
import { useState } from "react";
import { anularVenta } from "@/app/panel/acciones";
import { formatearPesos } from "@/lib/dinero";
import { fechaCorta, horaDe, sumarDias } from "@/lib/panel/formato";
import type { VentaAnulada, VentaDelDia, VentasDelDia } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario } from "./estilos";
import { HojaMotivo } from "./HojaMotivo";
import { Dato, Insignia, Titulo, Vacio } from "./Piezas";

function enlace(fecha: string, barbero: string | null, hoy: string): string {
  const q = new URLSearchParams();
  if (fecha !== hoy) q.set("fecha", fecha);
  if (barbero) q.set("barbero", barbero);
  const s = q.toString();
  return s ? `/panel/ventas?${s}` : "/panel/ventas";
}

export function ListaVentas({ datos }: { datos: VentasDelDia }) {
  const [anulando, setAnulando] = useState<VentaDelDia | null>(null);
  const [anulada, setAnulada] = useState<VentaAnulada | null>(null);
  const { fecha, hoy, totales: t } = datos;
  const filtro = datos.dueno ? datos.barberoId : null;
  const esHoy = fecha === hoy;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Titulo detalle={esHoy ? `Hoy, ${fechaCorta(fecha)}` : fechaCorta(fecha)}>{datos.dueno ? "Ventas" : "Mis ventas"}</Titulo>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={enlace(sumarDias(fecha, -1), filtro, hoy)} className={botonSecundario} aria-label="Día anterior">
          ‹ Anterior
        </Link>
        {!esHoy && (
          <Link href={enlace(sumarDias(fecha, 1), filtro, hoy)} className={botonSecundario} aria-label="Día siguiente">
            Siguiente ›
          </Link>
        )}
        {!esHoy && (
          <Link href={enlace(hoy, filtro, hoy)} className={botonSecundario}>
            Hoy
          </Link>
        )}
      </div>

      {datos.dueno && datos.barberos.length > 1 && (
        <nav aria-label="Barbero" className="desliza -mx-3 flex gap-2 px-3 pb-1">
          <Link href={enlace(fecha, null, hoy)} aria-current={!filtro ? "page" : undefined} className={`${botonOpcion(!filtro)} shrink-0`}>
            Todos
          </Link>
          {datos.barberos.map((b) => (
            <Link
              key={b.id}
              href={enlace(fecha, b.id, hoy)}
              aria-current={filtro === b.id ? "page" : undefined}
              className={`${botonOpcion(filtro === b.id)} shrink-0`}
            >
              {b.nombre}
            </Link>
          ))}
        </nav>
      )}

      {anulada && (
        <Aviso tipo="aviso">
          La venta N.º {anulada.numero} quedó anulada.
          {anulada.efectivo > 0 &&
            (anulada.cajaCerrada
              ? ` Se cobró con ${formatearPesos(anulada.efectivo)} en efectivo y esa caja ya se cerró: si lo devuelves, regístralo como gasto en la caja de hoy.`
              : ` Saca ${formatearPesos(anulada.efectivo)} de la caja para devolverlo: la caja ya lo descontó.`)}
        </Aviso>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Dato etiqueta="Vendido" valor={formatearPesos(t.vendido)} detalle={`${t.ventas} ${t.ventas === 1 ? "venta" : "ventas"}`} oscuro />
        <Dato etiqueta={datos.dueno ? "Comisiones" : "Tu comisión"} valor={formatearPesos(t.comisiones)} />
        <Dato etiqueta="Propinas" valor={formatearPesos(t.propinas)} />
        {t.utilidadBruta !== null && <Dato etiqueta="Queda al negocio" valor={formatearPesos(t.utilidadBruta)} />}
      </div>

      {datos.ventas.length === 0 ? (
        <Vacio
          accion={
            esHoy && (
              <Link href="/panel/atender" className={botonPrincipal}>
                Atender ahora
              </Link>
            )
          }
        >
          {esHoy ? "Todavía no hay ventas hoy." : "No hubo ventas este día."}
        </Vacio>
      ) : (
        <ul className="space-y-2">
          {datos.ventas.map((v) => (
            <li key={v.id}>
              <Venta venta={v} dueno={datos.dueno} alAnular={setAnulando} />
            </li>
          ))}
        </ul>
      )}

      <HojaMotivo
        abierta={anulando !== null}
        alCerrar={() => setAnulando(null)}
        titulo="Anular venta"
        boton="Anular venta"
        maximo={300}
        accion={async (motivo) => {
          const r = await anularVenta({ visitaId: anulando!.id, motivo });
          if (r.ok) setAnulada(r.datos);
          return r;
        }}
      >
        {anulando && (
          <p>
            Venta N.º {anulando.numero} por <span className="cifras font-bold">{formatearPesos(anulando.total)}</span>. Los productos vuelven al
            inventario y la propina se anula. La venta no se borra: queda anulada con el motivo.
          </p>
        )}
      </HojaMotivo>
    </div>
  );
}

function Venta({ venta: v, dueno, alAnular }: { venta: VentaDelDia; dueno: boolean; alAnular: (v: VentaDelDia) => void }) {
  const anulada = v.estado === "anulada";
  return (
    <details className="group overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro open:ring-llanta">
      <summary className="toque flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="w-12 shrink-0 text-center leading-tight text-navaja">
          {v.cobradaEn && (
            <>
              <span className="cifras block text-sm">{horaDe(v.cobradaEn).split(" ")[0]}</span>
              <span className="block text-xs">{horaDe(v.cobradaEn).split(" ").slice(1).join(" ")}</span>
            </>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-bold ${anulada ? "text-navaja line-through" : ""}`}>{v.cliente?.nombre ?? "Sin registrar"}</span>
          <span className="block truncate text-sm text-navaja">
            N.º {v.numero}
            {dueno && <> · {v.barbero.nombre}</>} · {v.pagos.map((p) => p.metodo).join(" + ")}
          </span>
        </span>
        {anulada ? (
          <Insignia tono="rojo">Anulada</Insignia>
        ) : (
          <span className="cifras shrink-0 text-lg font-bold">{formatearPesos(v.total)}</span>
        )}
        <span aria-hidden="true" className="text-navaja transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="space-y-3 border-t border-concreto px-4 py-3">
        <ul className="cifras space-y-1">
          {v.lineas.map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="font-ui">
                {l.descripcion}
                {l.cantidad > 1 && <span className="cifras text-navaja"> × {l.cantidad}</span>}
                {l.precioCambiado && <span className="text-sm text-navaja"> · precio cambiado</span>}
              </span>
              <span>{formatearPesos(l.subtotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="cifras grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-concreto pt-2 text-sm">
          {v.pagos.map((p, i) => (
            <div key={i} className="contents">
              <dt className="font-ui text-navaja">{p.metodo}</dt>
              <dd className="text-right">{formatearPesos(p.monto)}</dd>
            </div>
          ))}
          {v.propina > 0 && (
            <>
              <dt className="font-ui text-navaja">Propina</dt>
              <dd className="text-right">{formatearPesos(v.propina)}</dd>
            </>
          )}
          <dt className="font-ui text-navaja">{dueno ? `Comisión de ${v.barbero.nombre}` : "Tu comisión"}</dt>
          <dd className="text-right">{formatearPesos(v.comision)}</dd>
        </dl>
        {anulada && v.motivoAnulacion && <p className="text-sm text-navaja">Motivo de la anulación: {v.motivoAnulacion}</p>}
        {v.liquidada && !anulada && <p className="text-sm text-navaja">Ya está en una liquidación.</p>}
        {v.cliente && (
          <Link href={`/panel/clientes/${v.cliente.id}`} className="toque inline-flex items-center text-sm font-bold underline">
            Ver la ficha del cliente
          </Link>
        )}
        {dueno && v.puedeAnular && (
          <button type="button" onClick={() => alAnular(v)} className="toque block text-sm font-bold text-rojo-taller underline">
            Anular venta
          </button>
        )}
      </div>
    </details>
  );
}
