"use client";

import { useId, useState, useTransition } from "react";
import { anularMovimientoInventario, guardarProducto, movimientoInventario } from "@/app/panel/acciones";
import { aPesos, formatearPesos } from "@/lib/dinero";
import { diaDe } from "@/lib/panel/formato";
import type { Inventario, MovimientoInventario, ProductoInventario } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";
import { HojaMotivo } from "./HojaMotivo";
import { Dato, Insignia, Seccion, Titulo, Vacio } from "./Piezas";

type TipoMov = "entrada" | "ajuste" | "consumo_interno" | "salida_barbero" | "devolucion";

const NOMBRE_MOV: Record<MovimientoInventario["tipo"], string> = {
  entrada: "Entrada",
  ajuste: "Ajuste por conteo",
  consumo_interno: "Uso del local",
  salida_barbero: "Se lo llevó",
  devolucion: "Devolución",
  venta: "Venta",
};

export function GestionInventario({ datos }: { datos: Inventario }) {
  const [editando, setEditando] = useState<ProductoInventario | "nuevo" | null>(null);
  const [moviendo, setMoviendo] = useState<ProductoInventario | null>(null);
  const [anulando, setAnulando] = useState<MovimientoInventario | null>(null);
  const [verInactivos, setVerInactivos] = useState(false);
  const activos = datos.productos.filter((p) => p.activo);
  const bajos = activos.filter((p) => p.bajo);
  const lista = [...(verInactivos ? datos.productos.filter((p) => !p.activo) : activos)].sort(
    (a, b) => Number(b.bajo) - Number(a.bajo) || a.nombre.localeCompare(b.nombre, "es"),
  );
  const inactivos = datos.productos.length - activos.length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Titulo
        accion={
          <button type="button" onClick={() => setEditando("nuevo")} className={botonPrincipal}>
            Nuevo producto
          </button>
        }
      >
        Inventario
      </Titulo>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Dato oscuro etiqueta="Valor al costo" valor={formatearPesos(datos.valorInventario)} />
        </div>
        <Dato etiqueta="Productos" valor={activos.length} />
        <Dato etiqueta="Por pedir" valor={<span className={bajos.length > 0 ? "text-rojo-taller" : ""}>{bajos.length}</span>} />
      </div>

      {inactivos > 0 && (
        <div role="group" aria-label="Productos" className="flex gap-2">
          <button type="button" aria-pressed={!verInactivos} onClick={() => setVerInactivos(false)} className={botonOpcion(!verInactivos)}>
            Activos
          </button>
          <button type="button" aria-pressed={verInactivos} onClick={() => setVerInactivos(true)} className={botonOpcion(verInactivos)}>
            Inactivos ({inactivos})
          </button>
        </div>
      )}

      {lista.length === 0 ? (
        <Vacio
          accion={
            <button type="button" onClick={() => setEditando("nuevo")} className={botonPrincipal}>
              Agregar el primer producto
            </button>
          }
        >
          Registra los productos que vendes o usas para saber cuántos quedan y cuánto dejan.
        </Vacio>
      ) : (
        <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {lista.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {p.nombre}{" "}
                  {p.bajo && (
                    <Insignia tono="rojo">Por pedir</Insignia>
                  )}
                </p>
                <p className="truncate text-sm text-navaja">
                  {[p.marca, p.presentacion, p.codigo].filter(Boolean).join(" · ")}
                  {(p.marca || p.presentacion || p.codigo) && " · "}
                  <span className="cifras">{formatearPesos(p.precio)}</span>
                  {p.vendidos30 > 0 && <> · {p.vendidos30} vendidos en 30 días</>}
                </p>
              </div>
              {p.controlaInventario ? (
                <div className="cifras w-16 shrink-0 text-right">
                  <p className={`text-2xl font-bold leading-none ${p.bajo ? "text-rojo-taller" : ""}`}>{p.stock}</p>
                  <p className="font-ui text-xs text-navaja">mín {p.stockMinimo}</p>
                </div>
              ) : (
                <span className="text-xs text-navaja">Sin control</span>
              )}
              <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                {p.controlaInventario && p.activo && (
                  <button type="button" onClick={() => setMoviendo(p)} className={`${botonSecundario} px-3`}>
                    Mover
                  </button>
                )}
                <button type="button" onClick={() => setEditando(p)} className="toque rounded-control px-3 text-sm font-bold underline">
                  Editar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Seccion titulo="Últimos movimientos" id="inv-movimientos">
        {datos.movimientos.length === 0 ? (
          <Vacio>Aquí quedan las entradas, los ajustes y lo que se lleva cada barbero. Las ventas descuentan solas.</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {datos.movimientos.map((m) => (
              <li key={m.id} className={`flex items-start gap-3 px-4 py-2.5 ${m.anulado ? "text-navaja" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">
                    {m.producto} {m.anulado && <Insignia tono="rojo">Anulado</Insignia>}
                  </span>
                  <span className="block text-sm text-navaja">
                    {NOMBRE_MOV[m.tipo]}
                    {m.barbero && <> · {m.barbero}</>}
                    {m.motivo && <> · {m.motivo}</>} · {diaDe(m.ocurridoEn)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className={`cifras font-bold ${m.anulado ? "line-through" : ""}`}>
                    {m.cantidad > 0 ? "+" : "−"}
                    {Math.abs(m.cantidad)}
                  </span>
                  {m.puedeAnular && (
                    <button type="button" onClick={() => setAnulando(m)} className="toque -my-2 rounded-control px-2 text-sm font-bold underline">
                      Anular
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      {editando && <HojaProducto producto={editando === "nuevo" ? null : editando} alCerrar={() => setEditando(null)} />}
      {moviendo && <HojaMovimiento producto={moviendo} barberos={datos.barberos} alCerrar={() => setMoviendo(null)} />}
      <HojaMotivo
        abierta={anulando !== null}
        alCerrar={() => setAnulando(null)}
        titulo="Anular movimiento"
        boton="Anular movimiento"
        accion={(motivo) => anularMovimientoInventario({ movimientoId: anulando!.id, motivo })}
      >
        {anulando && (
          <p>
            {NOMBRE_MOV[anulando.tipo]} de {Math.abs(anulando.cantidad)} · {anulando.producto}
            {anulando.tipo === "salida_barbero" && <span className="block text-sm text-navaja">También se quita el cargo al barbero.</span>}
          </p>
        )}
      </HojaMotivo>
    </div>
  );
}

const textoONull = (t: string) => (t.trim() === "" ? null : t.trim());

function HojaProducto({ producto: p, alCerrar }: { producto: ProductoInventario | null; alCerrar: () => void }) {
  const id = useId();
  const [f, setF] = useState({
    nombre: p?.nombre ?? "",
    codigo: p?.codigo ?? "",
    marca: p?.marca ?? "",
    referencia: p?.referencia ?? "",
    color: p?.color ?? "",
    presentacion: p?.presentacion ?? "",
    precio: p ? String(p.precio) : "",
    precioBarbero: p?.precioBarbero != null ? String(p.precioBarbero) : "",
    costo: p?.costo != null ? String(p.costo) : "",
    stockMinimo: p ? String(p.stockMinimo) : "",
    comisionPct: p?.comisionPct != null ? String(p.comisionPct) : "",
    comisionMonto: p?.comisionMonto != null ? String(p.comisionMonto) : "",
  });
  const [comision, setComision] = useState<ProductoInventario["comisionTipo"]>(p?.comisionTipo ?? "ninguna");
  const [controla, setControla] = useState(p?.controlaInventario ?? true);
  const [activo, setActivo] = useState(p?.activo ?? true);
  const [masDatos, setMasDatos] = useState(Boolean(p?.codigo || p?.referencia || p?.color));
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const pesosONull = (t: string) => (t.trim() === "" ? null : aPesos(t));

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const precio = aPesos(f.precio);
    const precioBarbero = pesosONull(f.precioBarbero);
    const costo = pesosONull(f.costo);
    const comisionMonto = comision === "monto_fijo" ? aPesos(f.comisionMonto) : null;
    const comisionPct = comision === "porcentaje" ? Number.parseInt(f.comisionPct, 10) : null;
    if (f.nombre.trim().length < 2) return setError("Escribe el nombre del producto.");
    if (precio === null) return setError("Escribe el precio público en pesos, sin decimales.");
    if ((f.precioBarbero.trim() && precioBarbero === null) || (f.costo.trim() && costo === null)) return setError("Los precios deben ser en pesos, sin decimales.");
    if (comision === "porcentaje" && (comisionPct === null || Number.isNaN(comisionPct) || comisionPct < 0 || comisionPct > 100))
      return setError("La comisión debe ser un porcentaje entre 0 y 100.");
    if (comision === "monto_fijo" && comisionMonto === null) return setError("Escribe la comisión en pesos, sin decimales.");
    const minimo = f.stockMinimo.trim() === "" ? 0 : Number.parseInt(f.stockMinimo, 10);
    if (!Number.isInteger(minimo) || minimo < 0) return setError("El stock mínimo debe ser un número entero.");
    iniciar(async () => {
      const r = await guardarProducto({
        id: p?.id ?? null,
        nombre: f.nombre.trim(),
        codigo: textoONull(f.codigo),
        marca: textoONull(f.marca),
        referencia: textoONull(f.referencia),
        color: textoONull(f.color),
        presentacion: textoONull(f.presentacion),
        precio,
        precioBarbero,
        costo,
        stockMinimo: minimo,
        controlaInventario: controla,
        activo,
        comisionTipo: comision,
        comisionPct,
        comisionMonto,
      });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  const input = (clave: keyof typeof f, nombre: string, opciones: { numerico?: boolean; max?: number } = {}) => (
    <div>
      <label htmlFor={`${id}-${clave}`} className={etiqueta}>
        {nombre}
      </label>
      <input
        id={`${id}-${clave}`}
        value={f[clave]}
        onChange={(e) => setF({ ...f, [clave]: e.target.value })}
        maxLength={opciones.max ?? 80}
        inputMode={opciones.numerico ? "numeric" : undefined}
        autoComplete="off"
        className={`${campo} ${opciones.numerico ? "cifras" : ""}`}
      />
    </div>
  );

  return (
    <Hoja abierta alCerrar={alCerrar} titulo={p ? "Editar producto" : "Nuevo producto"}>
      <form onSubmit={guardar} className="space-y-4">
        {input("nombre", "Nombre")}
        <div className="grid grid-cols-2 gap-3">
          {input("marca", "Marca", { max: 60 })}
          {input("presentacion", "Presentación", { max: 60 })}
        </div>
        {masDatos ? (
          <div className="grid grid-cols-2 gap-3">
            {input("codigo", "Código", { max: 40 })}
            {input("referencia", "Referencia")}
            {input("color", "Color", { max: 40 })}
          </div>
        ) : (
          <button type="button" onClick={() => setMasDatos(true)} className="toque text-sm font-bold underline">
            Código, referencia y color
          </button>
        )}
        <div className="grid grid-cols-3 gap-3">
          {input("precio", "Precio", { numerico: true, max: 12 })}
          {input("precioBarbero", "Precio barbero", { numerico: true, max: 12 })}
          {input("costo", "Costo", { numerico: true, max: 12 })}
        </div>
        <fieldset className="space-y-2">
          <legend className={etiqueta}>Comisión del barbero al venderlo</legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["ninguna", "Ninguna"],
                ["porcentaje", "Porcentaje"],
                ["monto_fijo", "Valor fijo"],
              ] as const
            ).map(([v, n]) => (
              <button key={v} type="button" aria-pressed={comision === v} onClick={() => setComision(v)} className={`${botonOpcion(comision === v)} px-2`}>
                {n}
              </button>
            ))}
          </div>
          {comision === "porcentaje" && input("comisionPct", "Porcentaje", { numerico: true, max: 3 })}
          {comision === "monto_fijo" && input("comisionMonto", "Valor por unidad", { numerico: true, max: 12 })}
        </fieldset>
        <label className="toque flex cursor-pointer items-center gap-3">
          <input type="checkbox" checked={controla} onChange={(e) => setControla(e.target.checked)} className="size-5 accent-llanta" />
          <span className="font-bold">Llevar el conteo de unidades</span>
        </label>
        {controla && input("stockMinimo", "Avisar cuando queden", { numerico: true, max: 6 })}
        {p && (
          <label className="toque flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="size-5 accent-llanta" />
            <span className="font-bold">Se sigue vendiendo</span>
          </label>
        )}
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Guardando…" : p ? "Guardar cambios" : "Agregar producto"}
        </button>
      </form>
    </Hoja>
  );
}

function HojaMovimiento({ producto: p, barberos, alCerrar }: { producto: ProductoInventario; barberos: Inventario["barberos"]; alCerrar: () => void }) {
  const id = useId();
  const [tipo, setTipo] = useState<TipoMov>("entrada");
  const [cantidad, setCantidad] = useState("");
  const [costo, setCosto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [barbero, setBarbero] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const n = cantidad.trim() === "" ? null : Number.parseInt(cantidad, 10);

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (n === null || Number.isNaN(n) || n < 0) return setError(tipo === "ajuste" ? "Escribe cuántas unidades contaste." : "Escribe la cantidad.");
    const costoUnitario = costo.trim() === "" ? undefined : aPesos(costo);
    if (costoUnitario === null) return setError("El costo debe ser en pesos, sin decimales.");
    if (tipo === "salida_barbero" && !barbero) return setError("Elige el barbero.");
    if ((tipo === "consumo_interno" || tipo === "devolucion") && motivo.trim().length < 3) return setError("Escribe el motivo.");
    iniciar(async () => {
      const r = await movimientoInventario({
        productoId: p.id,
        tipo,
        ...(tipo === "ajuste" ? { conteo: n } : { cantidad: n }),
        ...(tipo === "entrada" && costoUnitario !== undefined ? { costoUnitario } : {}),
        ...(tipo === "salida_barbero" && barbero ? { barberoId: barbero } : {}),
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      if (r.ok) alCerrar();
      else setError(r.error);
    });
  }

  const precioBarbero = p.precioBarbero ?? p.precio;

  return (
    <Hoja abierta alCerrar={alCerrar} titulo={p.nombre}>
      <form onSubmit={guardar} className="space-y-4">
        <p className="cifras rounded-tarjeta bg-blanco px-4 py-3 ring-1 ring-aro">
          <span className="font-ui text-navaja">Hay </span>
          <span className="text-2xl font-bold">{p.stock}</span>
          <span className="font-ui text-navaja"> {p.stock === 1 ? "unidad" : "unidades"}</span>
        </p>
        <div role="group" aria-label="Movimiento" className="grid grid-cols-2 gap-2">
          {(
            [
              ["entrada", "Entrada"],
              ["ajuste", "Conteo"],
              ["salida_barbero", "Se lo lleva un barbero"],
              ["consumo_interno", "Uso del local"],
              ["devolucion", "Devolución"],
            ] as const
          ).map(([v, nombre]) => (
            <button key={v} type="button" aria-pressed={tipo === v} onClick={() => setTipo(v)} className={`${botonOpcion(tipo === v)} px-2 text-sm`}>
              {nombre}
            </button>
          ))}
        </div>
        {tipo === "salida_barbero" && (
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
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-cantidad`} className={etiqueta}>
              {tipo === "ajuste" ? "Unidades contadas" : "Cantidad"}
            </label>
            <input
              id={`${id}-cantidad`}
              inputMode="numeric"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${campo} cifras`}
            />
          </div>
          {tipo === "entrada" && (
            <div>
              <label htmlFor={`${id}-costo`} className={etiqueta}>
                Costo por unidad
              </label>
              <input id={`${id}-costo`} inputMode="numeric" value={costo} onChange={(e) => setCosto(e.target.value)} className={`${campo} cifras`} />
            </div>
          )}
        </div>
        {tipo !== "salida_barbero" && (
          <div>
            <label htmlFor={`${id}-motivo`} className={etiqueta}>
              {tipo === "entrada" ? "Proveedor o nota" : "Motivo"}
            </label>
            <input id={`${id}-motivo`} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} className={campo} />
          </div>
        )}
        {tipo === "salida_barbero" && n !== null && n > 0 && precioBarbero > 0 && (
          <p className="text-sm text-navaja">
            Se le carga <span className="cifras font-bold text-llanta">{formatearPesos(precioBarbero * n)}</span> en la próxima liquidación.
          </p>
        )}
        {tipo === "ajuste" && n !== null && n !== p.stock && (
          <p className="cifras font-bold">
            {n > p.stock ? `Sobran ${n - p.stock}` : `Faltan ${p.stock - n}`} <span className="font-ui font-normal text-navaja">frente a lo registrado</span>
          </p>
        )}
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full`}>
          {pendiente ? "Guardando…" : "Registrar"}
        </button>
      </form>
    </Hoja>
  );
}
