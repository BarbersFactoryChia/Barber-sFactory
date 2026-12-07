import { describe, expect, it } from "vitest";
import {
  metodoPagoCanonico,
  nombrePropio,
  OTRO_PRODUCTO,
  OTRO_SERVICIO,
  productoCanonico,
  servicioCanonico,
  siNo,
  slugBarbero,
  VARIOS_PRODUCTOS,
} from "./catalogo";

describe("servicios escritos a mano", () => {
  it.each([
    ["corte", "Corte"],
    ["Corte + Barba", "Corte + barba"],
    ["corte+barba", "Corte + barba"],
    ["Corte y barba", "Corte + barba"],
    ["barba + corte", "Corte + barba"],
    ["corte+barba+cejas", "Corte + barba + cejas"],
    ["Corte VIP", "Corte VIP"],
    ["corte vip + barba", "Corte + barba VIP"],
    ["corte + ceja", "Corte + cejas"],
    ["corte + linea", "Corte + línea"],
    ["Corte + diseño", "Corte + diseño"],
    ["corte + shampoo", "Corte + lavado"],
    ["Manicure", "Manicure"],
  ])("%s → %s", (texto, nombre) => {
    expect(servicioCanonico(texto)?.nombre).toBe(nombre);
  });

  it("ignora los extras raros pero los informa", () => {
    const s = servicioCanonico("corte + chivera");
    expect(s?.nombre).toBe("Corte");
    expect(s?.extras).toEqual(["chivera"]);
  });

  it("lo que no reconoce queda como otro servicio", () => {
    expect(servicioCanonico("algo raro")).toMatchObject({ nombre: OTRO_SERVICIO, desconocido: true });
    expect(servicioCanonico("  ")).toBeNull();
    expect(servicioCanonico(null)).toBeNull();
  });

  it("estima la duración en múltiplos de 5 minutos", () => {
    expect(servicioCanonico("corte")?.duracionMin).toBe(40);
    expect(servicioCanonico("corte + barba VIP")?.duracionMin).toBe(80);
    expect((servicioCanonico("corte + linea")?.duracionMin ?? 1) % 5).toBe(0);
  });
});

describe("productos escritos a mano", () => {
  it.each([
    ["coca cola", "Coca-Cola original"],
    ["Coca Zero", "Coca-Cola Zero"],
    ["coronita", "Cerveza Coronita"],
    ["cera verde", "Cera verde"],
    ["Cera Roja", "Cera roja"],
    ["cera rosada", "Cera rosada"],
    ["Polvos", "Polvos texturizantes negros"],
    ["polvo blanco", "Polvos texturizantes blancos"],
    ["aceite barba", "Aceite para barba"],
    ["serum minox", "Sérum minoxidil"],
    ["agua con gas", "Agua con gas"],
    ["Agua", "Agua"],
    ["peinilla recta", "Peinilla recta"],
  ])("%s → %s", (texto, nombre) => {
    expect(productoCanonico(texto)?.nombre).toBe(nombre);
  });

  it("dos productos distintos en una fila quedan como varios productos", () => {
    expect(productoCanonico("cera verde + coronita")).toMatchObject({ nombre: VARIOS_PRODUCTOS, varios: true });
    expect(productoCanonico("cera verde + cera verde")?.nombre).toBe("Cera verde");
  });

  it("lo que no reconoce queda como otro producto", () => {
    expect(productoCanonico("cosa rara")).toMatchObject({ nombre: OTRO_PRODUCTO, desconocido: true });
  });
});

describe("métodos de pago", () => {
  it.each([
    ["Efectivo", "Efectivo", true],
    ["efectivo ", "Efectivo", true],
    ["Bold", "QR Bold", false],
    ["Bold Bre-B", "QR Bold", false],
    ["QR", "QR Bold", false],
  ])("%s → %s, activo", (texto, nombre, esEfectivo) => {
    expect(metodoPagoCanonico(texto)).toMatchObject({ nombre, esEfectivo, activo: true, reconocido: true });
  });

  it.each([
    ["Nequi", "Nequi"],
    ["Nequi SAQ", "Nequi SAQ"],
    ["nequi saqa", "Nequi SAQ"],
    ["Daviplata", "Daviplata"],
  ])("%s → %s, histórico", (texto, nombre) => {
    expect(metodoPagoCanonico(texto)).toMatchObject({ nombre, esEfectivo: false, activo: false, reconocido: true });
  });

  it("un pago mixto o vacío queda en un método histórico inactivo", () => {
    expect(metodoPagoCanonico("efectivo + bold")).toMatchObject({ activo: false, reconocido: true });
    expect(metodoPagoCanonico(null)).toMatchObject({ activo: false, reconocido: true });
  });

  it("un texto desconocido no se reconoce", () => {
    expect(metodoPagoCanonico("consignación")).toMatchObject({ reconocido: false, activo: false });
  });
});

describe("otros", () => {
  it("lee SI y NO en cualquier forma", () => {
    expect(siNo("SI")).toBe(true);
    expect(siNo("Si")).toBe(true);
    expect(siNo("sí")).toBe(true);
    expect(siNo("No")).toBe(false);
    expect(siNo("")).toBeNull();
  });

  it("arma direcciones cortas y nombres propios", () => {
    expect(slugBarbero("Tomás")).toBe("tomas");
    expect(nombrePropio("CLIENTE DE PRUEBA")).toBe("Cliente de Prueba");
    expect(nombrePropio("cliente prueba")).toBe("Cliente Prueba");
    expect(nombrePropio("Cliente McPrueba")).toBe("Cliente McPrueba");
  });
});
