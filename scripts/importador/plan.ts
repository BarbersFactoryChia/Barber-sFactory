/**
 * Plan de importación: traduce lo leído del Excel en lo que se va a crear en la base (catálogo,
 * clientes, ventas, vales pendientes, corte de liquidación, inventario) y en una lista de
 * incidencias. Es una función
 * pura: no toca la base ni imprime nada.
 *
 * Reglas principales (las mismas que explica el informe):
 *   - 1 fila de Ventas = 1 venta. Las filas del mismo cliente, día y barbero quedan marcadas como
 *     posible agrupación para que el dueño decida.
 *   - Precio del servicio = "Valor Servicios"; precio del producto = "Valor Producto".
 *   - Comisión: si es exactamente el 60 % queda como porcentaje; si no, como monto manual.
 *   - Clientes: mismo nombre y mismo celular = mismo cliente. Una fila sin celular se une al único
 *     cliente con ese nombre que sí lo tenga. Todos quedan con la autorización de datos pendiente.
 *   - Las liquidaciones pasadas no se importan. Cada barbero se liquida en el sistema desde el día
 *     siguiente a su última venta marcada como liquidada; los vales anteriores ya se descontaron.
 *   - Métodos de pago: Efectivo y QR Bold quedan activos; los demás del Excel, como históricos.
 */
import { createHash } from "node:crypto";
import { comisionPorPorcentaje } from "../../lib/dinero";
import { esCelularColombiano, normalizarTelefono } from "../../lib/telefono";
import { normalizarTexto } from "../../lib/texto";
import {
  metodoPagoCanonico,
  nombrePropio,
  OTRO_PRODUCTO,
  OTRO_SERVICIO,
  PAGO_MIXTO,
  productoCanonico,
  servicioCanonico,
  SIN_REGISTRAR,
  siNo,
  slugBarbero,
  VARIOS_PRODUCTOS,
} from "./catalogo";
import type { FilaVenta, LibroLeido } from "./excel";

export const HOJA_VENTAS = "Ventas";
export const COMISION_SERVICIOS_PCT = 60;

export type Gravedad = "info" | "advertencia" | "error";
export type Incidencia = { hoja: string; fila: number | null; codigo: string; gravedad: Gravedad; detalle?: string };

export type BarberoPlan = {
  clave: string;
  nombre: string;
  /** "Barbero A", "Barbero B"…: lo que se imprime en la consola en lugar del nombre. */
  etiqueta: string;
  activo: boolean;
  aceptaReservas: boolean;
  comisionPct: number;
  arriendo: number;
  /** Primer día que se liquida en el sistema; lo anterior ya se le pagó con el Excel. */
  liquidarDesde: string | null;
  orden: number;
};

export type ServicioPlan = {
  clave: string;
  nombre: string;
  duracionMin: number;
  precio: number;
  comisionPct: number | null;
  activo: boolean;
  visibleEnReservas: boolean;
  orden: number;
};

export type ProductoPlan = {
  clave: string;
  nombre: string;
  precio: number;
  comisionTipo: "ninguna" | "monto_fijo";
  comisionMonto: number | null;
  activo: boolean;
  controlaInventario: boolean;
  costo: number | null;
  orden: number;
};

export type MetodoPlan = { clave: string; nombre: string; esEfectivo: boolean; activo: boolean; orden: number };

export type ClientePlan = {
  clave: string;
  nombre: string;
  telefono: string | null;
  cumpleDia: number | null;
  cumpleMes: number | null;
};

export type SugerenciaFusion = { a: string; b: string; motivo: "mismo_telefono" | "nombre_parecido"; puntaje: number };

export type LineaPlan = {
  tipo: "servicio" | "producto";
  /** Clave del servicio o producto del catálogo. */
  item: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  comisionTipo: "ninguna" | "porcentaje" | "manual";
  comisionPct: number | null;
  comisionMonto: number;
  costoUnitario: number | null;
  descontarInventario: boolean;
};

export type VisitaPlan = {
  clave: string;
  fila: number;
  numero: number | null;
  fecha: string;
  barbero: string;
  cliente: string | null;
  metodo: string;
  observaciones: string | null;
  agrupacionPropuesta: boolean;
  liquidadoEnExcel: boolean;
  lineas: LineaPlan[];
};

/** Vale pendiente: es del día del corte de su barbero o posterior. Los anteriores ya se descontaron. */
export type CargoPlan = { clave: string; fila: number; barbero: string; fecha: string; monto: number };

export type AjusteInventarioPlan = { clave: string; producto: string; cantidad: number; fecha: string };

