/**
 * Lectura del Excel del negocio (Barberia_Operaciones.xlsx). Solo lee valores calculados, nunca
 * fórmulas. No imprime nada: devuelve filas tipadas para que el plan decida qué hacer con ellas.
 *
 * Detalles de exceljs que importan aquí:
 *   - Una celda con fórmula llega como { formula | sharedFormula, result }. Cuando el valor
 *     calculado guardado es 0, Excel no lo escribe y `result` no llega: se toma como 0 y la
 *     conciliación de totales lo confirma.
 *   - Las fechas llegan como Date a la medianoche UTC: se usan sus componentes UTC.
 */
import ExcelJS from "exceljs";
import { normalizarTexto } from "../../lib/texto";

export type FilaVenta = {
  fila: number;
  item: number | null;
  cliente: string | null;
  telefono: string | null;
  cumple: { dia: number; mes: number } | null;
  /** true si la celda de cumpleaños traía algo que no se pudo leer como fecha. */
  cumpleIlegible: boolean;
  servicio: string | null;
  productos: string | null;
  cantidadProducto: number | null;
  valorUnitario: number | null;
  totalVenta: number | null;
  valorServicios: number | null;
  valorProducto: number | null;
  aplicaComision: string | null;
  comisionBarbero: number | null;
  comisionProductos: number | null;
  utilidad: number | null;
  fecha: string | null;
  metodoPago: string | null;
  vales: number | null;
  /** true si el vale estaba escrito como texto ("8.000") y no como número. */
  valesComoTexto: boolean;
  barbero: string | null;
  observaciones: string | null;
  liquidado: string | null;
  costoIndividual: number | null;
};

/** Las liquidaciones pasadas no se importan: de la hoja solo se usan la fecha y el arriendo. */
export type FilaLiquidacion = {
  fila: number;
  fecha: string | null;
  comisiones: number | null;
  arriendo: number | null;
  pagado: number | null;
};

export type HojaLiquidaciones = {
  hoja: string;
  /** Nombre que va después de "Liquidaciones_" en el nombre de la hoja. */
  barbero: string;
  filas: FilaLiquidacion[];
};

export type ConteoInventario = {
  hoja: string;
  fecha: string;
  items: { fila: number; producto: string; precio: number | null; cantidad: number }[];
};

export type CompraInventario = {
  fila: number;
  descripcion: string;
  fecha: string | null;
  cantidad: number | null;
  costoUnitario: number | null;
  precioPublico: number | null;
};

export type LibroLeido = {
  hojas: string[];
  ventas: FilaVenta[];
  /** Filas debajo de la tabla de ventas que tienen algo escrito: no se importan. */
  filasFueraDeTabla: number;
  liquidaciones: HojaLiquidaciones[];
  conteo: ConteoInventario | null;
  compras: CompraInventario[];
};

// ---------------------------------------------------------------------------------------------
// Valores de celda
// ---------------------------------------------------------------------------------------------

type Celda = ExcelJS.CellValue;

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !(v instanceof Date);
}

/** Valor calculado de la celda: resuelve fórmulas, texto enriquecido e hipervínculos. */
export function valorCalculado(v: Celda): { valor: unknown; formulaSinResultado: boolean } {
  if (esObjeto(v)) {
    if ("result" in v) return valorCalculado(v.result as Celda);
    if ("formula" in v || "sharedFormula" in v) return { valor: null, formulaSinResultado: true };
    if ("richText" in v && Array.isArray(v.richText)) {
      return { valor: v.richText.map((t: { text?: string }) => t.text ?? "").join(""), formulaSinResultado: false };
    }
    if ("text" in v) return { valor: v.text, formulaSinResultado: false };
    if ("error" in v) return { valor: null, formulaSinResultado: false };
  }
  return { valor: v ?? null, formulaSinResultado: false };
}

/** "35.000", "$ 35000", "35000" → 35000. Devuelve null si no es un número. */
export function numeroDeTexto(texto: string): number | null {
  const limpio = texto.replace(/[$\s ]/g, "");
  if (!limpio) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(limpio)) return Number(limpio.replace(/\./g, ""));
  if (/^-?\d{1,3}(,\d{3})+$/.test(limpio)) return Number(limpio.replace(/,/g, ""));
  if (/^-?\d+([.,]\d+)?$/.test(limpio)) return Number(limpio.replace(",", "."));
  return null;
}

