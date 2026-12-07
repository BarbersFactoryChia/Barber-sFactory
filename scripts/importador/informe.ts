/**
 * Informes del importador.
 *   - resumenConsola: lo que se imprime. Solo conteos y totales; los barberos aparecen como
 *     "Barbero A", "Barbero B"… y nunca hay nombres, teléfonos ni cumpleaños de clientes.
 *   - informeMarkdown: el detalle para el dueño, en datos/importacion/informe.md (carpeta que
 *     nunca se versiona). Tampoco lleva datos de clientes: solo números de fila.
 */
import { formatearPesosConSigno } from "../../lib/dinero";
import type { Conciliacion } from "./conciliacion";
import type { FilaVenta, LibroLeido } from "./excel";
import type { Gravedad, Incidencia, Plan, VisitaPlan } from "./plan";

const pesos = (n: number) => formatearPesosConSigno(n);
const miles = (n: number) => n.toLocaleString("es-CO");

// ---------------------------------------------------------------------------------------------
// Comparación con los totales del Excel
// ---------------------------------------------------------------------------------------------

export type Comparacion = {
  concepto: string;
  excel: number;
  importado: number;
  /** Filas donde el valor del Excel y el importado no coinciden (explican la diferencia). */
  filas: { fila: number; excel: number; importado: number }[];
};

const subtotal = (v: VisitaPlan, tipo?: "servicio" | "producto") =>
  v.lineas.filter((l) => !tipo || l.tipo === tipo).reduce((s, l) => s + l.cantidad * l.precioUnitario, 0);
const comision = (v: VisitaPlan, tipo?: "servicio" | "producto") =>
  v.lineas.filter((l) => !tipo || l.tipo === tipo).reduce((s, l) => s + l.comisionMonto, 0);

export function compararConExcel(libro: LibroLeido, plan: Plan): Comparacion[] {
  const visitaPorFila = new Map(plan.visitas.map((v) => [v.fila, v]));
  const valePorFila = new Map([...plan.cargos, ...plan.valesAnteriores].map((c) => [c.fila, c.monto]));
  const conceptos: [string, (f: FilaVenta) => number | null, (v: VisitaPlan | undefined, fila: number) => number][] = [
    ["Total venta", (f) => f.totalVenta, (v) => (v ? subtotal(v) : 0)],
    ["Valor servicios", (f) => f.valorServicios, (v) => (v ? subtotal(v, "servicio") : 0)],
    ["Valor producto", (f) => f.valorProducto, (v) => (v ? subtotal(v, "producto") : 0)],
    ["Comisión de servicios", (f) => f.comisionBarbero, (v) => (v ? comision(v, "servicio") : 0)],
    ["Comisión de productos", (f) => f.comisionProductos, (v) => (v ? comision(v, "producto") : 0)],
    ["Utilidad bruta", (f) => f.utilidad, (v) => (v ? subtotal(v) - comision(v) : 0)],
    ["Vales (descontados y pendientes)", (f) => f.vales, (_v, fila) => valePorFila.get(fila) ?? 0],
  ];
  return conceptos.map(([concepto, deExcel, importado]) => {
    let totalExcel = 0;
    let totalImportado = 0;
    const filas: Comparacion["filas"] = [];
    for (const f of libro.ventas) {
      const e = deExcel(f) ?? 0;
      const i = importado(visitaPorFila.get(f.fila), f.fila);
      totalExcel += e;
      totalImportado += i;
      if (e !== i) filas.push({ fila: f.fila, excel: e, importado: i });
    }
    return { concepto, excel: totalExcel, importado: totalImportado, filas };
  });
}

// ---------------------------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------------------------

