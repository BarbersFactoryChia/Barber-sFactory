/**
 * Cuentas del cobro en la pantalla: total, pagos y el pedido que se envía a panel_cobrar. La base
 * vuelve a calcular y validar todo (precios, comisiones, que los pagos cuadren); esto solo evita
 * enviar un cobro que de todas formas sería rechazado y muestra los errores en el momento.
 * Todo en pesos enteros.
 */
import { formatearPesos } from "@/lib/dinero";
import type { LineaCobro, PedidoCobro } from "./tipos";

export type LineaEnCurso = {
  tipo: "servicio" | "producto";
  id: string;
  nombre: string;
  cantidad: number;
  precio: number;
  /** Precio del catálogo (o el que se le dio al cliente al reservar). */
  referencia: number;
  motivo: string;
};

export type Pago = { metodoPagoId: string; monto: number };

export type EstadoCobro = {
  lineas: LineaEnCurso[];
  propina: number;
  /** Un solo medio (paga todo) o varios montos (pago dividido). */
  pago: { metodoPagoId: string | null } | { dividido: Pago[] };
  /** Medio de la propina cuando el pago está dividido. */
  metodoPropina: string | null;
  vale: number;
};

export function totalVenta(lineas: readonly LineaEnCurso[]): number {
  return lineas.reduce((t, l) => t + l.cantidad * l.precio, 0);
}

export function cambioDePrecio(l: LineaEnCurso): boolean {
  return l.precio !== l.referencia;
}

/** Devuelta para quien paga en efectivo con un billete más grande (null si no alcanza). */
export function devuelta(recibido: number | null, efectivo: number): number | null {
  if (recibido === null || recibido < efectivo) return null;
  return recibido - efectivo;
}

export function armarPedido(
  e: EstadoCobro,
  contexto: { citaId?: string; barberoId?: string; clienteId?: string },
): { ok: true; pedido: PedidoCobro } | { ok: false; error: string } {
  if (e.lineas.length === 0) return { ok: false, error: "Agrega al menos un servicio o producto." };
  for (const l of e.lineas) {
    if (cambioDePrecio(l) && l.motivo.trim().length < 3) {
      return { ok: false, error: `Escribe el motivo del cambio de precio de ${l.nombre}.` };
    }
  }
  const total = totalVenta(e.lineas);
  const aPagar = total + e.propina;

  let pagos: Pago[];
  if ("dividido" in e.pago) {
    pagos = e.pago.dividido.filter((p) => p.monto > 0);
    const suma = pagos.reduce((t, p) => t + p.monto, 0);
    if (pagos.length === 0) return { ok: false, error: "Escribe cuánto paga con cada medio." };
    if (suma !== aPagar) {
      return { ok: false, error: `Los pagos suman ${formatearPesos(suma)} y deben sumar ${formatearPesos(aPagar)}.` };
    }
  } else {
    if (!e.pago.metodoPagoId) return { ok: false, error: "Elige cómo paga." };
    pagos = [{ metodoPagoId: e.pago.metodoPagoId, monto: aPagar }];
  }
  if (aPagar === 0) return { ok: false, error: "El total es $ 0: revisa los precios." };

  let propina: PedidoCobro["propina"];
  if (e.propina > 0) {
    const metodo = pagos.length === 1 ? pagos[0]!.metodoPagoId : e.metodoPropina;
    if (!metodo || !pagos.some((p) => p.metodoPagoId === metodo)) {
      return { ok: false, error: "Elige con qué medio llegó la propina." };
    }
    propina = { monto: e.propina, metodoPagoId: metodo };
  }

  const lineas: LineaCobro[] = e.lineas.map((l) => {
    const motivo = cambioDePrecio(l) ? { motivoPrecio: l.motivo.trim() } : {};
    return l.tipo === "servicio"
      ? { tipo: "servicio", servicioId: l.id, precio: l.precio, ...motivo }
      : { tipo: "producto", productoId: l.id, cantidad: l.cantidad, precio: l.precio, ...motivo };
  });

  return {
    ok: true,
    pedido: {
      ...contexto,
      lineas,
      pagos,
      ...(propina ? { propina } : {}),
      ...(e.vale > 0 ? { vale: { monto: e.vale } } : {}),
    },
  };
}