export function numero(v: Celda): number | null {
  const { valor, formulaSinResultado } = valorCalculado(v);
  if (formulaSinResultado) return 0;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "string") return numeroDeTexto(valor);
  return null;
}

export function texto(v: Celda): string | null {
  const { valor } = valorCalculado(v);
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return fechaIso(valor);
  const t = String(valor).replace(/\s+/g, " ").trim();
  return t ? t : null;
}

const dos = (n: number) => String(n).padStart(2, "0");

function fechaIso(d: Date): string {
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
}

/** Número de serie de Excel (días desde 1899-12-30) a fecha. */
function fechaDeSerie(serie: number): string | null {
  if (!Number.isFinite(serie) || serie < 1 || serie > 2958465) return null;
  return fechaIso(new Date(Date.UTC(1899, 11, 30) + Math.floor(serie) * 86_400_000));
}

function fechaValida(anio: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return fechaIso(d);
}

export function fecha(v: Celda): string | null {
  const { valor } = valorCalculado(v);
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : fechaIso(valor);
  if (typeof valor === "number") return fechaDeSerie(valor);
  if (typeof valor === "string") {
    const t = valor.trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
    if (m) return fechaValida(Number(m[1]), Number(m[2]), Number(m[3]));
    m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t);
    if (m) return fechaValida(Number(m[3]), Number(m[2]), Number(m[1]));
  }
  return null;
}

const MESES: Record<string, number> = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12,
};

/** Del cumpleaños solo interesan día y mes. Acepta fechas, "15 mar", "15 marzo 1990", "15/03". */
export function cumpleanos(v: Celda): { cumple: { dia: number; mes: number } | null; ilegible: boolean } {
  const { valor } = valorCalculado(v);
  if (valor === null || valor === undefined) return { cumple: null, ilegible: false };
  const iso = fecha(v);
  if (iso) return { cumple: { dia: Number(iso.slice(8, 10)), mes: Number(iso.slice(5, 7)) }, ilegible: false };
  if (typeof valor !== "string" || !valor.trim()) return { cumple: null, ilegible: false };
  const t = normalizarTexto(valor);
  let m = /^(\d{1,2}) ([a-z]{3})[a-z]*( \d{2,4})?$/.exec(t);
  let dia: number | null = null;
  let mes: number | null = null;
  if (m) {
    dia = Number(m[1]);
    mes = MESES[m[2] ?? ""] ?? null;
  } else if ((m = /^(\d{1,2}) (\d{1,2})( \d{2,4})?$/.exec(t))) {
    dia = Number(m[1]);
    mes = Number(m[2]);
  }
  if (dia && mes && fechaValida(2000, mes, dia)) return { cumple: { dia, mes }, ilegible: false };
  return { cumple: null, ilegible: true };
}

// ---------------------------------------------------------------------------------------------
// Hojas
// ---------------------------------------------------------------------------------------------

/** Ubica cada encabezado por su nombre (sin tildes ni mayúsculas), no por su letra de columna. */
function columnas(ws: ExcelJS.Worksheet, filaEncabezado: number): Map<string, number> {
  const mapa = new Map<string, number>();
  ws.getRow(filaEncabezado).eachCell({ includeEmpty: false }, (celda, col) => {
    const nombre = normalizarTexto(texto(celda.value));
    if (nombre && !mapa.has(nombre)) mapa.set(nombre, col);
  });
  return mapa;
}

const ENCABEZADOS_VENTAS = {
  item: "item",
  cliente: "cliente",
  telefono: "telefono",
  cumple: "cumpleanos",
  servicio: "servicio",
  productos: "productos",
  cantidadProducto: "cantidad producto",
  valorUnitario: "valor unit prod",
  totalVenta: "total venta",
  valorServicios: "valor servicios",
  valorProducto: "valor producto",
  aplicaComision: "aplica comision",
  comisionBarbero: "comision barbero",
  comisionProductos: "comisiones productos barbero",
  utilidad: "utilidad bruta",
  fecha: "fecha servicio",
  metodoPago: "metodo de pago",
  vales: "vales",
  barbero: "barbero",
  observaciones: "observaciones",
  liquidado: "liquidado",
  costoIndividual: "costeo individual",
} as const;

