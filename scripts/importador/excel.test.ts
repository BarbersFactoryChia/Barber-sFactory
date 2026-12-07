import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { cumpleanos, fecha, type LibroLeido, leerLibro, numero, numeroDeTexto, texto } from "./excel";

const ENCABEZADOS = [
  "Item", "Cliente", "Telefono", "Cumpleaños", "Servicio", "Productos", "Cantidad Producto", "Valor Unit Prod",
  "Total Venta", "Valor Servicios", "Valor Producto", "Aplica Comision", "Comision Barbero",
  "Comisiones Productos Barbero", "Utilidad Bruta", "Fecha Servicio", "Metodo de Pago", "Vales", "Barbero",
  "Observaciones", "Liquidado", "Costeo Individual", "Costeo Total", "Costeado", "WeekDay", "Columna1",
];

const utc = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d));

/** Libro ficticio con lo que hace raro al Excel real: fórmulas sin valor guardado, texto enriquecido, filas fuera de la tabla. */
async function libroFicticio(): Promise<LibroLeido> {
  const wb = new ExcelJS.Workbook();
  const ventas = wb.addWorksheet("Ventas");
  const fila = (datos: Record<string, ExcelJS.CellValue>) => ENCABEZADOS.map((h) => datos[h] ?? null);
  ventas.addTable({
    name: "Table1",
    ref: "A1",
    headerRow: true,
    columns: ENCABEZADOS.map((name) => ({ name })),
    rows: [
      fila({
        Item: { formula: "ROW()-1", result: 1 } as ExcelJS.CellValue,
        Cliente: "Cliente Prueba",
        Telefono: 3990000001,
        Cumpleaños: utc(1990, 3, 15),
        Servicio: "corte",
        "Total Venta": 25000,
        "Valor Servicios": { formula: "I2-K2", result: 25000 } as ExcelJS.CellValue,
        "Valor Producto": { formula: "G2*H2" } as ExcelJS.CellValue,
        "Aplica Comision": "SI",
        "Comision Barbero": { formula: "IF(L2=\"SI\",J2*60%,0)", result: 15000 } as ExcelJS.CellValue,
        "Fecha Servicio": utc(2026, 3, 2),
        "Metodo de Pago": { richText: [{ text: "Efec" }, { text: "tivo" }] },
        Barbero: "Tomás Prueba",
        Liquidado: "SI",
      }),
      fila({
        Item: 2,
        Telefono: "399 000 0002",
        Cumpleaños: "15 mar",
        Servicio: "barba",
        "Fecha Servicio": utc(2026, 3, 3),
        Vales: "8.000",
        Barbero: "Tomás Prueba",
      }),
      fila({ Item: 3, Cumpleaños: "dato raro", "Fecha Servicio": "04/03/2026", Barbero: "Tomás Prueba" }),
    ],
  });
  ventas.getCell("A7").value = "Total del mes";

  const liq = wb.addWorksheet("Liquidaciones_Tomas");
  liq.addRow(["Fecha", "Barbero", "Comisiones", "Descuentos", "Anticipos", "Total", "Observaciones", "Arriendo", "Ahorro Tomas", "Retiros  Ahorros", "Pagado"]);
  liq.addRow([utc(2026, 3, 7), "Tomás", 33000, 0, 0, { formula: "C2-D2-E2", result: 33000 }, "nota", 50000, 10000, null, { formula: "F2-H2-I2", result: -27000 }]);
  liq.addRow([null, null, null, null, null, null, "solo una nota"]);

  const conteo = wb.addWorksheet("Control_Inventario");
  conteo.addRow(["Item", null, "Inicial", "salidas", "Final"]);
  conteo.addRow(["Item", null, utc(2026, 1, 10), utc(2026, 1, 20), utc(2026, 1, 20)]);
  conteo.addRow(["coca cola original", null, 5, 1, 4]);
  conteo.addRow([]);
  conteo.addRow(["Item", "Precio", "Inicial", "salidas", "ventas", "Final"]);
  conteo.addRow(["Item", null, utc(2026, 3, 16), utc(2026, 3, 30), utc(2026, 3, 30), utc(2026, 3, 30)]);
  conteo.addRow(["coca cola original", 5000, 10, 0, 0, { formula: "C7-D7" }]);
  conteo.addRow(["cera verde", 40000, 3, 0, 0, 3]);

  const compras = wb.addWorksheet("Inventario_Inicial");
  compras.addRow(["Item", "SKU", "Producto", "Marca", "Referencia", "Color", "Presentacion", "Cantidad", "Fecha de Compra", "Precio Unitario"]);
  compras.addRow([1, "X1", "Cera", "Marca", "Dry matte", "Verde", "Tarro", 2, utc(2026, 1, 10), 18500.4]);

  const otro = new ExcelJS.Workbook();
  await otro.xlsx.load(await wb.xlsx.writeBuffer());
  return leerLibro(otro);
}

