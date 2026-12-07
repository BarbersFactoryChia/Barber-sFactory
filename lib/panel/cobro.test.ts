import { describe, expect, it } from "vitest";
import { formatearPesos } from "@/lib/dinero";
import { armarPedido, devuelta, totalVenta, type EstadoCobro, type LineaEnCurso } from "./cobro";

const corte: LineaEnCurso = { tipo: "servicio", id: "s1", nombre: "Corte", cantidad: 1, precio: 35000, referencia: 35000, motivo: "" };
const cera: LineaEnCurso = { tipo: "producto", id: "p1", nombre: "Cera", cantidad: 2, precio: 25000, referencia: 25000, motivo: "" };
const base: EstadoCobro = { lineas: [corte], propina: 0, pago: { metodoPagoId: "efectivo" }, metodoPropina: null, vale: 0 };

describe("cobro en la pantalla", () => {
  it("suma servicios y productos por cantidad", () => {
    expect(totalVenta([corte, cera])).toBe(85000);
  });

  it("con un medio, paga todo: venta más propina", () => {
    const r = armarPedido({ ...base, propina: 5000 }, { citaId: "c1" });
    expect(r).toEqual({
      ok: true,
      pedido: {
        citaId: "c1",
        lineas: [{ tipo: "servicio", servicioId: "s1", precio: 35000 }],
        pagos: [{ metodoPagoId: "efectivo", monto: 40000 }],
        propina: { monto: 5000, metodoPagoId: "efectivo" },
      },
    });
  });

  it("pide motivo si el precio cambia y lo envía", () => {
    const rebajado = { ...corte, precio: 30000 };
    expect(armarPedido({ ...base, lineas: [rebajado] }, {})).toEqual({
      ok: false,
      error: "Escribe el motivo del cambio de precio de Corte.",
    });
    const r = armarPedido({ ...base, lineas: [{ ...rebajado, motivo: " Cliente frecuente " }] }, {});
    expect(r.ok && r.pedido.lineas[0]).toEqual({ tipo: "servicio", servicioId: "s1", precio: 30000, motivoPrecio: "Cliente frecuente" });
  });

  it("en pago dividido los montos deben cuadrar y la propina va en uno de esos medios", () => {
    const dividido = { dividido: [{ metodoPagoId: "efectivo", monto: 20000 }, { metodoPagoId: "bold", monto: 10000 }] };
    expect(armarPedido({ ...base, pago: dividido }, {})).toEqual({
      ok: false,
      error: `Los pagos suman ${formatearPesos(30000)} y deben sumar ${formatearPesos(35000)}.`,
    });
    const cuadra = { dividido: [{ metodoPagoId: "efectivo", monto: 20000 }, { metodoPagoId: "bold", monto: 20000 }] };
    expect(armarPedido({ ...base, propina: 5000, pago: cuadra }, {})).toEqual({
      ok: false,
      error: "Elige con qué medio llegó la propina.",
    });
    const r = armarPedido({ ...base, propina: 5000, pago: cuadra, metodoPropina: "bold", vale: 10000 }, {});
    expect(r.ok && r.pedido).toMatchObject({ propina: { monto: 5000, metodoPagoId: "bold" }, vale: { monto: 10000 } });
  });

  it("sin líneas o sin medio de pago no se cobra", () => {
    expect(armarPedido({ ...base, lineas: [] }, {}).ok).toBe(false);
    expect(armarPedido({ ...base, pago: { metodoPagoId: null } }, {})).toEqual({ ok: false, error: "Elige cómo paga." });
  });

  it("calcula la devuelta solo si el billete alcanza", () => {
    expect(devuelta(50000, 40000)).toBe(10000);
    expect(devuelta(20000, 40000)).toBeNull();
    expect(devuelta(null, 40000)).toBeNull();
  });
});