export const DESCRIPCIONES: Record<string, string> = {
  fila_vacia: "Fila vacía dentro de la tabla de ventas.",
  fila_sin_fecha: "Fila sin fecha: no se importa.",
  fila_sin_barbero: "Fila sin barbero: no se importa.",
  filas_fuera_de_tabla: "Filas escritas debajo de la tabla de ventas: no son ventas y no se importan.",
  metodo_vacio: "Venta sin método de pago: queda como «Sin registrar».",
  metodo_desconocido: "Método de pago que no se reconoce: queda como «Sin registrar». El texto no se copia aquí porque podría ser un nombre.",
  pago_mixto: "Dos métodos de pago en una misma celda: queda como «Pago mixto (histórico)».",
  telefono_invalido: "Teléfono que no es un celular colombiano de 10 dígitos.",
  cumple_ilegible: "Cumpleaños que no se pudo leer.",
  cumple_distinto: "El mismo cliente tiene cumpleaños distintos en varias filas: queda el más frecuente.",
  ventas_sin_cliente: "Ventas sin nombre de cliente.",
  servicio_vacio_con_valor: "Hay valor de servicio pero no dice qué servicio: queda como «Otro servicio».",
  servicio_no_reconocido: "Servicio que no se reconoce: queda como «Otro servicio» con el texto original en la venta.",
  producto_vacio_con_valor: "Hay valor de producto pero no dice qué producto: queda como «Otro producto».",
  producto_no_reconocido: "Producto que no se reconoce: queda como «Otro producto» con el texto original en la venta.",
  varios_productos: "Dos productos distintos en una sola fila: quedan como «Varios productos» (no descuentan inventario).",
  producto_valor_no_cuadra: "Cantidad por valor unitario no da el Valor Producto: se respeta el Valor Producto.",
  comision_manual: "La comisión no es el 60 % del servicio: se importa tal cual, como comisión manual.",
  comision_producto_sin_producto: "Hay comisión de productos pero no producto.",
  vale_negativo: "Vale negativo: no se importa.",
  vale_como_texto: "Vale escrito como texto en lugar de número: se leyó el número.",
  fila_solo_vale: "Fila que solo registra un vale: se importa el vale, sin venta.",
  fila_sin_venta: "Fila sin servicio ni producto: no se importa.",
  total_no_cuadra: "El Total Venta escrito no es servicios + productos: se importa servicios + productos.",
  item_repetido: "Número de venta repetido: el sistema le asigna uno nuevo.",
  importe_con_decimales: "Importe con decimales: se redondea al peso.",
  valor_servicios_negativo: "Valor de servicios negativo: el servicio no se importa.",
  valor_producto_negativo: "Valor de producto negativo: el producto no se importa.",
  conteo_repetido: "El mismo producto aparece dos veces en el conteo: se suman.",
  stock_negativo: "Se vendió más de lo contado: el inventario queda negativo hasta que se corrija.",
  hoja_sin_barbero: "Hoja de liquidaciones que no corresponde a ningún barbero de Ventas: no se usa.",
  metodo_historico: "Método de pago que el negocio ya no usa (solo cobra en efectivo o con QR Bold): las ventas pasadas lo conservan como método histórico.",
  corte_distinto_de_la_hoja: "La última venta marcada como liquidada no coincide con la última liquidación de la hoja. Se toma lo marcado en Ventas; revisa con el barbero desde qué día se le debe.",
  corte_por_la_hoja: "Barbero sin ventas marcadas como liquidadas: el corte sale de su hoja de liquidaciones.",
  sin_corte: "Barbero sin ventas marcadas como liquidadas ni hoja de liquidaciones: todas sus ventas quedan pendientes de liquidar.",
  venta_sin_marcar_antes_del_corte: "Ventas anteriores al corte de su barbero sin «SI» en Liquidado: se dan por pagadas con el Excel.",
  vale_ilegible: "La celda de vales tiene texto que no es un número: no se importa.",
};

const ORDEN_GRAVEDAD: Record<Gravedad, number> = { error: 0, advertencia: 1, info: 2 };
const NOMBRE_GRAVEDAD: Record<Gravedad, string> = { error: "error", advertencia: "advertencia", info: "informativa" };

function agruparIncidencias(incidencias: Incidencia[]) {
  const grupos = new Map<string, { codigo: string; gravedad: Gravedad; lista: Incidencia[] }>();
  for (const i of incidencias) {
    const g = grupos.get(i.codigo) ?? { codigo: i.codigo, gravedad: i.gravedad, lista: [] };
    g.lista.push(i);
    grupos.set(i.codigo, g);
  }
  return [...grupos.values()].sort(
    (a, b) => ORDEN_GRAVEDAD[a.gravedad] - ORDEN_GRAVEDAD[b.gravedad] || b.lista.length - a.lista.length,
  );
}

/** "2, 3, 5-9, 14" */
function rangos(filas: number[]): string {
  const ordenadas = [...new Set(filas)].sort((a, b) => a - b);
  const partes: string[] = [];
  for (let i = 0; i < ordenadas.length; i++) {
    let j = i;
    while (j + 1 < ordenadas.length && ordenadas[j + 1] === ordenadas[j]! + 1) j++;
    partes.push(i === j ? String(ordenadas[i]) : `${ordenadas[i]}-${ordenadas[j]}`);
    i = j;
  }
  return partes.join(", ");
}

