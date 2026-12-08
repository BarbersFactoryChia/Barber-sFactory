"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { abrirCaja, anularMovimientoCaja, cerrarCaja, movimientoCaja } from "@/app/panel/acciones";
import { aPesos, formatearPesos, formatearPesosConSigno } from "@/lib/dinero";
import { fechaConAnio, fechaCorta, horaDe } from "@/lib/panel/formato";
import type { CajaDetalle, CajaPasada, CierreCaja, MovimientoCaja, PantallaCaja, TipoMovimiento } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { HojaMotivo } from "./HojaMotivo";
import { Dato, Insignia, Seccion, Titulo, Vacio } from "./Piezas";

const NOMBRE: Record<TipoMovimiento, string> = {
  ingreso: "Ingreso",
  gasto: "Gasto",
  vale: "Vale",
  retiro: "Retiro",
  pago_liquidacion: "Pago de liquidación",
};

/** Billetes y monedas en circulación, de mayor a menor. */
const DENOMINACIONES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50] as const;

type Manual = Exclude<TipoMovimiento, "pago_liquidacion">;

export function CajaDiaria({ datos }: { datos: PantallaCaja }) {
  // Al cerrar, la página se vuelve a pintar sin caja abierta: el resultado del cierre se conserva aquí.
  const [cierre, setCierre] = useState<CierreCaja | null>(null);
  const { caja } = datos;
  if (caja?.estado === "abierta") return <CajaAbierta datos={datos} caja={caja} alCerrar={setCierre} />;
  if (caja) return <CajaCerradaVista caja={caja} />;
  return <SinCaja datos={datos} cierre={cierre} />;
}

// --- Caja abierta -----------------------------------------------------------