type ClaveVenta = keyof typeof ENCABEZADOS_VENTAS;

/** Última fila de la tabla de Excel de la hoja (si la hay). */
function ultimaFilaDeTabla(ws: ExcelJS.Worksheet): number | null {
  const tablas = (ws as unknown as { getTables?: () => unknown[] }).getTables?.() ?? [];
  for (const t of tablas) {
    const modelo = (t as { table?: { tableRef?: string; ref?: string } }).table;
    const ref = modelo?.tableRef ?? modelo?.ref;
    const m = ref ? /:[A-Z]+(\d+)$/.exec(ref) : null;
    if (m) return Number(m[1]);
  }
  return null;
}

function filaVacia(ws: ExcelJS.Worksheet, r: number): boolean {
  let vacia = true;
  ws.getRow(r).eachCell({ includeEmpty: false }, (c) => {
    if (texto(c.value) !== null) vacia = false;
  });
  return vacia;
}

function leerVentas(ws: ExcelJS.Worksheet): { ventas: FilaVenta[]; filasFueraDeTabla: number } {
  const mapa = columnas(ws, 1);
  const col = {} as Record<ClaveVenta, number | undefined>;
  for (const [clave, encabezado] of Object.entries(ENCABEZADOS_VENTAS) as [ClaveVenta, string][]) {
    col[clave] = mapa.get(encabezado);
  }
  const faltan = (["fecha", "barbero", "totalVenta", "servicio"] as const).filter((c) => col[c] === undefined);
  if (faltan.length) throw new Error(`La hoja Ventas no tiene las columnas: ${faltan.join(", ")}`);

  let ultima = ultimaFilaDeTabla(ws);
  if (ultima === null) {
    ultima = 1;
    for (let r = 2; r <= ws.rowCount; r++) if (!filaVacia(ws, r)) ultima = r;
  }

  const ventas: FilaVenta[] = [];
  for (let r = 2; r <= ultima; r++) {
    const fila = ws.getRow(r);
    const celda = (c: ClaveVenta): Celda => (col[c] === undefined ? null : fila.getCell(col[c]!).value);
    const cumple = cumpleanos(celda("cumple"));
    const vales = celda("vales");
    ventas.push({
      fila: r,
      item: numero(celda("item")),
      cliente: texto(celda("cliente")),
      telefono: texto(celda("telefono")),
      cumple: cumple.cumple,
      cumpleIlegible: cumple.ilegible,
      servicio: texto(celda("servicio")),
      productos: texto(celda("productos")),
      cantidadProducto: numero(celda("cantidadProducto")),
      valorUnitario: numero(celda("valorUnitario")),
      totalVenta: numero(celda("totalVenta")),
      valorServicios: numero(celda("valorServicios")),
      valorProducto: numero(celda("valorProducto")),
      aplicaComision: texto(celda("aplicaComision")),
      comisionBarbero: numero(celda("comisionBarbero")),
      comisionProductos: numero(celda("comisionProductos")),
      utilidad: numero(celda("utilidad")),
      fecha: fecha(celda("fecha")),
      metodoPago: texto(celda("metodoPago")),
      vales: numero(vales),
      valesComoTexto: (() => {
        const v = valorCalculado(vales).valor;
        return typeof v === "string" && v.trim() !== "";
      })(),
      barbero: texto(celda("barbero")),
      observaciones: texto(celda("observaciones")),
      liquidado: texto(celda("liquidado")),
      costoIndividual: numero(celda("costoIndividual")),
    });
  }

  let filasFueraDeTabla = 0;
  for (let r = ultima + 1; r <= ws.rowCount; r++) if (!filaVacia(ws, r)) filasFueraDeTabla++;
  return { ventas, filasFueraDeTabla };
}