describe("valores de celda", () => {
  it("lee números escritos como texto", () => {
    expect(numeroDeTexto("8.000")).toBe(8000);
    expect(numeroDeTexto("$ 35.000")).toBe(35000);
    expect(numeroDeTexto("1,000")).toBe(1000);
    expect(numeroDeTexto("12.5")).toBe(12.5);
    expect(numeroDeTexto("ocho")).toBeNull();
  });

  it("una fórmula sin valor guardado vale 0", () => {
    expect(numero({ formula: "G2*H2" } as ExcelJS.CellValue)).toBe(0);
    expect(numero({ formula: "A1", result: 7 } as ExcelJS.CellValue)).toBe(7);
    expect(texto({ formula: "A1" } as ExcelJS.CellValue)).toBeNull();
  });

  it("las fechas usan la fecha UTC y aceptan día/mes/año", () => {
    expect(fecha(utc(2026, 3, 2))).toBe("2026-03-02");
    expect(fecha("04/03/2026")).toBe("2026-03-04");
    expect(fecha("31/02/2026")).toBeNull();
    expect(fecha(46083)).toBe("2026-03-02");
  });

  it("del cumpleaños toma día y mes", () => {
    expect(cumpleanos(utc(1990, 3, 15)).cumple).toEqual({ dia: 15, mes: 3 });
    expect(cumpleanos("9 marzo").cumple).toEqual({ dia: 9, mes: 3 });
    expect(cumpleanos("15/03").cumple).toEqual({ dia: 15, mes: 3 });
    expect(cumpleanos("30 feb")).toEqual({ cumple: null, ilegible: true });
    expect(cumpleanos(null)).toEqual({ cumple: null, ilegible: false });
  });
});

describe("libro completo", () => {
  let libro: LibroLeido;
  beforeAll(async () => {
    libro = await libroFicticio();
  });

  it("lee solo las filas de la tabla de Ventas y cuenta las de afuera", () => {
    expect(libro.ventas.map((v) => v.fila)).toEqual([2, 3, 4]);
    expect(libro.filasFueraDeTabla).toBe(1);
  });

  it("resuelve fórmulas, texto enriquecido, fechas y números como texto", () => {
    const [a, b, c] = libro.ventas;
    expect(a).toMatchObject({
      item: 1,
      telefono: "3990000001",
      cumple: { dia: 15, mes: 3 },
      valorServicios: 25000,
      valorProducto: 0,
      comisionBarbero: 15000,
      fecha: "2026-03-02",
      metodoPago: "Efectivo",
      barbero: "Tomás Prueba",
    });
    expect(b).toMatchObject({ telefono: "399 000 0002", cumple: { dia: 15, mes: 3 }, vales: 8000, valesComoTexto: true });
    expect(c).toMatchObject({ cumple: null, cumpleIlegible: true, fecha: "2026-03-04" });
  });

  it("de las hojas de liquidaciones toma la fecha, las comisiones, el arriendo y lo pagado", () => {
    expect(libro.liquidaciones).toHaveLength(1);
    expect(libro.liquidaciones[0]).toMatchObject({ hoja: "Liquidaciones_Tomas", barbero: "Tomas" });
    expect(libro.liquidaciones[0]!.filas).toEqual([
      { fila: 2, fecha: "2026-03-07", comisiones: 33000, arriendo: 50000, pagado: -27000 },
      { fila: 3, fecha: null, comisiones: null, arriendo: null, pagado: null },
    ]);
  });

  it("toma el último conteo del inventario", () => {
    expect(libro.conteo).toEqual({
      hoja: "Control_Inventario",
      fecha: "2026-03-16",
      items: [
        { fila: 7, producto: "coca cola original", precio: 5000, cantidad: 10 },
        { fila: 8, producto: "cera verde", precio: 40000, cantidad: 3 },
      ],
    });
  });

  it("lee las compras con su costo", () => {
    expect(libro.compras).toEqual([
      { fila: 2, descripcion: "Cera Dry matte Verde", fecha: "2026-01-10", cantidad: 2, costoUnitario: 18500.4, precioPublico: null },
    ]);
  });
});
