"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { abrirCaja, canjearFidelidad, cobrar, estadoFidelidad, registrarAutorizacion } from "@/app/panel/acciones";
import { aPesos, formatearPesos } from "@/lib/dinero";
import { armarPedido, cambioDePrecio, devuelta, totalVenta, type LineaEnCurso } from "@/lib/panel/cobro";
import type { ClienteCobro, EstadoFidelidad, PreparacionCobro, VentaCobrada } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { SelectorCliente } from "./SelectorCliente";

const PROPINAS = [0, 2000, 5000, 10000] as const;

type Props = {
  prep: PreparacionCobro;
  /** Cobro de una cita de la agenda; sin cita es «Atender ahora». */
  citaId?: string;
};

const sinPuntos = (n: number) => (n === 0 ? "" : String(n));
const leerPesos = (t: string) => (t.trim() === "" ? 0 : aPesos(t));

/** Cobro de la visita: servicios, productos, propina, medio de pago (o pago dividido) y vale. */
export function Cobro({ prep, citaId }: Props) {
  const router = useRouter();
  const id = useId();
  const nombreServicio = new Map(prep.servicios.map((s) => [s.id, s.nombre]));
  const precioCita = new Map((prep.cita?.servicios ?? []).map((s) => [s.id, s.precio]));

  const [cliente, setCliente] = useState<ClienteCobro | null>(prep.cliente);
  const [lineas, setLineas] = useState<LineaEnCurso[]>(() =>
    (prep.cita?.servicios ?? []).map((s) => ({
      tipo: "servicio",
      id: s.id,
      nombre: nombreServicio.get(s.id) ?? "Servicio de la cita",
      cantidad: 1,
      precio: s.precio,
      referencia: s.precio,
      motivo: "",
    })),
  );
  const [verProductos, setVerProductos] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [propina, setPropina] = useState(0);
  // Propina escrita a mano; null mientras se usa uno de los botones.
  const [propinaOtra, setPropinaOtra] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<string | null>(null);
  const [dividido, setDividido] = useState<Record<string, string> | null>(null);
  const [metodoPropina, setMetodoPropina] = useState<string | null>(null);
  const [vale, setVale] = useState<string | null>(null);
  const [recibido, setRecibido] = useState("");
  const [cajaAbierta, setCajaAbierta] = useState(prep.cajaAbierta);
  const [base, setBase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [venta, setVenta] = useState<VentaCobrada | null>(null);
  const [pendiente, iniciar] = useTransition();
  // Tarjeta de sellos del cliente elegido (se consulta al elegirlo).
  const [sellos, setSellos] = useState<{ clienteId: string; estado: EstadoFidelidad; premio?: string } | null>(null);
  const clienteId = cliente?.id ?? null;
  useEffect(() => {
    if (!clienteId) return;
    let vigente = true;
    estadoFidelidad(clienteId).then((r) => {
      if (vigente && r.ok) setSellos({ clienteId, estado: r.datos });
    });
    return () => {
      vigente = false;
    };
  }, [clienteId]);
  const fidelidad = sellos && sellos.clienteId === clienteId ? sellos : null;

  if (prep.cita?.venta) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Aviso tipo="aviso">
          Esta cita ya se cobró: venta N.º {prep.cita.venta.numero} por {formatearPesos(prep.cita.venta.total)}.
        </Aviso>
        <Link href="/panel" className={botonSecundario}>
          Volver a la agenda
        </Link>
      </div>
    );
  }

  if (venta) return <Recibo venta={venta} recibido={aPesos(recibido)} />;

  const total = totalVenta(lineas);
  const montoPropina = propinaOtra !== null ? (leerPesos(propinaOtra) ?? 0) : propina;
  const aPagar = total + montoPropina;
  const montos = dividido ? Object.fromEntries(Object.entries(dividido).map(([k, v]) => [k, leerPesos(v)])) : null;
  const metodosUsados = montos ? prep.metodos.filter((m) => (montos[m.id] ?? 0) > 0) : prep.metodos.filter((m) => m.id === metodo);
  const efectivo = montos
    ? prep.metodos.filter((m) => m.esEfectivo).reduce((t, m) => t + (montos[m.id] ?? 0), 0)
    : prep.metodos.find((m) => m.id === metodo)?.esEfectivo
      ? aPagar
      : 0;
  const montoVale = vale === null ? 0 : (leerPesos(vale) ?? 0);
  const necesitaCaja = !cajaAbierta && (efectivo > 0 || montoVale > 0);

  function alternarServicio(servicioId: string, nombre: string, precio: number) {
    setLineas((ls) =>
      ls.some((l) => l.tipo === "servicio" && l.id === servicioId)
        ? ls.filter((l) => !(l.tipo === "servicio" && l.id === servicioId))
        : [...ls, { tipo: "servicio", id: servicioId, nombre, cantidad: 1, precio: precioCita.get(servicioId) ?? precio, referencia: precioCita.get(servicioId) ?? precio, motivo: "" }],
    );
  }

  function cambiarCantidad(productoId: string, nombre: string, precio: number, delta: number) {
    setLineas((ls) => {
      const actual = ls.find((l) => l.tipo === "producto" && l.id === productoId);
      if (!actual) return delta > 0 ? [...ls, { tipo: "producto", id: productoId, nombre, cantidad: 1, precio, referencia: precio, motivo: "" }] : ls;
      const cantidad = Math.min(100, actual.cantidad + delta);
      return cantidad <= 0
        ? ls.filter((l) => l !== actual)
        : ls.map((l) => (l === actual ? { ...l, cantidad } : l));
    });
  }

  function editarLinea(clave: string, cambio: Partial<LineaEnCurso>) {
    setLineas((ls) => ls.map((l) => (`${l.tipo}-${l.id}` === clave ? { ...l, ...cambio } : l)));
  }

  function enviar() {
    if (propinaOtra !== null && leerPesos(propinaOtra) === null) return setError("La propina debe ser en pesos, sin decimales.");
    if (vale !== null && leerPesos(vale) === null) return setError("El vale debe ser en pesos, sin decimales.");
    if (montos && Object.values(montos).some((m) => m === null)) return setError("Los pagos deben ser en pesos, sin decimales.");
    const r = armarPedido(
      {
        lineas,
        propina: montoPropina,
        pago: montos ? { dividido: Object.entries(montos).map(([k, v]) => ({ metodoPagoId: k, monto: v ?? 0 })) } : { metodoPagoId: metodo },
        metodoPropina,
        vale: montoVale,
      },
      {
        ...(citaId ? { citaId } : {}),
        ...(prep.barbero && !citaId ? { barberoId: prep.barbero.id } : {}),
        ...(cliente ? { clienteId: cliente.id } : {}),
      },
    );
    if (!r.ok) return setError(r.error);
    setError(null);
    iniciar(async () => {
      const resp = await cobrar(r.pedido);
      if (resp.ok) {
        setVenta(resp.datos.venta);
        window.scrollTo({ top: 0 });
      } else setError(resp.error);
    });
  }

  function abrir() {
    const b = leerPesos(base);
    if (b === null) return setError("La base debe ser en pesos, sin decimales.");
    setError(null);
    iniciar(async () => {
      const r = await abrirCaja(b);
      if (r.ok || r.error === "La caja ya está abierta.") setCajaAbierta(true);
      else setError(r.error);
    });
  }

  function entregarPremio() {
    if (!cliente || !fidelidad) return;
    iniciar(async () => {
      const r = await canjearFidelidad(cliente.id);
      if (r.ok) setSellos({ clienteId: cliente.id, estado: { activa: false }, premio: r.datos.premio });
      else setError(r.error);
    });
  }

  function autorizar(decision: "otorgada" | "denegada") {
    if (!cliente) return;
    iniciar(async () => {
      const r = await registrarAutorizacion({ clienteId: cliente.id, decision });
      if (r.ok) setCliente({ ...cliente, autorizacion: decision });
      else setError(r.error);
    });
  }

  return (
    <div className="mx-auto max-w-lg space-y-5 pb-40">
      <div className="flex items-center gap-3">
        <Link href="/panel" className={botonSecundario} aria-label="Volver a la agenda">
          ‹
        </Link>
        <h1 className="font-display text-3xl font-bold uppercase leading-none">{citaId ? "Cobrar cita" : "Atender ahora"}</h1>
      </div>

      {prep.barberos.length > 0 && !citaId ? (
        <div role="group" aria-label="Barbero" className="flex flex-wrap gap-2">
          {prep.barberos.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={b.id === prep.barbero?.id}
              onClick={() => b.id !== prep.barbero?.id && router.replace(`/panel/atender?barbero=${b.id}`)}
              className={botonOpcion(b.id === prep.barbero?.id)}
            >
              {b.nombre}
            </button>
          ))}
        </div>
      ) : (
        prep.barbero && <p className="text-navaja">Barbero: <span className="font-bold text-llanta">{prep.barbero.nombre}</span></p>
      )}

      {citaId ? (
        <div className="rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
          <span className="block text-sm text-navaja">Cliente</span>
          <span className="font-bold">{cliente?.nombre ?? "Sin registrar"}</span>
          {cliente?.telefonoFinal && <span className="cifras text-navaja"> · ···{cliente.telefonoFinal}</span>}
        </div>
      ) : (
        <SelectorCliente cliente={cliente} alElegir={setCliente} />
      )}

      {cliente?.autorizacion === "pendiente" && (
        <div className="space-y-2 rounded-tarjeta bg-aviso-fondo px-4 py-3 text-aviso-texto">
          <p className="font-bold">
            Autorización de datos pendiente ·{" "}
            <a href="/politica-de-datos" target="_blank" rel="noopener" className="underline">
              política
            </a>
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={pendiente} onClick={() => autorizar("otorgada")} className={`${botonSecundario} flex-1 text-llanta`}>
              Autoriza
            </button>
            <button type="button" disabled={pendiente} onClick={() => autorizar("denegada")} className={`${botonSecundario} flex-1 text-llanta`}>
              No autoriza
            </button>
          </div>
        </div>
      )}

      {fidelidad?.premio && <Aviso tipo="correcto">Premio entregado: {fidelidad.premio}.</Aviso>}
      {fidelidad?.estado.activa &&
        (fidelidad.estado.leToca ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-tarjeta bg-llanta px-4 py-3 text-blanco sobre-oscuro">
            <p className="font-bold">Completó la tarjeta: le toca {fidelidad.estado.premio}</p>
            <button type="button" disabled={pendiente} onClick={entregarPremio} className={`${botonSecundario} text-llanta`}>
              Entregar premio
            </button>
          </div>
        ) : (
          <p className="text-sm text-navaja">
            Tarjeta de sellos: <span className="cifras font-bold text-llanta">{fidelidad.estado.visitas}</span> de{" "}
            <span className="cifras">{fidelidad.estado.cada}</span> visitas
          </p>
        ))}

      <section aria-labelledby={`${id}-servicios`} className="space-y-2">
        <h2 id={`${id}-servicios`} className={etiqueta}>
          Servicios
        </h2>
        {prep.servicios.length === 0 ? (
          <Aviso tipo="aviso">Este barbero no tiene servicios disponibles hoy.</Aviso>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {prep.servicios.map((s) => {
              const elegido = lineas.some((l) => l.tipo === "servicio" && l.id === s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={elegido}
                  onClick={() => alternarServicio(s.id, s.nombre, s.precio)}
                  className={`${botonOpcion(elegido)} flex-col !items-start text-left`}
                >
                  <span className="font-bold leading-tight">{s.nombre}</span>
                  <span className={`cifras text-sm ${elegido ? "" : "text-navaja"}`}>{formatearPesos(precioCita.get(s.id) ?? s.precio)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {prep.productos.length > 0 && (
        <section className="space-y-2">
          <button
            type="button"
            aria-expanded={verProductos}
            onClick={() => setVerProductos((v) => !v)}
            className={`${botonSecundario} w-full justify-between`}
          >
            <span>Productos y bebidas</span>
            <span aria-hidden="true">{verProductos ? "−" : "+"}</span>
          </button>
          {verProductos && (
            <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
              {prep.productos.map((p) => {
                const cantidad = lineas.find((l) => l.tipo === "producto" && l.id === p.id)?.cantidad ?? 0;
                return (
                  <li key={p.id} className="flex items-center gap-2 px-3 py-1">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{p.nombre}</span>
                      <span className="cifras text-sm text-navaja">{formatearPesos(p.precio)}</span>
                    </span>
                    {cantidad > 0 && (
                      <button
                        type="button"
                        onClick={() => cambiarCantidad(p.id, p.nombre, p.precio, -1)}
                        className="toque rounded-control font-bold ring-1 ring-aro"
                        aria-label={`Quitar un ${p.nombre}`}
                      >
                        −
                      </button>
                    )}
                    {cantidad > 0 && (
                      <span className="cifras w-6 text-center font-bold" aria-live="polite">
                        {cantidad}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(p.id, p.nombre, p.precio, 1)}
                      className="toque rounded-control font-bold ring-1 ring-aro"
                      aria-label={`Agregar un ${p.nombre}`}
                    >
                      +
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <fieldset className="space-y-2">
        <legend className={etiqueta}>Propina</legend>
        <div className="grid grid-cols-5 gap-2">
          {PROPINAS.map((p) => {
            const activa = propinaOtra === null && propina === p;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={activa}
                onClick={() => {
                  setPropina(p);
                  setPropinaOtra(null);
                }}
                className={`${botonOpcion(activa)} cifras px-1 text-sm`}
              >
                {p === 0 ? "0" : formatearPesos(p).replace("$", "").trim()}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={propinaOtra !== null}
            onClick={() => setPropinaOtra(propinaOtra === null ? "" : null)}
            className={`${botonOpcion(propinaOtra !== null)} px-1 text-sm`}
          >
            Otra
          </button>
        </div>
        {propinaOtra !== null && (
          <div>
            <label htmlFor={`${id}-propina`} className={etiqueta}>
              Valor de la propina
            </label>
            <input
              id={`${id}-propina`}
              inputMode="numeric"
              autoFocus
              value={propinaOtra}
              onChange={(e) => setPropinaOtra(e.target.value)}
              className={`${campo} cifras`}
            />
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className={etiqueta}>Pago</legend>
        {dividido === null ? (
          <div className="grid grid-cols-2 gap-2">
            {prep.metodos.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={metodo === m.id}
                onClick={() => setMetodo(m.id)}
                className={`${botonOpcion(metodo === m.id)} py-3 text-lg font-bold`}
              >
                {m.nombre}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {prep.metodos.map((m) => (
              <div key={m.id} className="grid grid-cols-[1fr_10rem] items-center gap-3">
                <label htmlFor={`${id}-pago-${m.id}`} className="font-bold">
                  {m.nombre}
                </label>
                <input
                  id={`${id}-pago-${m.id}`}
                  inputMode="numeric"
                  value={dividido[m.id] ?? ""}
                  onChange={(e) => setDividido({ ...dividido, [m.id]: e.target.value })}
                  className={`${campo} cifras`}
                />
              </div>
            ))}
            {montos && (
              <p className="cifras text-right text-sm text-navaja">
                Suman {formatearPesos(Object.values(montos).reduce<number>((t, v) => t + (v ?? 0), 0))} de {formatearPesos(aPagar)}
              </p>
            )}
            {montoPropina > 0 && metodosUsados.length > 1 && (
              <div role="group" aria-label="Medio de la propina" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">Propina por</span>
                {metodosUsados.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={metodoPropina === m.id}
                    onClick={() => setMetodoPropina(m.id)}
                    className={botonOpcion(metodoPropina === m.id)}
                  >
                    {m.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {prep.metodos.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setDividido(dividido === null ? {} : null);
              setMetodoPropina(null);
            }}
            className="toque text-sm font-bold underline"
          >
            {dividido === null ? "Dividir pago" : "Un solo medio de pago"}
          </button>
        )}
      </fieldset>

      {efectivo > 0 && !necesitaCaja && (
        <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
          <label htmlFor={`${id}-recibido`} className="font-bold">
            Recibe en efectivo
          </label>
          <input
            id={`${id}-recibido`}
            inputMode="numeric"
            value={recibido}
            onChange={(e) => setRecibido(e.target.value)}
            className={`${campo} cifras`}
          />
          {devuelta(aPesos(recibido), efectivo) !== null && (
            <p className="cifras col-span-2 text-right text-lg font-bold" aria-live="polite">
              Devuelta {formatearPesos(devuelta(aPesos(recibido), efectivo)!)}
            </p>
          )}
        </div>
      )}

      {prep.barbero && (
        <div className="space-y-2">
          {vale === null ? (
            <button type="button" onClick={() => setVale("")} className="toque text-sm font-bold underline">
              Agregar vale para {prep.barbero.nombre}
            </button>
          ) : (
            <div className="grid grid-cols-[1fr_10rem] items-center gap-3">
              <label htmlFor={`${id}-vale`} className="font-bold">
                Vale para {prep.barbero.nombre}
              </label>
              <input
                id={`${id}-vale`}
                inputMode="numeric"
                autoFocus
                value={vale}
                onChange={(e) => setVale(e.target.value)}
                className={`${campo} cifras`}
              />
              <button type="button" onClick={() => setVale(null)} className="toque col-span-2 justify-self-end text-sm font-bold underline">
                Quitar vale
              </button>
            </div>
          )}
        </div>
      )}

      {/* El resumen va después del pago: al elegir un servicio no se corren los botones de abajo. */}
      {lineas.length > 0 && (
        <section aria-label="Venta" className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          <ul className="divide-y divide-concreto">
            {lineas.map((l) => {
              const clave = `${l.tipo}-${l.id}`;
              const abierta = editando === clave;
              return (
                <li key={clave} className="px-4 py-2">
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="font-bold">{l.nombre}</span>
                      {l.cantidad > 1 && <span className="cifras text-navaja"> × {l.cantidad}</span>}
                      {cambioDePrecio(l) && (
                        <span className="cifras block text-sm text-navaja line-through">{formatearPesos(l.referencia * l.cantidad)}</span>
                      )}
                    </span>
                    <span className="cifras font-bold">{formatearPesos(l.precio * l.cantidad)}</span>
                    <button
                      type="button"
                      aria-expanded={abierta}
                      onClick={() => setEditando(abierta ? null : clave)}
                      className="toque rounded-control px-2 text-sm font-bold underline"
                    >
                      Precio
                    </button>
                  </div>
                  {abierta && (
                    <div className="mt-2 grid grid-cols-[8rem_1fr] gap-2 pb-1">
                      <div>
                        <label htmlFor={`${id}-${clave}-precio`} className={etiqueta}>
                          {l.cantidad > 1 ? "Precio c/u" : "Precio"}
                        </label>
                        <input
                          id={`${id}-${clave}-precio`}
                          inputMode="numeric"
                          defaultValue={sinPuntos(l.precio)}
                          onChange={(e) => {
                            const v = leerPesos(e.target.value);
                            if (v !== null) editarLinea(clave, { precio: v });
                          }}
                          className={`${campo} cifras`}
                        />
                      </div>
                      <div>
                        <label htmlFor={`${id}-${clave}-motivo`} className={etiqueta}>
                          Motivo
                        </label>
                        <input
                          id={`${id}-${clave}-motivo`}
                          value={l.motivo}
                          onChange={(e) => editarLinea(clave, { motivo: e.target.value })}
                          maxLength={200}
                          aria-invalid={cambioDePrecio(l) && l.motivo.trim().length < 3 ? true : undefined}
                          className={campo}
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {necesitaCaja && (
        <div className="space-y-3 rounded-tarjeta bg-aviso-fondo p-4">
          <p className="font-bold text-aviso-texto">La caja está cerrada. Ábrela para recibir efectivo.</p>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor={`${id}-base`} className={etiqueta}>
                Base
              </label>
              <input id={`${id}-base`} inputMode="numeric" value={base} onChange={(e) => setBase(e.target.value)} className={`${campo} cifras`} />
            </div>
            <button type="button" disabled={pendiente} onClick={abrir} className={botonPrincipal}>
              Abrir caja
            </button>
          </div>
        </div>
      )}

      {error && <Aviso>{error}</Aviso>}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-blanco/95 px-3 py-3 shadow-[0_-2px_12px_rgb(0_0_0/0.08)] backdrop-blur">
        <div className="mx-auto max-w-lg space-y-2">
          {(montoPropina > 0 || montoVale > 0) && (
            <p className="cifras flex justify-between text-sm text-navaja">
              <span>Venta {formatearPesos(total)}</span>
              {montoPropina > 0 && <span>Propina {formatearPesos(montoPropina)}</span>}
              {montoVale > 0 && <span>Vale {formatearPesos(montoVale)}</span>}
            </p>
          )}
          <button
            type="button"
            disabled={pendiente || lineas.length === 0 || necesitaCaja}
            onClick={enviar}
            className={`${botonPrincipal} w-full text-xl`}
          >
            {pendiente ? "Cobrando…" : `Cobrar ${formatearPesos(aPagar)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function Recibo({ venta, recibido }: { venta: VentaCobrada; recibido: number | null }) {
  const cambio = devuelta(recibido, venta.efectivo);
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro" role="status">
        <div className="bg-llanta px-4 py-4 text-blanco">
          <p className="text-sm">Venta N.º {venta.numero}</p>
          <p className="font-display text-4xl font-bold uppercase leading-none">Cobrada</p>
        </div>
        <dl className="cifras grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 px-4 py-3">
          <dt className="text-navaja">Venta</dt>
          <dd className="text-right font-bold">{formatearPesos(venta.total)}</dd>
          {venta.propina > 0 && (
            <>
              <dt className="text-navaja">Propina</dt>
              <dd className="text-right">{formatearPesos(venta.propina)}</dd>
            </>
          )}
          <dt className="text-navaja">Pagado</dt>
          <dd className="text-right font-bold">{formatearPesos(venta.pagado)}</dd>
          {venta.efectivo > 0 && (
            <>
              <dt className="text-navaja">En efectivo</dt>
              <dd className="text-right">{formatearPesos(venta.efectivo)}</dd>
            </>
          )}
          {cambio !== null && (
            <>
              <dt className="text-navaja">Devuelta</dt>
              <dd className="text-right text-2xl font-bold">{formatearPesos(cambio)}</dd>
            </>
          )}
          {venta.vale > 0 && (
            <>
              <dt className="text-navaja">Vale entregado</dt>
              <dd className="text-right">{formatearPesos(venta.vale)}</dd>
            </>
          )}
        </dl>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/panel" className={botonSecundario}>
          Ir a la agenda
        </Link>
        <Link href={`/panel/atender?otra=${venta.numero}`} className={botonPrincipal}>
          Atender otro
        </Link>
      </div>
    </div>
  );
}
