import { describe, expect, it } from "vitest";
import { conciliacionDelPlan } from "./conciliacion";
import { CELULAR_FICTICIO, libroFicticio } from "./ficticio";
import { construirPlan, moda, sumarDias } from "./plan";

const plan = construirPlan(libroFicticio(), { nombreNegocio: "Barbería de Prueba" });
const codigos = (codigo: string) => plan.incidencias.filter((i) => i.codigo === codigo);
const visita = (fila: number) => plan.visitas.find((v) => v.fila === fila)!;

describe("utilidades", () => {
  it("moda con empate toma el mayor", () => {
    expect(moda([1, 2, 2, 3, 3])).toBe(3);
    expect(moda([])).toBeNull();
  });
  it("suma días cruzando meses", () => {
    expect(sumarDias("2026-02-28", 1)).toBe("2026-03-01");
    expect(sumarDias("2026-03-01", -90)).toBe("2025-12-01");
  });
});

describe("filas y barberos", () => {
  it("salta la fila vacía y avisa de las filas fuera de la tabla", () => {
    expect(codigos("fila_vacia").map((i) => i.fila)).toEqual([11]);
    expect(codigos("filas_fuera_de_tabla")).toHaveLength(1);
  });

  it("ordena los barberos por cantidad de ventas y marca inactivo al que no trabaja hace dos meses", () => {
    expect(plan.barberos.map((b) => [b.clave, b.etiqueta, b.activo])).toEqual([
      ["tomas", "Barbero A", true],
      ["ulises", "Barbero B", true],
      ["victor", "Barbero C", false],
    ]);
    expect(plan.barberos[0]!.nombre).toBe("Tomás Prueba");
    expect(plan.barberos.every((b) => b.comisionPct === 60)).toBe(true);
  });
});

describe("clientes", () => {
  it("une por nombre y celular, y una fila sin celular se une al único cliente con ese nombre", () => {
    expect(plan.clientes).toHaveLength(3);
    expect(visita(2).cliente).toBe(visita(3).cliente);
    expect(visita(2).cliente).toBe(visita(7).cliente);
    const uno = plan.clientes.find((c) => c.clave === visita(2).cliente)!;
    expect(uno).toMatchObject({ telefono: CELULAR_FICTICIO, cumpleDia: 15, cumpleMes: 3 });
  });

  it("normaliza el celular con indicativo y el nombre en mayúsculas", () => {
    const dos = plan.clientes.find((c) => c.clave === visita(4).cliente)!;
    expect(dos).toMatchObject({ nombre: "Cliente Dos Prueba", telefono: CELULAR_FICTICIO });
  });

  it("no fusiona a dos personas con el mismo celular: lo sugiere", () => {
    expect(visita(4).cliente).not.toBe(visita(2).cliente);
    expect(plan.sugerencias).toEqual([
      expect.objectContaining({ motivo: "mismo_telefono" }),
    ]);
  });

  it("las claves de clientes no dejan ver el nombre ni el teléfono", () => {
    for (const c of plan.clientes) expect(c.clave).toMatch(/^cli-[0-9a-f]{32}$/);
    for (const v of plan.visitas) expect(v.clave).toMatch(/^vis-[0-9a-f]{32}$/);
  });
});