export type TotalesExcel = {
  filas: number;
  totalVenta: number;
  valorServicios: number;
  valorProducto: number;
  comisionBarbero: number;
  comisionProductos: number;
  utilidad: number;
  vales: number;
  filasConVale: number;
};

export type Plan = {
  negocio: { nombre: string };
  fechaConteo: string | null;
  barberos: BarberoPlan[];
  servicios: ServicioPlan[];
  productos: ProductoPlan[];
  metodos: MetodoPlan[];
  clientes: ClientePlan[];
  sugerencias: SugerenciaFusion[];
  visitas: VisitaPlan[];
  cargos: CargoPlan[];
  /** Vales anteriores al corte: ya se descontaron en el Excel y no se importan. */
  valesAnteriores: CargoPlan[];
  inventario: AjusteInventarioPlan[];
  incidencias: Incidencia[];
  totalesExcel: TotalesExcel;
};

// ---------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------

export function huella(...partes: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(partes)).digest("hex").slice(0, 32);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Valor más frecuente; en empate, el mayor. */
export function moda(valores: number[]): number | null {
  const conteo = new Map<number, number>();
  for (const v of valores) conteo.set(v, (conteo.get(v) ?? 0) + 1);
  let mejor: number | null = null;
  let veces = 0;
  for (const [v, n] of conteo) {
    if (n > veces || (n === veces && mejor !== null && v > mejor)) {
      mejor = v;
      veces = n;
    }
  }
  return mejor;
}

function masFrecuente<T>(valores: T[], clave: (v: T) => string = String): T | undefined {
  const conteo = new Map<string, { v: T; n: number }>();
  for (const v of valores) {
    const k = clave(v);
    const e = conteo.get(k);
    if (e) e.n++;
    else conteo.set(k, { v, n: 1 });
  }
  let mejor: { v: T; n: number } | undefined;
  for (const e of conteo.values()) if (!mejor || e.n > mejor.n) mejor = e;
  return mejor?.v;
}

const primerToken = (t: string) => normalizarTexto(t).split(" ")[0] ?? "";

const NOMBRES_GENERICOS = new Set([
  "", "cliente", "clientes", "na", "n a", "x", "xx", "xxx", "sin nombre", "no", "ninguno", "general",
  "particular", "anonimo", "nn", "consumidor final", "no aplica",
]);

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// ---------------------------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------------------------

type FilaValida = FilaVenta & { fecha: string; barberoClave: string };