function leerLiquidaciones(ws: ExcelJS.Worksheet): HojaLiquidaciones {
  const mapa = columnas(ws, 1);
  const col = {
    fecha: mapa.get("fecha"),
    comisiones: mapa.get("comisiones"),
    arriendo: mapa.get("arriendo"),
    pagado: mapa.get("pagado"),
  };
  if (col.fecha === undefined || col.comisiones === undefined) {
    throw new Error(`La hoja ${ws.name} no tiene las columnas Fecha y Comisiones`);
  }
  const filas: FilaLiquidacion[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    if (filaVacia(ws, r)) continue;
    const fila = ws.getRow(r);
    const n = (c: number | undefined) => (c === undefined ? null : numero(fila.getCell(c).value));
    filas.push({
      fila: r,
      fecha: fecha(fila.getCell(col.fecha).value),
      comisiones: n(col.comisiones),
      arriendo: n(col.arriendo),
      pagado: n(col.pagado),
    });
  }
  return { hoja: ws.name, barbero: ws.name.replace(/^liquidaci[oó]nes?[_\s-]*/i, ""), filas };
}

/**
 * Control_Inventario tiene varios bloques, cada uno con su encabezado ("Item", "Precio", "Inicial"…)
 * y una fila con las fechas. Se toma el último bloque: su columna "Inicial" es el conteo físico.
 */
function leerConteo(ws: ExcelJS.Worksheet): ConteoInventario | null {
  let bloque: { encabezado: number; fecha: string } | null = null;
  for (let r = 1; r < ws.rowCount; r++) {
    if (normalizarTexto(texto(ws.getRow(r).getCell(1).value)) !== "item") continue;
    const mapa = columnas(ws, r);
    const colInicial = mapa.get("inicial");
    if (colInicial === undefined) continue;
    const f = fecha(ws.getRow(r + 1).getCell(colInicial).value);
    if (f) bloque = { encabezado: r, fecha: f };
  }
  if (!bloque) return null;
  const mapa = columnas(ws, bloque.encabezado);
  const colInicial = mapa.get("inicial")!;
  const colPrecio = mapa.get("precio");
  const items: ConteoInventario["items"] = [];
  for (let r = bloque.encabezado + 2; r <= ws.rowCount; r++) {
    const nombre = texto(ws.getRow(r).getCell(1).value);
    if (!nombre) break;
    if (normalizarTexto(nombre) === "item") break;
    items.push({
      fila: r,
      producto: nombre,
      precio: colPrecio === undefined ? null : numero(ws.getRow(r).getCell(colPrecio).value),
      cantidad: Math.round(numero(ws.getRow(r).getCell(colInicial).value) ?? 0),
    });
  }
  return { hoja: ws.name, fecha: bloque.fecha, items };
}

function leerCompras(ws: ExcelJS.Worksheet): CompraInventario[] {
  const mapa = columnas(ws, 1);
  const c = (n: string) => mapa.get(n);
  const compras: CompraInventario[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const fila = ws.getRow(r);
    const t = (n: string) => (c(n) === undefined ? null : texto(fila.getCell(c(n)!).value));
    const n = (nombre: string) => (c(nombre) === undefined ? null : numero(fila.getCell(c(nombre)!).value));
    const descripcion = [t("producto"), t("referencia"), t("color")].filter(Boolean).join(" ");
    if (!descripcion) continue;
    compras.push({
      fila: r,
      descripcion,
      fecha: c("fecha de compra") === undefined ? null : fecha(fila.getCell(c("fecha de compra")!).value),
      cantidad: n("cantidad"),
      costoUnitario: n("precio unitario"),
      precioPublico: n("precio publico"),
    });
  }
  return compras;
}

function hoja(wb: ExcelJS.Workbook, nombre: string): ExcelJS.Worksheet | undefined {
  return wb.worksheets.find((w) => normalizarTexto(w.name) === normalizarTexto(nombre));
}

export function leerLibro(wb: ExcelJS.Workbook): LibroLeido {
  const wsVentas = hoja(wb, "Ventas");
  if (!wsVentas) throw new Error("El archivo no tiene la hoja Ventas");
  const { ventas, filasFueraDeTabla } = leerVentas(wsVentas);
  const wsConteo = hoja(wb, "Control_Inventario");
  const wsCompras = hoja(wb, "Inventario_Inicial");
  return {
    hojas: wb.worksheets.map((w) => w.name),
    ventas,
    filasFueraDeTabla,
    liquidaciones: wb.worksheets.filter((w) => /^liquidaci[oó]n/i.test(w.name)).map(leerLiquidaciones),
    conteo: wsConteo ? leerConteo(wsConteo) : null,
    compras: wsCompras ? leerCompras(wsCompras) : [],
  };
}

export async function abrirLibro(ruta: string): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(ruta);
  return wb;
}
