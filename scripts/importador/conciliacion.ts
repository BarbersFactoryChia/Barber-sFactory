/**
 * Conciliación: los mismos totales calculados desde el plan y desde la base (función
 * importar_conciliacion). Si la importación quedó bien, coinciden peso por peso.
 */
import type { Plan } from "./plan";

export type Conciliacion = {
  visitas: number;
  total: number;
  servicios: number;
  productos: number;
  comisionServicios: number;
  comisionProductos: number;
  porMes: Record<string, number>;
  porBarbero: Record<string, { total: number; comision: number }>;
  porMetodo: Record<string, number>;
  clientes: number;
  /** Vales pendientes (los anteriores al corte no se importan). */
  vales: { cantidad: number; total: number };
  /** Ventas desde el corte de cada barbero: lo que falta liquidarle en el sistema. */
  pendientes: Record<string, { ventas: number; comision: number }>;
  stock: Record<string, number>;
};

const sumar = (mapa: Record<string, number>, clave: string, valor: number) => {
  mapa[clave] = (mapa[clave] ?? 0) + valor;
};

export function conciliacionDelPlan(plan: Plan): Conciliacion {
  const c: Conciliacion = {
    visitas: plan.visitas.length,
    total: 0,
    servicios: 0,
    productos: 0,
    comisionServicios: 0,
    comisionProductos: 0,
    porMes: {},
    porBarbero: {},
    porMetodo: {},
    clientes: plan.clientes.length,
    vales: { cantidad: plan.cargos.length, total: plan.cargos.reduce((s, x) => s + x.monto, 0) },
    pendientes: {},
    stock: {},
  };
  const corte = new Map(plan.barberos.map((b) => [b.clave, b.liquidarDesde]));
  for (const v of plan.visitas) {
    const desde = corte.get(v.barbero);
    const pendiente = !desde || v.fecha >= desde ? (c.pendientes[v.barbero] ??= { ventas: 0, comision: 0 }) : null;
    if (pendiente) pendiente.ventas++;
    let total = 0;
    for (const l of v.lineas) {
      const subtotal = l.cantidad * l.precioUnitario;
      total += subtotal;
      if (l.tipo === "servicio") {
        c.servicios += subtotal;
        c.comisionServicios += l.comisionMonto;
      } else {
        c.productos += subtotal;
        c.comisionProductos += l.comisionMonto;
      }
      const b = (c.porBarbero[v.barbero] ??= { total: 0, comision: 0 });
      b.total += subtotal;
      b.comision += l.comisionMonto;
      if (pendiente) pendiente.comision += l.comisionMonto;
      if (l.descontarInventario) sumar(c.stock, l.item, -l.cantidad);
    }
    c.total += total;
    sumar(c.porMes, v.fecha.slice(0, 7), total);
    if (total > 0) sumar(c.porMetodo, v.metodo, total);
  }
  for (const a of plan.inventario) sumar(c.stock, a.producto, a.cantidad);
  return c;
}

/** Convierte lo que devuelve la base (números que pueden llegar como texto) al mismo formato. */
export function leerConciliacion(dato: unknown): Conciliacion {
  const num = (x: unknown) => Number(x ?? 0);
  const mapa = (x: unknown) => Object.fromEntries(Object.entries((x ?? {}) as Record<string, unknown>).map(([k, v]) => [k, num(v)]));
  const d = (dato ?? {}) as Record<string, unknown>;
  const vales = (d.vales ?? {}) as Record<string, unknown>;
  const porBarbero = <T>(x: unknown, f: (v: Record<string, unknown>) => T) =>
    Object.fromEntries(Object.entries((x ?? {}) as Record<string, Record<string, unknown>>).map(([k, v]) => [k, f(v)]));
  return {
    visitas: num(d.visitas),
    total: num(d.total),
    servicios: num(d.servicios),
    productos: num(d.productos),
    comisionServicios: num(d.comisionServicios),
    comisionProductos: num(d.comisionProductos),
    porMes: mapa(d.porMes),
    porBarbero: porBarbero(d.porBarbero, (v) => ({ total: num(v.total), comision: num(v.comision) })),
    porMetodo: mapa(d.porMetodo),
    clientes: num(d.clientes),
    vales: { cantidad: num(vales.cantidad), total: num(vales.total) },
    pendientes: porBarbero(d.pendientes, (v) => ({ ventas: num(v.ventas), comision: num(v.comision) })),
    stock: mapa(d.stock),
  };
}

function aplanar(valor: unknown, prefijo = ""): Map<string, number> {
  const salida = new Map<string, number>();
  if (typeof valor === "number") {
    salida.set(prefijo, valor);
    return salida;
  }
  for (const [k, v] of Object.entries((valor ?? {}) as Record<string, unknown>)) {
    for (const [ck, cv] of aplanar(v, prefijo ? `${prefijo}.${k}` : k)) salida.set(ck, cv);
  }
  return salida;
}

/** Lista de diferencias "ruta: esperado X, base Y". Vacía si todo cuadra. */
export function diferencias(esperado: Conciliacion, obtenido: Conciliacion): string[] {
  const a = aplanar(esperado);
  const b = aplanar(obtenido);
  const rutas = [...new Set([...a.keys(), ...b.keys()])].sort();
  return rutas
    .filter((r) => (a.get(r) ?? 0) !== (b.get(r) ?? 0))
    .map((r) => `${r}: esperado ${a.get(r) ?? 0}, base ${b.get(r) ?? 0}`);
}