describe("ventas", () => {
  it("una fila es una venta y la fila de solo vale no crea venta", () => {
    expect(plan.visitas.map((v) => v.fila)).toEqual([2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14]);
    expect(plan.cargos).toEqual([expect.objectContaining({ fila: 5, monto: 20000, barbero: "tomas" })]);
  });

  it("la comisión del 60 % queda como porcentaje y la otra como monto manual", () => {
    expect(visita(2).lineas[0]).toMatchObject({ comisionTipo: "porcentaje", comisionPct: 60, comisionMonto: 21000 });
    expect(visita(10).lineas[0]).toMatchObject({ comisionTipo: "manual", comisionPct: null, comisionMonto: 12000 });
    expect(codigos("comision_manual").map((i) => i.fila)).toEqual([10]);
  });

  it("servicio y producto en la misma fila son dos líneas de una venta", () => {
    expect(visita(4).lineas).toEqual([
      expect.objectContaining({ tipo: "servicio", item: "corte cejas", precioUnitario: 30000 }),
      expect.objectContaining({ tipo: "producto", item: "cera verde", cantidad: 1, precioUnitario: 40000, comisionTipo: "manual", comisionMonto: 5000, costoUnitario: 18500 }),
    ]);
  });

  it("un total escrito a mano que no cuadra queda anotado y se importa la suma de las líneas", () => {
    expect(codigos("total_no_cuadra").map((i) => i.fila)).toEqual([9]);
    expect(visita(9).lineas[0]!.precioUnitario).toBe(25000);
  });

  it("marca como posible agrupación las filas del mismo cliente, día y barbero", () => {
    expect(plan.visitas.filter((v) => v.agrupacionPropuesta).map((v) => v.fila)).toEqual([3, 14]);
  });

  it("conserva el número de la fila como consecutivo", () => {
    expect(visita(2).numero).toBe(1);
    expect(visita(14).numero).toBe(13);
  });

  it("métodos: vacío y desconocido quedan como 'Sin registrar' con incidencia, sin mostrar el texto", () => {
    expect(visita(12).metodo).toBe("sin registrar");
    const desconocido = codigos("metodo_desconocido");
    expect(desconocido.map((i) => i.fila)).toEqual([12]);
    expect(desconocido[0]!.detalle).not.toMatch(/consignaci/i);
    // Las filas que solo anotan un vale no cuentan como ventas sin método.
    expect(codigos("metodo_vacio")).toEqual([]);
  });

  it("solo Efectivo y QR Bold quedan activos; Bold y Bre-B son QR Bold", () => {
    expect(plan.metodos.map((m) => [m.nombre, m.esEfectivo, m.activo])).toEqual([
      ["Efectivo", true, true],
      ["QR Bold", false, true],
      ["Nequi", false, false],
      ["Sin registrar", false, false],
    ]);
    expect(visita(3).metodo).toBe("qr bold");
    expect(visita(7).metodo).toBe("qr bold");
    expect(codigos("metodo_historico").map((i) => i.detalle)).toEqual([
      "1 ventas con Nequi: queda como método histórico, que ya no se ofrece al cobrar",
    ]);
  });
});

describe("catálogo", () => {
  it("toma el precio más frecuente reciente y estima la duración", () => {
    const corte = plan.servicios.find((s) => s.clave === "corte")!;
    expect(corte).toMatchObject({ nombre: "Corte", precio: 25000, duracionMin: 40, activo: true });
  });

  it("los productos contados quedan activos con el precio del conteo y su costo de compra", () => {
    const cera = plan.productos.find((p) => p.clave === "cera verde")!;
    expect(cera).toMatchObject({ precio: 40000, activo: true, comisionTipo: "monto_fijo", comisionMonto: 5000, costo: 18500 });
    const coca = plan.productos.find((p) => p.clave === "coca cola original")!;
    expect(coca).toMatchObject({ precio: 5000, comisionTipo: "ninguna", activo: true });
  });
});

describe("inventario", () => {
  it("el conteo es el punto de partida y solo descuentan las ventas desde ese día", () => {
    expect(plan.inventario.map((a) => [a.producto, a.cantidad])).toEqual([
      ["coca cola original", 10],
      ["cera verde", 3],
    ]);
    expect(visita(8).lineas[0]!.descontarInventario).toBe(true);
    expect(visita(4).lineas[1]!.descontarInventario).toBe(false);
    expect(conciliacionDelPlan(plan).stock).toEqual({ "coca cola original": 8, "cera verde": 3 });
  });
});