function CajaAbierta({ datos, caja, alCerrar }: { datos: PantallaCaja; caja: CajaDetalle; alCerrar: (c: CierreCaja) => void }) {
  const [hoja, setHoja] = useState<Manual | "cerrar" | null>(null);
  const [anulando, setAnulando] = useState<MovimientoCaja | null>(null);
  const r = caja.resumen;
  const deOtroDia = caja.fecha !== datos.hoy;

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-28">
      <Titulo
        detalle={
          <>
            Abierta el {fechaCorta(caja.fecha)} a las {horaDe(caja.abiertaEn)}
            {caja.abiertaPor && <> por {caja.abiertaPor}</>}
          </>
        }
        accion={
          <Link href="/panel/ventas" className={botonSecundario}>
            Ventas del día
          </Link>
        }
      >
        Caja
      </Titulo>

      {deOtroDia && (
        <Aviso tipo="aviso">
          Esta caja es del {fechaCorta(caja.fecha)}. Ciérrala con el conteo de ese día y abre la de hoy.
        </Aviso>
      )}

      <Dato
        grande
        oscuro
        etiqueta="Efectivo que debe haber"
        valor={formatearPesos(r.esperado)}
        detalle={`${r.cobros} ${r.cobros === 1 ? "cobro" : "cobros"} en efectivo`}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["gasto", "vale", "ingreso", "retiro"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setHoja(t)} className={`${botonSecundario} py-3`}>
            {t === "gasto" ? "Registrar gasto" : t === "vale" ? "Dar vale" : t === "ingreso" ? "Entrada de dinero" : "Retiro"}
          </button>
        ))}
      </div>

      <Seccion titulo="Cuentas" id="caja-cuentas">
        <dl className="cifras divide-y divide-concreto rounded-tarjeta bg-blanco ring-1 ring-aro">
          <Fila nombre="Base" valor={r.base} />
          <Fila nombre="Ventas en efectivo" valor={r.ventasEfectivo} signo="+" />
          {r.propinasEfectivo > 0 && <Fila nombre="Propinas entregadas" valor={r.propinasEfectivo} signo="−" />}
          {r.ingresos > 0 && <Fila nombre="Entradas" valor={r.ingresos} signo="+" />}
          {r.gastos > 0 && <Fila nombre="Gastos" valor={r.gastos} signo="−" />}
          {r.vales > 0 && <Fila nombre="Vales" valor={r.vales} signo="−" />}
          {r.retiros > 0 && <Fila nombre="Retiros" valor={r.retiros} signo="−" />}
          {r.liquidaciones > 0 && <Fila nombre="Pagos de liquidaciones" valor={r.liquidaciones} signo="−" />}
          <div className="flex justify-between px-4 py-3 text-lg font-bold">
            <dt className="font-ui">Debe haber</dt>
            <dd>{formatearPesos(r.esperado)}</dd>
          </div>
        </dl>
        {r.otrosMedios.length > 0 && (
          <p className="text-sm text-navaja">
            Cobrado por otros medios (no entra a la caja):{" "}
            {r.otrosMedios.map((m, i) => (
              <span key={m.metodo} className="font-bold text-llanta">
                {i > 0 && " · "}
                {m.metodo} <span className="cifras">{formatearPesos(m.total)}</span>
              </span>
            ))}
          </p>
        )}
      </Seccion>

      <Seccion titulo="Movimientos" id="caja-movimientos">
        {caja.movimientos.length === 0 ? (
          <Vacio>Sin gastos, vales ni retiros hoy.</Vacio>
        ) : (
          <ListaMovimientos movimientos={caja.movimientos} alAnular={setAnulando} />
        )}
      </Seccion>

      <div className="fixed inset-x-0 bottom-0 z-20 bg-blanco/95 px-3 py-3 shadow-[0_-2px_12px_rgb(0_0_0/0.08)] backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <button type="button" onClick={() => setHoja("cerrar")} className={`${botonPrincipal} w-full text-xl`}>
            Cerrar caja
          </button>
        </div>
      </div>

      {hoja && hoja !== "cerrar" && (
        <HojaMovimiento tipo={hoja} barberos={datos.barberos} dueno={datos.dueno} alCerrar={() => setHoja(null)} />
      )}
      <HojaCierre
        abierta={hoja === "cerrar"}
        caja={caja}
        barberos={datos.barberos}
        alCerrar={() => setHoja(null)}
        alTerminar={alCerrar}
      />
      <HojaMotivo
        abierta={anulando !== null}
        alCerrar={() => setAnulando(null)}
        titulo="Anular movimiento"
        boton="Anular movimiento"
        accion={(motivo) => anularMovimientoCaja({ movimientoId: anulando!.id, motivo })}
      >
        {anulando && (
          <p>
            {NOMBRE[anulando.tipo]} de <span className="cifras font-bold">{formatearPesos(anulando.monto)}</span>
            {anulando.concepto && <> · {anulando.concepto}</>}
            {anulando.tipo === "vale" && <span className="block text-sm text-navaja">También se quita de la próxima liquidación.</span>}
          </p>
        )}
      </HojaMotivo>
    </div>
  );
}

function Fila({ nombre, valor, signo }: { nombre: string; valor: number; signo?: "+" | "−" }) {
  return (
    <div className="flex justify-between px-4 py-2">
      <dt className="font-ui text-navaja">{nombre}</dt>
      <dd>
        {signo && valor > 0 && <span className="text-navaja">{signo} </span>}
        {formatearPesos(valor)}
      </dd>
    </div>
  );
}