function datosGenerales(plan: Plan) {
  const etiqueta = new Map(plan.barberos.map((b) => [b.clave, b.etiqueta]));
  const ventasPorBarbero = new Map<string, number>();
  for (const v of plan.visitas) ventasPorBarbero.set(v.barbero, (ventasPorBarbero.get(v.barbero) ?? 0) + 1);
  const corte = new Map(plan.barberos.map((b) => [b.clave, b.liquidarDesde]));
  const pendientes = new Map<string, { ventas: number; comision: number }>();
  for (const v of plan.visitas) {
    const desde = corte.get(v.barbero);
    if (desde && v.fecha < desde) continue;
    const e = pendientes.get(v.barbero) ?? { ventas: 0, comision: 0 };
    e.ventas++;
    e.comision += comision(v);
    pendientes.set(v.barbero, e);
  }
  const suma = (lista: { monto: number }[]) => lista.reduce((s, c) => s + c.monto, 0);
  const vales = `vales pendientes: ${plan.cargos.length} por ${pesos(suma(plan.cargos))} (se importan) · ` +
    `ya descontados antes del corte: ${plan.valesAnteriores.length} por ${pesos(suma(plan.valesAnteriores))} (no se importan)`;
  return { etiqueta, ventasPorBarbero, pendientes, vales };
}

export function resumenConsola(
  libro: LibroLeido,
  plan: Plan,
  archivo: { nombre: string; sha256: string },
  comparacion: Comparacion[],
): string[] {
  const { etiqueta, ventasPorBarbero, pendientes, vales } = datosGenerales(plan);
  const lineas: string[] = [];
  const conCelular = plan.clientes.filter((c) => c.telefono && /^3\d{9}$/.test(c.telefono)).length;
  const conCumple = plan.clientes.filter((c) => c.cumpleDia !== null).length;
  lineas.push(`Archivo: ${archivo.nombre} (huella ${archivo.sha256.slice(0, 12)})`);
  lineas.push(
    `Leído: ${miles(libro.ventas.length)} filas de Ventas, ${libro.liquidaciones.length} hojas de liquidaciones, ` +
      `${libro.conteo ? `conteo de inventario del ${libro.conteo.fecha} (${libro.conteo.items.length} productos)` : "sin conteo de inventario"}, ` +
      `${libro.compras.length} filas de compras.`,
  );
  lineas.push("");
  lineas.push("Lo que se va a crear:");
  lineas.push(`  Ventas: ${miles(plan.visitas.length)} · posibles agrupaciones marcadas: ${plan.visitas.filter((v) => v.agrupacionPropuesta).length} ventas`);
  lineas.push(`  Clientes: ${miles(plan.clientes.length)} (con celular: ${miles(conCelular)}, con cumpleaños: ${miles(conCumple)}), todos con autorización de datos pendiente · posibles duplicados para revisar: ${plan.sugerencias.length}`);
  lineas.push(
    `  Barberos: ${plan.barberos
      .map((b) => `${b.etiqueta} (${b.activo ? "activo" : "inactivo"}, ${miles(ventasPorBarbero.get(b.clave) ?? 0)} ventas${b.arriendo ? `, arriendo ${pesos(b.arriendo)}` : ""})`)
      .join(", ")}`,
  );
  lineas.push(
    `  Catálogo: ${plan.servicios.length} servicios (${plan.servicios.filter((s) => s.activo).length} activos, ` +
      `${plan.servicios.filter((s) => s.visibleEnReservas).length} en la reserva en línea) · ${plan.productos.length} productos ` +
      `(${plan.productos.filter((p) => p.activo).length} activos) · ${plan.metodos.length} métodos de pago (${plan.metodos.filter((m) => m.activo).length} activos)`,
  );
  lineas.push(
    `  Se liquida en el sistema desde: ${plan.barberos
      .map((b) => `${b.etiqueta} ${b.liquidarDesde ?? "el principio (sin corte)"}`)
      .join(", ")}. Las liquidaciones pasadas no se importan.`,
  );
  lineas.push(
    `  Pendiente de liquidar: ${[...pendientes].map(([b, e]) => `${etiqueta.get(b)} ${e.ventas} ventas, comisión ${pesos(e.comision)}`).join("; ") || "nada"}`,
  );
  lineas.push(`  ${vales.charAt(0).toUpperCase()}${vales.slice(1)}`);
  if (plan.fechaConteo) {
    const descuentan = plan.visitas.flatMap((v) => v.lineas).filter((l) => l.descontarInventario).length;
    lineas.push(`  Inventario: ${plan.inventario.length} productos con existencias el ${plan.fechaConteo}; ${descuentan} ventas de productos desde ese día lo descuentan`);
  }

  lineas.push("");
  lineas.push("Conciliación con los totales del Excel:");
  const ancho = Math.max(...comparacion.map((c) => c.concepto.length));
  for (const c of comparacion) {
    const dif = c.excel - c.importado;
    lineas.push(
      `  ${c.concepto.padEnd(ancho)}  Excel ${pesos(c.excel).padStart(16)}  importado ${pesos(c.importado).padStart(16)}  ` +
        (dif === 0 ? "cuadra" : `diferencia ${pesos(dif)} en ${c.filas.length} filas`),
    );
  }

  lineas.push("");
  const grupos = agruparIncidencias(plan.incidencias);
  const cuenta = (g: Gravedad) => plan.incidencias.filter((i) => i.gravedad === g).length;
  lineas.push(`Incidencias: ${cuenta("error")} errores · ${cuenta("advertencia")} advertencias · ${cuenta("info")} informativas`);
  for (const g of grupos) lineas.push(`  ${g.codigo} (${NOMBRE_GRAVEDAD[g.gravedad]}): ${g.lista.length}`);
  return lineas;
}