describe("corte de liquidación", () => {
  const barbero = (clave: string) => plan.barberos.find((b) => b.clave === clave)!;

  it("cada barbero se liquida desde el día siguiente a su última venta marcada como liquidada", () => {
    expect(plan.barberos.map((b) => [b.clave, b.liquidarDesde])).toEqual([
      ["tomas", "2026-03-11"],
      ["ulises", "2026-03-06"],
      ["victor", null],
    ]);
    expect(codigos("sin_corte")).toHaveLength(1);
    expect(codigos("corte_distinto_de_la_hoja")).toEqual([]);
  });

  it("de la hoja de liquidaciones solo toma el arriendo", () => {
    expect(barbero("tomas").arriendo).toBe(50000);
    expect(barbero("ulises").arriendo).toBe(0);
  });

  it("avisa si la hoja no coincide con lo marcado en Ventas", () => {
    const libro = libroFicticio();
    libro.liquidaciones[0]!.filas[1]!.fecha = "2026-03-15";
    const otro = construirPlan(libro, { nombreNegocio: "Barbería de Prueba" });
    expect(otro.barberos[0]!.liquidarDesde).toBe("2026-03-11");
    expect(otro.incidencias.filter((i) => i.codigo === "corte_distinto_de_la_hoja")).toHaveLength(1);
  });

  it("sin ventas marcadas, el corte sale de la hoja", () => {
    const libro = libroFicticio();
    for (const v of libro.ventas) v.liquidado = null;
    const otro = construirPlan(libro, { nombreNegocio: "Barbería de Prueba" });
    expect(otro.barberos.map((b) => b.liquidarDesde)).toEqual(["2026-03-11", null, null]);
    expect(otro.incidencias.filter((i) => i.codigo === "corte_por_la_hoja")).toHaveLength(1);
  });

  it("solo se importan los vales desde el corte; los anteriores ya se descontaron", () => {
    expect(plan.cargos.map((c) => [c.fila, c.monto])).toEqual([[5, 20000]]);
    expect(plan.valesAnteriores.map((c) => [c.fila, c.monto])).toEqual([[15, 10000]]);
  });

  it("las ventas anteriores al corte sin marcar se dan por pagadas, con aviso", () => {
    const aviso = codigos("venta_sin_marcar_antes_del_corte");
    expect(aviso).toHaveLength(1);
    expect(aviso[0]!.detalle).toMatch(/^Barbero A: 1 ventas anteriores al 2026-03-11/);
  });

  it("lo pendiente de liquidar son las ventas desde el corte", () => {
    expect(conciliacionDelPlan(plan).pendientes).toEqual({
      tomas: { ventas: 3, comision: 35400 },
      ulises: { ventas: 1, comision: 15000 },
      victor: { ventas: 1, comision: 12000 },
    });
  });
});

describe("totales", () => {
  it("el plan suma lo mismo que las líneas y explica la diferencia con el Excel", () => {
    const c = conciliacionDelPlan(plan);
    expect(c).toMatchObject({
      visitas: 11,
      total: 299000,
      servicios: 249000,
      productos: 50000,
      comisionServicios: 146400,
      comisionProductos: 5000,
      clientes: 3,
      vales: { cantidad: 1, total: 20000 },
    });
    // El Excel suma 5.000 menos por el total escrito a mano de la fila 9.
    expect(plan.totalesExcel.totalVenta).toBe(294000);
    expect(plan.totalesExcel.vales).toBe(30000);
  });

  it("dos corridas sobre el mismo Excel dan las mismas claves", () => {
    const otra = construirPlan(libroFicticio(), { nombreNegocio: "Barbería de Prueba" });
    expect(otra.visitas.map((v) => v.clave)).toEqual(plan.visitas.map((v) => v.clave));
    expect(otra.cargos.map((c) => c.clave)).toEqual(plan.cargos.map((c) => c.clave));
  });
});