function ListaMovimientos({ movimientos, alAnular }: { movimientos: MovimientoCaja[]; alAnular?: (m: MovimientoCaja) => void }) {
  return (
    <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
      {movimientos.map((m) => (
        <li key={m.id} className="flex items-start gap-3 px-4 py-3">
          <div className={`min-w-0 flex-1 ${m.anulado ? "text-navaja" : ""}`}>
            <p className="font-bold">
              {NOMBRE[m.tipo]}
              {m.barbero && <> · {m.barbero.nombre}</>}
              {m.anulado && (
                <>
                  {" "}
                  <Insignia tono="rojo">Anulado</Insignia>
                </>
              )}
            </p>
            {m.concepto && m.concepto !== "Vale" && <p className={m.anulado ? "line-through" : ""}>{m.concepto}</p>}
            <p className="text-sm text-navaja">
              {horaDe(m.creadoEn)}
              {m.creadoPor && <> · {m.creadoPor}</>}
              {m.anulado && m.motivoAnulacion && <> · {m.motivoAnulacion}</>}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className={`cifras font-bold ${m.anulado ? "text-navaja line-through" : ""}`}>
              {m.tipo === "ingreso" ? "+ " : "− "}
              {formatearPesos(m.monto)}
            </span>
            {alAnular && m.puedeAnular && (
              <button type="button" onClick={() => alAnular(m)} className="toque -my-2 rounded-control px-2 text-sm font-bold underline">
                Anular
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function HojaMovimiento({
  tipo,
  barberos,
  dueno,
  alCerrar,
}: {
  tipo: Manual;
  barberos: PantallaCaja["barberos"];
  dueno: boolean;
  alCerrar: () => void;
}) {
  const id = useId();
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  const [barbero, setBarbero] = useState<string | null>(barberos.length === 1 ? barberos[0]!.id : null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const valor = aPesos(monto);
  const titulo = { gasto: "Registrar gasto", vale: "Dar vale", ingreso: "Entrada de dinero", retiro: "Retiro de dinero" }[tipo];

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (valor === null || valor <= 0) return setError("Escribe el valor en pesos, sin decimales.");
    if (tipo === "vale" && !barbero) return setError("Elige a quién se le da el vale.");
    if (tipo !== "vale" && concepto.trim().length < 3) return setError("Escribe el concepto.");
    iniciar(async () => {
      const r = await movimientoCaja({
        tipo,
        monto: valor,
        ...(concepto.trim() ? { concepto: concepto.trim() } : {}),
        ...(tipo === "vale" && barbero ? { barberoId: barbero } : {}),
      });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  return (
    <Hoja abierta alCerrar={alCerrar} titulo={titulo}>
      <form onSubmit={enviar} className="space-y-4">
        {tipo === "vale" && barberos.length > 1 && (
          <fieldset>
            <legend className={etiqueta}>Para</legend>
            <div className="grid grid-cols-2 gap-2">
              {barberos.map((b) => (
                <button key={b.id} type="button" aria-pressed={barbero === b.id} onClick={() => setBarbero(b.id)} className={botonOpcion(barbero === b.id)}>
                  {b.nombre}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {tipo === "vale" && barberos.length === 1 && !dueno && (
          <p>
            Vale para <span className="font-bold">{barberos[0]!.nombre}</span>
          </p>
        )}
        <div>
          <label htmlFor={`${id}-monto`} className={etiqueta}>
            Valor
          </label>
          <input
            id={`${id}-monto`}
            inputMode="numeric"
            autoFocus
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            className={`${campo} cifras`}
          />
        </div>
        <div>
          <label htmlFor={`${id}-concepto`} className={etiqueta}>
            {tipo === "vale" ? "Nota" : "Concepto"}
          </label>
          <input id={`${id}-concepto`} value={concepto} onChange={(e) => setConcepto(e.target.value)} maxLength={200} className={campo} />
        </div>
        {tipo === "vale" && <p className="text-sm text-navaja">Se descuenta en la próxima liquidación.</p>}
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Guardando…" : valor && valor > 0 ? `${titulo} de ${formatearPesos(valor)}` : titulo}
        </button>
      </form>
    </Hoja>
  );
}

function HojaCierre({
  abierta,
  caja,
  barberos,
  alCerrar,
  alTerminar,
}: {
  abierta: boolean;
  caja: CajaDetalle;
  barberos: PantallaCaja["barberos"];
  alCerrar: () => void;
  alTerminar: (c: CierreCaja) => void;
}) {
  const id = useId();
  const [porBilletes, setPorBilletes] = useState(false);
  const [total, setTotal] = useState("");
  const [conteo, setConteo] = useState<Record<string, string>>({});
  const [observaciones, setObservaciones] = useState("");
  const [faltante, setFaltante] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const cantidades = Object.fromEntries(DENOMINACIONES.map((d) => [d, conteo[d]?.trim() ? Number(conteo[d]) : 0]));
  const conteoValido = Object.values(cantidades).every((n) => Number.isSafeInteger(n) && n >= 0);
  const contado = porBilletes
    ? conteoValido
      ? DENOMINACIONES.reduce((t, d) => t + d * cantidades[d]!, 0)
      : null
    : total.trim() === ""
      ? null
      : aPesos(total);
  const esperado = caja.resumen.esperado;
  const diferencia = contado === null ? null : contado - esperado;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (contado === null) return setError(porBilletes ? "Las cantidades deben ser números enteros." : "Escribe el efectivo contado, sin decimales.");
    if (diferencia !== 0 && observaciones.trim().length < 5) return setError("La caja no cuadra: explica la diferencia en las observaciones.");
    iniciar(async () => {
      const r = await cerrarCaja({
        contado,
        ...(observaciones.trim() ? { observaciones: observaciones.trim() } : {}),
        ...(faltante && diferencia !== null && diferencia < 0 ? { faltanteBarberoId: faltante } : {}),
        ...(porBilletes
          ? { conteo: Object.fromEntries(Object.entries(cantidades).filter(([, n]) => n > 0).map(([d, n]) => [String(d), n])) }
          : {}),
      });
      if (!r.ok) return setError(r.error);
      alTerminar(r.datos);
      alCerrar();
    });
  }

  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo="Cerrar caja">
      <form onSubmit={enviar} className="space-y-4">
        <p className="flex items-baseline justify-between rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
          <span className="font-bold">Debe haber</span>
          <span className="cifras text-2xl font-bold">{formatearPesos(esperado)}</span>
        </p>
        <div role="group" aria-label="Forma de contar" className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!porBilletes} onClick={() => setPorBilletes(false)} className={botonOpcion(!porBilletes)}>
            Total contado
          </button>
          <button type="button" aria-pressed={porBilletes} onClick={() => setPorBilletes(true)} className={botonOpcion(porBilletes)}>
            Billete por billete
          </button>
        </div>
        {porBilletes ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {DENOMINACIONES.map((d) => (
              <div key={d} className="grid grid-cols-[1fr_5rem] items-center gap-2">
                <label htmlFor={`${id}-d${d}`} className="cifras text-right font-bold">
                  {formatearPesos(d)}
                </label>
                <input
                  id={`${id}-d${d}`}
                  inputMode="numeric"
                  value={conteo[d] ?? ""}
                  onChange={(e) => setConteo({ ...conteo, [d]: e.target.value.replace(/\D/g, "") })}
                  className={`${campo} cifras text-center`}
                />
              </div>
            ))}
            <p className="cifras col-span-2 text-right text-lg font-bold">Contado {formatearPesos(contado ?? 0)}</p>
          </div>
        ) : (
          <div>
            <label htmlFor={`${id}-total`} className={etiqueta}>
              Efectivo contado
            </label>
            <input id={`${id}-total`} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} className={`${campo} cifras text-2xl`} />
          </div>
        )}

        {diferencia !== null && (
          <p
            role="status"
            className={`rounded-control px-4 py-3 text-lg font-bold ${
              diferencia === 0 ? "bg-blanco text-correcto ring-1 ring-correcto" : diferencia > 0 ? "bg-aviso-fondo text-aviso-texto" : "bg-blanco text-rojo-taller ring-1 ring-rojo-taller"
            }`}
          >
            {diferencia === 0 ? "Cuadra exacto" : diferencia > 0 ? `Sobran ${formatearPesos(diferencia)}` : `Faltan ${formatearPesos(-diferencia)}`}
          </p>
        )}

        {diferencia !== null && diferencia < 0 && barberos.length > 0 && (
          <fieldset>
            <legend className={etiqueta}>Cargar el faltante a</legend>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={faltante === null} onClick={() => setFaltante(null)} className={botonOpcion(faltante === null)}>
                Nadie
              </button>
              {barberos.map((b) => (
                <button key={b.id} type="button" aria-pressed={faltante === b.id} onClick={() => setFaltante(b.id)} className={botonOpcion(faltante === b.id)}>
                  {b.nombre}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor={`${id}-obs`} className={etiqueta}>
            Observaciones
          </label>
          <textarea
            id={`${id}-obs`}
            rows={3}
            maxLength={500}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            aria-invalid={diferencia !== null && diferencia !== 0 && observaciones.trim().length < 5 ? true : undefined}
            className={campo}
          />
        </div>
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente || contado === null} className={`${botonPrincipal} w-full text-lg`}>
          {pendiente ? "Cerrando…" : contado === null ? "Cerrar caja" : `Cerrar caja con ${formatearPesos(contado)}`}
        </button>
      </form>
    </Hoja>
  );
}

// --- Sin caja abierta -------------------------------------------------------

function SinCaja({ datos, cierre }: { datos: PantallaCaja; cierre: CierreCaja | null }) {
  const router = useRouter();
  const id = useId();
  const [base, setBase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function abrir(e: React.FormEvent) {
    e.preventDefault();
    const b = base.trim() === "" ? 0 : aPesos(base);
    if (b === null) return setError("La base debe ser en pesos, sin decimales.");
    setError(null);
    iniciar(async () => {
      const r = await abrirCaja(b);
      if (!r.ok) setError(r.error);
      // La página se vuelve a pintar con la caja abierta.
      else router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Titulo>Caja</Titulo>
      {cierre && <ResultadoCierre cierre={cierre} />}
      <form onSubmit={abrir} className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
        <p className="font-bold">La caja está cerrada.</p>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor={`${id}-base`} className={etiqueta}>
              Base
            </label>
            <input id={`${id}-base`} inputMode="numeric" value={base} onChange={(e) => setBase(e.target.value)} className={`${campo} cifras`} />
          </div>
          <button type="submit" disabled={pendiente} className={botonPrincipal}>
            {pendiente ? "Abriendo…" : "Abrir caja"}
          </button>
        </div>
        {error && <Aviso>{error}</Aviso>}
      </form>
      {datos.dueno && <Historial historial={datos.historial} />}
    </div>
  );
}

function ResultadoCierre({ cierre }: { cierre: CierreCaja }) {
  const d = cierre.diferencia;
  return (
    <div role="status" className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
      <div className="sobre-oscuro bg-llanta px-4 py-3 text-blanco">
        <p className="font-display text-3xl font-bold uppercase leading-none">Caja cerrada</p>
        <p className="text-aro">{d === 0 ? "Cuadró exacto." : d > 0 ? `Sobraron ${formatearPesos(d)}.` : `Faltaron ${formatearPesos(-d)}.`}</p>
      </div>
      <dl className="cifras grid grid-cols-2 gap-2 px-4 py-3">
        <dt className="font-ui text-navaja">Debía haber</dt>
        <dd className="text-right font-bold">{formatearPesos(cierre.esperado)}</dd>
        <dt className="font-ui text-navaja">Contado</dt>
        <dd className="text-right font-bold">{formatearPesos(cierre.contado)}</dd>
      </dl>
    </div>
  );
}

function Historial({ historial }: { historial: CajaPasada[] }) {
  return (
    <Seccion titulo="Cajas anteriores" id="caja-historial">
      {historial.length === 0 ? (
        <Vacio>Aquí quedan las cajas cerradas, con lo que se contó y la diferencia.</Vacio>
      ) : (
        <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {historial.map((c) => (
            <li key={c.id}>
              <Link href={`/panel/caja?id=${c.id}`} className="toque flex items-center gap-3 px-4 py-2 hover:bg-concreto">
                <span className="flex-1">
                  <span className="block font-bold">{fechaConAnio(c.fecha)}</span>
                  <span className="cifras text-sm text-navaja">
                    Contado {formatearPesos(c.contado ?? 0)}
                    {c.cerradaPor && <span className="font-ui"> · {c.cerradaPor}</span>}
                  </span>
                </span>
                <Diferencia valor={c.diferencia ?? 0} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

function Diferencia({ valor }: { valor: number }) {
  if (valor === 0) return <Insignia tono="verde">Cuadró</Insignia>;
  return (
    <span className={`cifras font-bold ${valor < 0 ? "text-rojo-taller" : "text-aviso-texto"}`}>
      {valor > 0 ? "+" : ""}
      {formatearPesosConSigno(valor)}
    </span>
  );
}

// --- Una caja pasada (solo el dueño) ---------------------------------------

function CajaCerradaVista({ caja }: { caja: CajaDetalle }) {
  const r = caja.resumen;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Titulo
        detalle={
          <>
            Cerrada {caja.cerradaEn && <>a las {horaDe(caja.cerradaEn)}</>}
            {caja.cerradaPor && <> por {caja.cerradaPor}</>}
          </>
        }
        accion={
          <Link href="/panel/caja" className={botonSecundario}>
            Caja de hoy
          </Link>
        }
      >
        Caja del {fechaCorta(caja.fecha)}
      </Titulo>
      <div className="grid grid-cols-3 gap-2">
        <Dato etiqueta="Debía haber" valor={formatearPesos(caja.esperado ?? r.esperado)} />
        <Dato etiqueta="Contado" valor={formatearPesos(caja.contado ?? 0)} />
        <Dato etiqueta="Diferencia" valor={<Diferencia valor={caja.diferencia ?? 0} />} />
      </div>
      {caja.observaciones && (
        <p className="rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
          <span className="block text-sm font-bold text-navaja">Observaciones</span>
          {caja.observaciones}
        </p>
      )}
      {caja.faltante && (
        <Aviso tipo="aviso">
          Faltante de {formatearPesos(caja.faltante.monto)} cargado a {caja.faltante.barbero}.
        </Aviso>
      )}
      <dl className="cifras divide-y divide-concreto rounded-tarjeta bg-blanco ring-1 ring-aro">
        <Fila nombre="Base" valor={r.base} />
        <Fila nombre="Ventas en efectivo" valor={r.ventasEfectivo} signo="+" />
        {r.propinasEfectivo > 0 && <Fila nombre="Propinas entregadas" valor={r.propinasEfectivo} signo="−" />}
        {r.ingresos > 0 && <Fila nombre="Entradas" valor={r.ingresos} signo="+" />}
        {r.gastos > 0 && <Fila nombre="Gastos" valor={r.gastos} signo="−" />}
        {r.vales > 0 && <Fila nombre="Vales" valor={r.vales} signo="−" />}
        {r.retiros > 0 && <Fila nombre="Retiros" valor={r.retiros} signo="−" />}
        {r.liquidaciones > 0 && <Fila nombre="Pagos de liquidaciones" valor={r.liquidaciones} signo="−" />}
      </dl>
      {caja.movimientos.length > 0 && (
        <Seccion titulo="Movimientos" id="caja-pasada-movimientos">
          <ListaMovimientos movimientos={caja.movimientos} />
        </Seccion>
      )}
      <Link href={`/panel/ventas?fecha=${caja.fecha}`} className={botonSecundario}>
        Ventas de ese día
      </Link>
    </div>
  );
}