export function construirPlan(libro: LibroLeido, opciones: { nombreNegocio: string }): Plan {
  const incidencias: Incidencia[] = [];
  const anotar = (hoja: string, fila: number | null, codigo: string, gravedad: Gravedad, detalle?: string) =>
    incidencias.push(detalle === undefined ? { hoja, fila, codigo, gravedad } : { hoja, fila, codigo, gravedad, detalle });

  /** Los importes son enteros de pesos: si el Excel trae decimales se redondea y se anota. */
  const entero = (valor: number | null, fila: number, campo: string): number => {
    if (valor === null) return 0;
    const r = Math.round(valor);
    if (r !== valor) anotar(HOJA_VENTAS, fila, "importe_con_decimales", "info", `${campo}: ${valor} → ${r}`);
    return r;
  };

  // ---- Totales tal como los suma el Excel ----
  const suma = (f: (v: FilaVenta) => number | null) => libro.ventas.reduce((s, v) => s + (f(v) ?? 0), 0);
  const totalesExcel: TotalesExcel = {
    filas: libro.ventas.length,
    totalVenta: suma((v) => v.totalVenta),
    valorServicios: suma((v) => v.valorServicios),
    valorProducto: suma((v) => v.valorProducto),
    comisionBarbero: suma((v) => v.comisionBarbero),
    comisionProductos: suma((v) => v.comisionProductos),
    utilidad: suma((v) => v.utilidad),
    vales: suma((v) => v.vales),
    filasConVale: libro.ventas.filter((v) => (v.vales ?? 0) !== 0).length,
  };

  // ---- Filas válidas ----
  const validas: FilaValida[] = [];
  for (const f of libro.ventas) {
    const tieneAlgo =
      f.cliente || f.servicio || f.productos || (f.totalVenta ?? 0) !== 0 || (f.vales ?? 0) !== 0;
    if (!f.fecha && !f.barbero && !tieneAlgo) {
      anotar(HOJA_VENTAS, f.fila, "fila_vacia", "info");
      continue;
    }
    if (!f.fecha) {
      anotar(HOJA_VENTAS, f.fila, "fila_sin_fecha", "error", "No se importa");
      continue;
    }
    if (!f.barbero || !primerToken(f.barbero)) {
      anotar(HOJA_VENTAS, f.fila, "fila_sin_barbero", "error", "No se importa");
      continue;
    }
    validas.push({ ...f, fecha: f.fecha, barberoClave: slugBarbero(primerToken(f.barbero)) });
  }
  if (libro.filasFueraDeTabla > 0) {
    anotar(HOJA_VENTAS, null, "filas_fuera_de_tabla", "info", `${libro.filasFueraDeTabla} filas debajo de la tabla no se importan`);
  }
  const fechaMax = validas.reduce((m, f) => (f.fecha > m ? f.fecha : m), "0000-00-00");
  const desde90 = sumarDias(fechaMax, -90);
  const desde60 = sumarDias(fechaMax, -60);

  // ---- Barberos ----
  const hojasPorBarbero = new Map(libro.liquidaciones.map((h) => [slugBarbero(primerToken(h.barbero)), h]));
  // Las liquidaciones pasadas no se importan: lo marcado como liquidado en Ventas ya se le pagó al
  // barbero, y el sistema liquida desde el día siguiente a la última venta marcada.
  const ultimaLiquidada = new Map<string, string>();
  for (const f of validas) {
    if (siNo(f.liquidado) === true && f.fecha > (ultimaLiquidada.get(f.barberoClave) ?? "")) {
      ultimaLiquidada.set(f.barberoClave, f.fecha);
    }
  }
  const filasPorBarbero = new Map<string, FilaValida[]>();
  for (const f of validas) {
    const lista = filasPorBarbero.get(f.barberoClave) ?? [];
    lista.push(f);
    filasPorBarbero.set(f.barberoClave, lista);
  }
  const barberos: BarberoPlan[] = [...filasPorBarbero.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([clave, filas], i) => {
      const ultima = filas.reduce((m, f) => (f.fecha > m ? f.fecha : m), "");
      const activo = ultima >= desde60;
      const etiqueta = `Barbero ${LETRAS[i] ?? i + 1}`;
      const hoja = hojasPorBarbero.get(clave);
      const filasHoja = (hoja?.filas ?? []).filter((l) => l.fecha);
      const arriendos = filasHoja.filter((l) => (l.arriendo ?? 0) > 0).map((l) => Math.round(l.arriendo!));
      // Última liquidación de la hoja: sirve para comprobar el corte.
      const ultimaHoja = filasHoja
        .filter((l) => (l.comisiones ?? 0) !== 0 || (l.pagado ?? 0) !== 0)
        .reduce((m, l) => (l.fecha! > m ? l.fecha! : m), "");
      const marcada = ultimaLiquidada.get(clave);
      let liquidarDesde: string | null = null;
      if (marcada) {
        liquidarDesde = sumarDias(marcada, 1);
        // La liquidación del día X cubre hasta X o hasta X - 1 (si se hizo antes de cerrar el día).
        if (hoja && ultimaHoja && ultimaHoja !== marcada && ultimaHoja !== liquidarDesde) {
          anotar(hoja.hoja, null, "corte_distinto_de_la_hoja", "advertencia", `${etiqueta}: la última venta marcada como liquidada es del ${marcada} y la última liquidación de la hoja es del ${ultimaHoja}. Se liquida desde el ${liquidarDesde}`);
        }
      } else if (ultimaHoja) {
        liquidarDesde = sumarDias(ultimaHoja, 1);
        anotar(hoja!.hoja, null, "corte_por_la_hoja", "advertencia", `${etiqueta}: ninguna venta está marcada como liquidada; se liquida desde el día siguiente a la última liquidación de la hoja (${liquidarDesde})`);
      } else {
        anotar(HOJA_VENTAS, null, "sin_corte", "advertencia", `${etiqueta}: ninguna venta está marcada como liquidada ni tiene hoja de liquidaciones; en el sistema todas sus ventas quedan pendientes de liquidar`);
      }
      return {
        clave,
        nombre: nombrePropio(masFrecuente(filas.map((f) => f.barbero!))!),
        etiqueta,
        activo,
        aceptaReservas: activo,
        comisionPct: COMISION_SERVICIOS_PCT,
        arriendo: arriendos.at(-1) ?? 0,
        liquidarDesde,
        orden: i,
      };
    });
  for (const h of libro.liquidaciones) {
    if (!filasPorBarbero.has(slugBarbero(primerToken(h.barbero)))) {
      anotar(h.hoja, null, "hoja_sin_barbero", "advertencia", "La hoja de liquidaciones no corresponde a ningún barbero de Ventas: no se usa");
    }
  }
  const corteDe = new Map(barberos.map((b) => [b.clave, b.liquidarDesde]));

  // ---- Métodos de pago ----
  const usoMetodos = new Map<string, { m: ReturnType<typeof metodoPagoCanonico>; n: number }>();
  const metodoDeFila = new Map<number, string>();
  for (const f of validas) {
    // Una fila que solo anota un vale no es una venta y no tiene método de pago.
    const esVenta = f.servicio || f.productos || (f.valorServicios ?? 0) !== 0 || (f.valorProducto ?? 0) !== 0;
    if (!esVenta) continue;
    const m = metodoPagoCanonico(f.metodoPago);
    if (!f.metodoPago) anotar(HOJA_VENTAS, f.fila, "metodo_vacio", "info", `Queda como "${m.nombre}"`);
    else if (!m.reconocido) anotar(HOJA_VENTAS, f.fila, "metodo_desconocido", "advertencia", `Queda como "${m.nombre}"`);
    else if (m.nombre === PAGO_MIXTO) anotar(HOJA_VENTAS, f.fila, "pago_mixto", "info", `Queda como "${m.nombre}"`);
    const clave = normalizarTexto(m.nombre);
    metodoDeFila.set(f.fila, clave);
    const e = usoMetodos.get(clave);
    if (e) e.n++;
    else usoMetodos.set(clave, { m, n: 1 });
  }
  // Los dos métodos con que cobra el negocio existen aunque el Excel no los use.
  for (const texto of ["efectivo", "qr bold"]) {
    const m = metodoPagoCanonico(texto);
    const clave = normalizarTexto(m.nombre);
    if (!usoMetodos.has(clave)) usoMetodos.set(clave, { m, n: 0 });
  }
  for (const { m, n } of usoMetodos.values()) {
    if (!m.activo && n > 0 && m.reconocido && m.nombre !== PAGO_MIXTO && m.nombre !== SIN_REGISTRAR) {
      anotar(HOJA_VENTAS, null, "metodo_historico", "info", `${n} ventas con ${m.nombre}: queda como método histórico, que ya no se ofrece al cobrar`);
    }
  }
  const metodos: MetodoPlan[] = [...usoMetodos.entries()]
    .sort((a, b) => Number(b[1].m.esEfectivo) - Number(a[1].m.esEfectivo) || b[1].n - a[1].n)
    .map(([clave, { m }], i) => ({ clave, nombre: m.nombre, esEfectivo: m.esEfectivo, activo: m.activo, orden: i }));

  // ---- Clientes ----
  type DatosCliente = { norm: string; tel: string; valido: boolean };
  const datosDeFila = new Map<number, DatosCliente>();
  const celularesPorNombre = new Map<string, Set<string>>();
  let filasSinCliente = 0;
  for (const f of validas) {
    const norm = normalizarTexto(f.cliente);
    if (NOMBRES_GENERICOS.has(norm)) {
      filasSinCliente++;
      continue;
    }
    const tel = normalizarTelefono(f.telefono);
    const valido = esCelularColombiano(tel);
    if (tel && !valido) anotar(HOJA_VENTAS, f.fila, "telefono_invalido", "info", "No es un celular colombiano de 10 dígitos");
    datosDeFila.set(f.fila, { norm, tel, valido });
    if (valido) {
      const s = celularesPorNombre.get(norm) ?? new Set<string>();
      s.add(tel);
      celularesPorNombre.set(norm, s);
    }
  }
  type Agrupado = { llave: string; nombres: string[]; tel: string | null; valido: boolean; cumples: { dia: number; mes: number }[]; filas: number[] };
  const agrupados = new Map<string, Agrupado>();
  const llaveDeFila = new Map<number, string>();
  for (const f of validas) {
    const d = datosDeFila.get(f.fila);
    if (!d) continue;
    let llave: string;
    let tel: string | null = null;
    let valido = false;
    if (d.valido) {
      llave = `${d.norm}|${d.tel}`;
      tel = d.tel;
      valido = true;
    } else {
      const celulares = celularesPorNombre.get(d.norm);
      if (celulares?.size === 1) {
        tel = [...celulares][0]!;
        llave = `${d.norm}|${tel}`;
        valido = true;
      } else {
        llave = `${d.norm}|`;
        tel = d.tel.length >= 7 && d.tel.length <= 15 ? d.tel : null;
      }
    }
    llaveDeFila.set(f.fila, llave);
    const g = agrupados.get(llave) ?? { llave, nombres: [], tel, valido, cumples: [], filas: [] };
    g.nombres.push(f.cliente!);
    if (!g.tel && tel) g.tel = tel;
    if (f.cumple) g.cumples.push(f.cumple);
    if (f.cumpleIlegible) anotar(HOJA_VENTAS, f.fila, "cumple_ilegible", "info", "No se pudo leer el cumpleaños");
    g.filas.push(f.fila);
    agrupados.set(llave, g);
  }
  const claveCliente = (llave: string) => `cli-${huella("cliente", llave)}`;
  const clientes: ClientePlan[] = [...agrupados.values()].map((g) => {
    const cumple = masFrecuente(g.cumples, (c) => `${c.dia}-${c.mes}`);
    if (new Set(g.cumples.map((c) => `${c.dia}-${c.mes}`)).size > 1) {
      anotar(HOJA_VENTAS, g.filas[0]!, "cumple_distinto", "info", "El mismo cliente tiene cumpleaños distintos: queda el más frecuente");
    }
    return {
      clave: claveCliente(g.llave),
      nombre: nombrePropio(masFrecuente(g.nombres)!).slice(0, 120),
      telefono: g.tel,
      cumpleDia: cumple?.dia ?? null,
      cumpleMes: cumple?.mes ?? null,
    };
  });

  // Posibles duplicados: mismo celular con nombres distintos (familias) o mismo nombre con celulares distintos.
  const sugerencias: SugerenciaFusion[] = [];
  const parejas = (claves: string[], motivo: SugerenciaFusion["motivo"], puntaje: number) => {
    if (claves.length > 6) return;
    for (let i = 0; i < claves.length; i++)
      for (let j = i + 1; j < claves.length; j++) {
        const [a, b] = [claves[i]!, claves[j]!].sort() as [string, string];
        sugerencias.push({ a, b, motivo, puntaje });
      }
  };
  const porCelular = new Map<string, string[]>();
  const porNombre = new Map<string, string[]>();
  for (const g of agrupados.values()) {
    const [norm] = g.llave.split("|") as [string];
    if (g.valido && g.tel) porCelular.set(g.tel, [...(porCelular.get(g.tel) ?? []), claveCliente(g.llave)]);
    if (g.valido) porNombre.set(norm, [...(porNombre.get(norm) ?? []), claveCliente(g.llave)]);
  }
  for (const claves of porCelular.values()) parejas(claves, "mismo_telefono", 50);
  for (const claves of porNombre.values()) parejas(claves, "nombre_parecido", 70);

  // ---- Inventario: fecha del conteo y productos contados ----
  const fechaConteo = libro.conteo?.fecha ?? null;
  type DatosProducto = {
    nombre: string;
    enConteo: boolean;
    precioConteo: number | null;
    cantidadConteo: number;
    otro: boolean;
    ventas: { fecha: string; precio: number; cantidad: number; comision: number }[];
  };
  const productosMapa = new Map<string, DatosProducto>();
  const datosProducto = (nombre: string, otro = false): DatosProducto => {
    const clave = normalizarTexto(nombre);
    let d = productosMapa.get(clave);
    if (!d) {
      d = { nombre, enConteo: false, precioConteo: null, cantidadConteo: 0, otro, ventas: [] };
      productosMapa.set(clave, d);
    }
    return d;
  };
  for (const item of libro.conteo?.items ?? []) {
    const pc = productoCanonico(item.producto);
    const nombre = pc && !pc.desconocido && !pc.varios ? pc.nombre : nombrePropio(item.producto);
    const d = datosProducto(nombre);
    if (d.enConteo) anotar(libro.conteo!.hoja, item.fila, "conteo_repetido", "advertencia", `${nombre}: se suman las cantidades`);
    d.enConteo = true;
    if (item.precio !== null && item.precio > 0) d.precioConteo = Math.round(item.precio);
    d.cantidadConteo += item.cantidad;
  }

  // ---- Servicios (se acumulan mientras se arman las ventas) ----
  type DatosServicio = { nombre: string; duracionMin: number; otro: boolean; usos: { fecha: string; precio: number; comision: number }[] };
  const serviciosMapa = new Map<string, DatosServicio>();

  // ---- Ventas ----
  const ocurrencias = new Map<string, number>();
  const items = new Map<number, number>();
  for (const f of validas) if (f.item !== null && Number.isInteger(f.item) && f.item > 0) items.set(f.item, (items.get(f.item) ?? 0) + 1);
  const grupos = new Map<string, number>();
  for (const f of validas) {
    const llave = llaveDeFila.get(f.fila);
    if (llave) grupos.set(`${f.fecha}|${f.barberoClave}|${llave}`, (grupos.get(`${f.fecha}|${f.barberoClave}|${llave}`) ?? 0) + 1);
  }

  const visitas: VisitaPlan[] = [];
  const cargos: CargoPlan[] = [];
  const valesAnteriores: CargoPlan[] = [];
  for (const f of validas) {
    const llave = llaveDeFila.get(f.fila) ?? null;
    const contenido = huella(
      f.fecha, f.barberoClave, llave ?? "", normalizarTexto(f.servicio), normalizarTexto(f.productos),
      f.totalVenta, f.valorServicios, f.valorProducto, normalizarTexto(f.metodoPago), f.vales,
    );
    const n = (ocurrencias.get(contenido) ?? 0) + 1;
    ocurrencias.set(contenido, n);
    const claveFila = huella(contenido, n);

    const lineas: LineaPlan[] = [];
    const vs = f.valorServicios ?? 0;
    const vp = f.valorProducto ?? 0;

    // Servicio
    const sc = servicioCanonico(f.servicio);
    if (sc || vs !== 0) {
      if (vs < 0) {
        anotar(HOJA_VENTAS, f.fila, "valor_servicios_negativo", "error", `Valor Servicios ${vs}: el servicio no se importa`);
      } else {
        const nombre = sc?.nombre ?? OTRO_SERVICIO;
        if (!sc) anotar(HOJA_VENTAS, f.fila, "servicio_vacio_con_valor", "advertencia", `Queda como "${OTRO_SERVICIO}"`);
        else if (sc.desconocido) anotar(HOJA_VENTAS, f.fila, "servicio_no_reconocido", "advertencia", `"${(f.servicio ?? "").slice(0, 60)}" queda como "${OTRO_SERVICIO}"`);
        const precio = entero(vs, f.fila, "Valor Servicios");
        const comision = entero(f.comisionBarbero, f.fila, "Comisión Barbero");
        let comisionTipo: LineaPlan["comisionTipo"] = "ninguna";
        let comisionPct: number | null = null;
        if (comision > 0) {
          if (comision === comisionPorPorcentaje(precio, COMISION_SERVICIOS_PCT)) {
            comisionTipo = "porcentaje";
            comisionPct = COMISION_SERVICIOS_PCT;
          } else {
            comisionTipo = "manual";
            anotar(HOJA_VENTAS, f.fila, "comision_manual", "info", `Comisión ${comision} sobre un servicio de ${precio}`);
          }
        }
        const clave = normalizarTexto(nombre);
        const ds = serviciosMapa.get(clave) ?? { nombre, duracionMin: sc?.duracionMin ?? 30, otro: !sc || sc.desconocido, usos: [] };
        ds.usos.push({ fecha: f.fecha, precio, comision });
        serviciosMapa.set(clave, ds);
        lineas.push({
          tipo: "servicio",
          item: clave,
          descripcion: (f.servicio ?? nombre).slice(0, 120),
          cantidad: 1,
          precioUnitario: precio,
          comisionTipo,
          comisionPct,
          comisionMonto: comision > 0 ? comision : 0,
          costoUnitario: null,
          descontarInventario: false,
        });
      }
    }

    // Producto
    const pc = productoCanonico(f.productos);
    if (pc || vp !== 0) {
      if (vp < 0) {
        anotar(HOJA_VENTAS, f.fila, "valor_producto_negativo", "error", `Valor Producto ${vp}: el producto no se importa`);
      } else {
        const nombre = pc?.nombre ?? OTRO_PRODUCTO;
        if (!pc) anotar(HOJA_VENTAS, f.fila, "producto_vacio_con_valor", "advertencia", `Queda como "${OTRO_PRODUCTO}"`);
        else if (pc.desconocido) anotar(HOJA_VENTAS, f.fila, "producto_no_reconocido", "advertencia", `"${(f.productos ?? "").slice(0, 60)}" queda como "${OTRO_PRODUCTO}"`);
        else if (pc.varios) anotar(HOJA_VENTAS, f.fila, "varios_productos", "info", `"${(f.productos ?? "").slice(0, 60)}" queda como "${VARIOS_PRODUCTOS}"`);
        const valor = entero(vp, f.fila, "Valor Producto");
        const g = f.cantidadProducto;
        const h = f.valorUnitario;
        let cantidad = g !== null && Number.isInteger(g) && g >= 1 && g <= 100 ? g : 1;
        let precio: number;
        if (g !== null && h !== null && g * h === valor && cantidad === g && Number.isInteger(h)) {
          precio = h;
        } else if (valor % cantidad === 0) {
          precio = valor / cantidad;
          anotar(HOJA_VENTAS, f.fila, "producto_valor_no_cuadra", "info", `Cantidad × valor unitario no da el Valor Producto (${valor}): se toma ${cantidad} × ${precio}`);
        } else {
          cantidad = 1;
          precio = valor;
          anotar(HOJA_VENTAS, f.fila, "producto_valor_no_cuadra", "info", `Cantidad × valor unitario no da el Valor Producto (${valor}): se toma 1 × ${valor}`);
        }
        const comision = entero(f.comisionProductos, f.fila, "Comisiones Productos Barbero");
        const otro = !pc || pc.desconocido || pc.varios;
        const dp = datosProducto(nombre, otro);
        dp.otro = dp.otro || otro;
        dp.ventas.push({ fecha: f.fecha, precio, cantidad, comision });
        lineas.push({
          tipo: "producto",
          item: normalizarTexto(nombre),
          descripcion: (f.productos ?? nombre).slice(0, 120),
          cantidad,
          precioUnitario: precio,
          comisionTipo: comision > 0 ? "manual" : "ninguna",
          comisionPct: null,
          comisionMonto: comision > 0 ? comision : 0,
          costoUnitario: f.costoIndividual !== null && f.costoIndividual > 0 ? Math.round(f.costoIndividual) : null,
          descontarInventario: false, // se decide al cerrar el catálogo
        });
      }
    } else if ((f.comisionProductos ?? 0) > 0) {
      anotar(HOJA_VENTAS, f.fila, "comision_producto_sin_producto", "advertencia", "Hay comisión de productos pero no producto: no se importa esa comisión");
    }

    // Vale del barbero
    if (f.valesComoTexto && f.vales === null) {
      anotar(HOJA_VENTAS, f.fila, "vale_ilegible", "info", "La celda de vales tiene texto que no es un número: no se importa");
    }
    if ((f.vales ?? 0) !== 0) {
      if (f.vales! < 0) anotar(HOJA_VENTAS, f.fila, "vale_negativo", "error", "No se importa el vale");
      else {
        const vale = { clave: `val-${claveFila}`, fila: f.fila, barbero: f.barberoClave, fecha: f.fecha, monto: entero(f.vales, f.fila, "Vales") };
        const corte = corteDe.get(f.barberoClave);
        if (corte && f.fecha < corte) valesAnteriores.push(vale);
        else {
          cargos.push(vale);
          if (f.valesComoTexto) anotar(HOJA_VENTAS, f.fila, "vale_como_texto", "info", "El vale estaba escrito como texto");
        }
      }
    }

    if (lineas.length === 0) {
      if ((f.vales ?? 0) > 0) anotar(HOJA_VENTAS, f.fila, "fila_solo_vale", "info", "Solo se importa el vale");
      else anotar(HOJA_VENTAS, f.fila, "fila_sin_venta", (f.totalVenta ?? 0) > 0 ? "error" : "info", "Sin servicio ni producto: no se importa");
      continue;
    }

    const total = lineas.reduce((s, l) => s + l.cantidad * l.precioUnitario, 0);
    if (f.totalVenta !== null && Math.round(f.totalVenta) !== total) {
      anotar(HOJA_VENTAS, f.fila, "total_no_cuadra", "advertencia", `Total Venta ${f.totalVenta}; servicios + productos ${total}. Se importa ${total}`);
    }
    let numero: number | null = null;
    if (f.item !== null && Number.isInteger(f.item) && f.item > 0) {
      if (items.get(f.item) === 1) numero = f.item;
      else anotar(HOJA_VENTAS, f.fila, "item_repetido", "info", `El número ${f.item} se repite: se asigna uno nuevo`);
    }
    visitas.push({
      clave: `vis-${claveFila}`,
      fila: f.fila,
      numero,
      fecha: f.fecha,
      barbero: f.barberoClave,
      cliente: llave ? claveCliente(llave) : null,
      metodo: metodoDeFila.get(f.fila)!,
      observaciones: f.observaciones ? f.observaciones.slice(0, 500) : null,
      agrupacionPropuesta: llave ? (grupos.get(`${f.fecha}|${f.barberoClave}|${llave}`) ?? 0) > 1 : false,
      liquidadoEnExcel: siNo(f.liquidado) === true,
      lineas,
    });
  }

  // ---- Catálogo de servicios ----
  const servicios: ServicioPlan[] = [...serviciosMapa.entries()]
    .sort((a, b) => b[1].usos.length - a[1].usos.length)
    .map(([clave, d], i) => {
      const recientes = d.usos.filter((u) => u.fecha >= desde90);
      const conPrecio = (lista: typeof d.usos) => lista.filter((u) => u.precio > 0).map((u) => u.precio);
      const precio = moda(conPrecio(recientes)) ?? moda(conPrecio(d.usos)) ?? 0;
      const cobrados = d.usos.filter((u) => u.precio > 0);
      const sinComision = cobrados.filter((u) => u.comision === 0).length;
      const activo = !d.otro && recientes.length > 0;
      return {
        clave,
        nombre: d.nombre,
        duracionMin: d.duracionMin,
        precio,
        comisionPct: cobrados.length > 0 && sinComision / cobrados.length >= 0.8 ? 0 : null,
        activo,
        visibleEnReservas: activo && recientes.length >= 5,
        orden: i,
      };
    });

  // ---- Catálogo de productos ----
  const costos = new Map<string, { fecha: string; costo: number }>();
  for (const c of libro.compras) {
    const pc = productoCanonico(c.descripcion);
    if (!pc || pc.desconocido || pc.varios || c.costoUnitario === null || c.costoUnitario <= 0) continue;
    const clave = normalizarTexto(pc.nombre);
    const previo = costos.get(clave);
    const fechaCompra = c.fecha ?? "";
    if (!previo || fechaCompra >= previo.fecha) costos.set(clave, { fecha: fechaCompra, costo: Math.round(c.costoUnitario) });
  }
  const productos: ProductoPlan[] = [...productosMapa.entries()]
    .sort((a, b) => Number(b[1].enConteo) - Number(a[1].enConteo) || b[1].ventas.length - a[1].ventas.length)
    .map(([clave, d], i) => {
      const recientes = d.ventas.filter((v) => v.fecha >= desde90);
      const precio = d.precioConteo ?? moda(recientes.map((v) => v.precio)) ?? moda(d.ventas.map((v) => v.precio)) ?? 0;
      const conComision = d.ventas.filter((v) => v.comision > 0);
      const porUnidad = moda(conComision.map((v) => Math.round(v.comision / v.cantidad)));
      const fijo = !d.otro && d.ventas.length > 0 && conComision.length / d.ventas.length >= 0.5 && porUnidad !== null && porUnidad > 0;
      return {
        clave,
        nombre: d.nombre,
        precio,
        comisionTipo: fijo ? "monto_fijo" : "ninguna",
        comisionMonto: fijo ? porUnidad : null,
        activo: d.enConteo && !d.otro,
        controlaInventario: !d.otro,
        costo: costos.get(clave)?.costo ?? null,
        orden: i,
      };
    });
  const productoPorClave = new Map(productos.map((p) => [p.clave, p]));

  // Ventas de productos desde el conteo: descuentan inventario.
  if (fechaConteo) {
    for (const v of visitas) {
      if (v.fecha < fechaConteo) continue;
      for (const l of v.lineas) if (l.tipo === "producto" && productoPorClave.get(l.item)?.controlaInventario) l.descontarInventario = true;
    }
  }
  const inventario: AjusteInventarioPlan[] = fechaConteo
    ? [...productosMapa.entries()]
        .filter(([, d]) => d.enConteo && d.cantidadConteo !== 0)
        .map(([clave, d]) => ({ clave: `inv-${huella("conteo", fechaConteo, clave)}`, producto: clave, cantidad: d.cantidadConteo, fecha: fechaConteo }))
    : [];
  if (fechaConteo) {
    const stock = new Map(inventario.map((a) => [a.producto, a.cantidad]));
    for (const v of visitas)
      for (const l of v.lineas) if (l.descontarInventario) stock.set(l.item, (stock.get(l.item) ?? 0) - l.cantidad);
    for (const [clave, s] of stock) {
      if (s < 0) anotar(HOJA_VENTAS, null, "stock_negativo", "advertencia", `${productoPorClave.get(clave)?.nombre ?? clave}: se vendió más de lo contado el ${fechaConteo} (queda en ${s})`);
    }
  }

  // ---- Ventas anteriores al corte que no están marcadas como liquidadas ----
  const porBarbero = new Map(barberos.map((b) => [b.clave, b]));
  const sinMarcar = new Map<string, number>();
  for (const v of visitas) {
    const corte = porBarbero.get(v.barbero)?.liquidarDesde;
    if (corte && v.fecha < corte && !v.liquidadoEnExcel) sinMarcar.set(v.barbero, (sinMarcar.get(v.barbero) ?? 0) + 1);
  }
  for (const [clave, n] of sinMarcar) {
    const b = porBarbero.get(clave)!;
    anotar(HOJA_VENTAS, null, "venta_sin_marcar_antes_del_corte", "info", `${b.etiqueta}: ${n} ventas anteriores al ${b.liquidarDesde} no están marcadas como liquidadas; se dan por pagadas`);
  }

  if (filasSinCliente > 0) {
    anotar(HOJA_VENTAS, null, "ventas_sin_cliente", "info", `${filasSinCliente} ventas sin nombre de cliente quedan sin cliente`);
  }

  return {
    negocio: { nombre: opciones.nombreNegocio },
    fechaConteo,
    barberos,
    servicios,
    productos,
    metodos,
    clientes,
    sugerencias,
    visitas,
    cargos,
    valesAnteriores,
    inventario,
    incidencias,
    totalesExcel,
  };
}