// ---------------------------------------------------------------------------------------------
// Informe detallado
// ---------------------------------------------------------------------------------------------

export function informeMarkdown(
  libro: LibroLeido,
  plan: Plan,
  archivo: { nombre: string; sha256: string },
  comparacion: Comparacion[],
  prueba?: { conciliacion: Conciliacion; diferencias: string[]; destino: string },
): string {
  const { ventasPorBarbero } = datosGenerales(plan);
  const md: string[] = [];
  const tabla = (encabezados: string[], filas: (string | number)[][]) => {
    md.push(`| ${encabezados.join(" | ")} |`);
    md.push(`| ${encabezados.map(() => "---").join(" | ")} |`);
    for (const f of filas) md.push(`| ${f.map((x) => String(x).replace(/\|/g, "/")).join(" | ")} |`);
    md.push("");
  };

  md.push("# Informe de importación del Excel");
  md.push("");
  md.push(`Archivo: \`${archivo.nombre}\` · huella SHA-256 \`${archivo.sha256}\``);
  md.push("");
  md.push("Este archivo está en `datos/`, que nunca se sube al repositorio. No contiene nombres, teléfonos ni cumpleaños de clientes: solo números de fila del Excel.");
  md.push("");

  md.push("## Resumen");
  md.push("");
  md.push(...resumenConsola(libro, plan, archivo, comparacion).map((l) => (l.startsWith("  ") ? `- ${l.trim()}` : l)));
  md.push("");

  md.push("## Barberos");
  md.push("");
  tabla(
    ["Etiqueta", "Nombre", "Dirección de reservas", "Estado", "Ventas", "Comisión servicios", "Arriendo por periodo", "Se liquida desde"],
    plan.barberos.map((b) => [b.etiqueta, b.nombre, `/reservar/${b.clave}`, b.activo ? "activo" : "inactivo", ventasPorBarbero.get(b.clave) ?? 0, `${b.comisionPct} %`, pesos(b.arriendo), b.liquidarDesde ?? "sin corte"]),
  );

  md.push("## Conciliación con el Excel");
  md.push("");
  md.push("Cada concepto se suma fila por fila en el Excel y en lo que se importa. Las filas donde no coinciden explican toda la diferencia.");
  md.push("");
  tabla(
    ["Concepto", "Excel", "Importado", "Diferencia", "Filas"],
    comparacion.map((c) => [c.concepto, pesos(c.excel), pesos(c.importado), pesos(c.excel - c.importado), c.filas.length]),
  );
  for (const c of comparacion.filter((x) => x.filas.length)) {
    md.push(`### ${c.concepto}: filas con diferencia`);
    md.push("");
    tabla(["Fila", "Excel", "Importado", "Diferencia"], c.filas.slice(0, 200).map((f) => [f.fila, pesos(f.excel), pesos(f.importado), pesos(f.excel - f.importado)]));
    if (c.filas.length > 200) md.push(`(y ${c.filas.length - 200} filas más)\n`);
  }

  if (prueba) {
    md.push(`## Prueba en ${prueba.destino}`);
    md.push("");
    md.push(
      prueba.diferencias.length === 0
        ? "Los totales de la base coinciden peso por peso con el plan: ventas, líneas, comisiones, pagos por método, meses, barberos, clientes, vales, pendientes de liquidar e inventario."
        : `Hay ${prueba.diferencias.length} diferencias entre el plan y la base:`,
    );
    md.push("");
    for (const d of prueba.diferencias) md.push(`- ${d}`);
    md.push("");
    md.push("### Ventas por mes (base)");
    md.push("");
    tabla(["Mes", "Total"], Object.entries(prueba.conciliacion.porMes).sort().map(([m, t]) => [m, pesos(t)]));
    md.push("### Pagos por método (base)");
    md.push("");
    const nombreMetodo = new Map(plan.metodos.map((m) => [m.clave, m.nombre]));
    tabla(["Método", "Total"], Object.entries(prueba.conciliacion.porMetodo).sort((a, b) => b[1] - a[1]).map(([m, t]) => [nombreMetodo.get(m) ?? m, pesos(t)]));
  }

  md.push("## Catálogo propuesto");
  md.push("");
  md.push("Lo que ya exista en el sistema con el mismo nombre no se modifica. El dueño revisa precios, duraciones y qué se muestra en la reserva en línea desde el panel.");
  md.push("");
  md.push("### Servicios");
  md.push("");
  tabla(
    ["Servicio", "Precio", "Duración", "Comisión", "Activo", "En reservas"],
    plan.servicios.map((s) => [s.nombre, pesos(s.precio), `${s.duracionMin} min`, s.comisionPct === null ? "la del barbero" : `${s.comisionPct} %`, s.activo ? "sí" : "no", s.visibleEnReservas ? "sí" : "no"]),
  );
  md.push("### Productos");
  md.push("");
  const stock = new Map(plan.inventario.map((a) => [a.producto, a.cantidad]));
  tabla(
    ["Producto", "Precio", "Comisión barbero", "Costo", "Activo", `Conteo ${plan.fechaConteo ?? ""}`],
    plan.productos.map((p) => [p.nombre, pesos(p.precio), p.comisionTipo === "monto_fijo" ? `${pesos(p.comisionMonto ?? 0)} por unidad` : "ninguna", p.costo === null ? "" : pesos(p.costo), p.activo ? "sí" : "no", stock.get(p.clave) ?? ""]),
  );
  md.push("### Métodos de pago");
  md.push("");
  tabla(["Método", "Efectivo", "Activo"], plan.metodos.map((m) => [m.nombre, m.esEfectivo ? "sí" : "no", m.activo ? "sí" : "no"]));

  md.push("## Liquidaciones");
  md.push("");
  md.push("Las liquidaciones pasadas no se importan: lo que el Excel marca como liquidado ya se le pagó al barbero. Cada barbero se liquida en el sistema desde el día siguiente a su última venta marcada como liquidada (columna «Se liquida desde» de la tabla de barberos). Las ventas y vales desde ese día quedan pendientes para la primera liquidación del sistema.");
  md.push("");
  md.push("## Incidencias");
  md.push("");
  for (const g of agruparIncidencias(plan.incidencias)) {
    md.push(`### ${g.codigo} · ${NOMBRE_GRAVEDAD[g.gravedad]} · ${g.lista.length}`);
    md.push("");
    if (DESCRIPCIONES[g.codigo]) md.push(DESCRIPCIONES[g.codigo]!);
    md.push("");
    const porHoja = new Map<string, number[]>();
    for (const i of g.lista) if (i.fila !== null) porHoja.set(i.hoja, [...(porHoja.get(i.hoja) ?? []), i.fila]);
    for (const [hoja, filas] of porHoja) md.push(`- ${hoja}, filas: ${rangos(filas)}`);
    const conDetalle = g.lista.filter((i) => i.detalle);
    const variados = new Set(conDetalle.map((i) => i.detalle)).size > 1 || conDetalle.some((i) => i.fila === null);
    if (variados) {
      for (const i of conDetalle.slice(0, 60)) md.push(`- ${i.fila === null ? i.hoja : `${i.hoja} ${i.fila}`}: ${i.detalle}`);
      if (conDetalle.length > 60) md.push(`- (y ${conDetalle.length - 60} más)`);
    } else if (conDetalle[0]) {
      md.push(`- ${conDetalle[0].detalle}`);
    }
    md.push("");
  }

  md.push("## Lo que no se importa");
  md.push("");
  const otras = libro.hojas.filter((h) => !/^(ventas|control_inventario|inventario_inicial|liquidaci)/i.test(h));
  md.push(`- Hojas que no se importan (solo se leen sus totales si hace falta): ${otras.join(", ") || "ninguna"}.`);
  md.push("- Liquidaciones pasadas, fondo de ahorro y préstamos: no se usan en el sistema.");
  md.push("- Propinas y pagos escritos dentro de las observaciones: quedan como texto en la venta, no como registros.");
  md.push("");
  return md.join("\n");
}
