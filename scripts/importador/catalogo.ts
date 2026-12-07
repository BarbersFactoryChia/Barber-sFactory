/**
 * Reglas para convertir los textos escritos a mano en el Excel ("corte+barba", "Corte + Barba VIP",
 * "coca cola ", "Bold Bre-b") en un catálogo único. Son funciones puras: no leen archivos ni la base.
 */
import { normalizarTexto } from "../../lib/texto";

// ---------------------------------------------------------------------------------------------
// Servicios: el negocio cobra combos ("Corte + barba" a un precio). Cada combo es un servicio.
// ---------------------------------------------------------------------------------------------

type Componente = "corte" | "barba" | "cejas" | "linea" | "diseno" | "lavado" | "cepillado" | "manicure" | "pedicure";

const ORDEN: Componente[] = ["corte", "barba", "cejas", "linea", "diseno", "lavado", "cepillado", "manicure", "pedicure"];

const NOMBRES: Record<Componente, string> = {
  corte: "Corte",
  barba: "barba",
  cejas: "cejas",
  linea: "línea",
  diseno: "diseño",
  lavado: "lavado",
  cepillado: "cepillado",
  manicure: "manicure",
  pedicure: "pedicure",
};

/** Minutos estimados de cada componente (el dueño los ajusta después en el panel). */
const MINUTOS: Record<Componente, number> = {
  corte: 40,
  barba: 20,
  cejas: 10,
  linea: 5,
  diseno: 10,
  lavado: 10,
  cepillado: 30,
  manicure: 40,
  pedicure: 50,
};

const SINONIMOS: Record<string, Componente> = {
  corte: "corte",
  cortevip: "corte",
  barba: "barba",
  cejas: "cejas",
  ceja: "cejas",
  cejes: "cejas",
  cejaas: "cejas",
  linea: "linea",
  diseno: "diseno",
  freestyle: "diseno",
  freetyle: "diseno",
  lavado: "lavado",
  shampoo: "lavado",
  cepillado: "cepillado",
  manicure: "manicure",
  pedicure: "pedicure",
};

export type ServicioCanonico = {
  /** Nombre con que queda en el catálogo, por ejemplo "Corte + barba VIP". */
  nombre: string;
  duracionMin: number;
  /** Partes del texto que no son un servicio del catálogo ("chivera", "perfilada"): se ignoran. */
  extras: string[];
  /** true si el texto no se pudo reconocer y quedó como "Otro servicio". */
  desconocido: boolean;
};

export const OTRO_SERVICIO = "Otro servicio";

/** Separa "corte+barba VIP", "Corte y Barba", "corte +cejas" en partes. */
function partes(texto: string): string[] {
  const t = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  return t
    .split(/\+|\by\b|,|\//)
    .map((p) => p.replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function servicioCanonico(texto: string | null | undefined): ServicioCanonico | null {
  if (!texto || !texto.trim()) return null;
  const componentes = new Set<Componente>();
  const extras: string[] = [];
  let vip = false;
  for (const parte of partes(texto)) {
    const palabras = parte.split(" ");
    if (palabras.includes("vip") || palabras.includes("cortevip")) vip = true;
    const resto = palabras.filter((p) => p !== "vip");
    const clave = resto.join("");
    const comp = SINONIMOS[clave] ?? (resto.length === 1 ? SINONIMOS[resto[0] ?? ""] : undefined);
    if (comp) componentes.add(comp);
    else if (resto.length) extras.push(resto.join(" "));
  }
  if (componentes.size === 0) {
    return { nombre: OTRO_SERVICIO, duracionMin: 30, extras, desconocido: true };
  }
  const lista = ORDEN.filter((c) => componentes.has(c));
  const nombre = lista
    .map((c, i) => (i === 0 ? NOMBRES[c].charAt(0).toUpperCase() + NOMBRES[c].slice(1) : NOMBRES[c]))
    .join(" + ");
  const minutos = lista.reduce((s, c) => s + MINUTOS[c], 0) + (vip ? 20 : 0);
  return {
    nombre: vip ? `${nombre} VIP` : nombre,
    duracionMin: Math.min(480, Math.ceil(minutos / 5) * 5),
    extras,
    desconocido: false,
  };
}

// ---------------------------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------------------------

export type ProductoCanonico = {
  nombre: string;
  /** Las ceras, polvos, aceites y similares pagan comisión al barbero; las bebidas no. */
  categoria: "bebida" | "cuidado" | "accesorio" | "otro";
  desconocido: boolean;
  varios: boolean;
};

export const OTRO_PRODUCTO = "Otro producto";
export const VARIOS_PRODUCTOS = "Varios productos";

type Regla = { si: (t: string) => boolean; nombre: string; categoria: ProductoCanonico["categoria"] };

const tiene = (...palabras: string[]) => (t: string) => palabras.every((p) => t.includes(p));
const algun = (...palabras: string[]) => (t: string) => palabras.some((p) => t.includes(p));

// El orden importa: la primera regla que coincide gana.
const REGLAS_PRODUCTO: Regla[] = [
  { si: (t) => t.includes("coca") && t.includes("zero"), nombre: "Coca-Cola Zero", categoria: "bebida" },
  { si: algun("coca"), nombre: "Coca-Cola original", categoria: "bebida" },
  { si: algun("coron"), nombre: "Cerveza Coronita", categoria: "bebida" },
  { si: algun("club"), nombre: "Cerveza Club Colombia", categoria: "bebida" },
  { si: algun("heineken"), nombre: "Cerveza Heineken", categoria: "bebida" },
  { si: algun("stella", "estella"), nombre: "Cerveza Stella Artois", categoria: "bebida" },
  { si: (t) => t.includes("agua") && t.includes("gas"), nombre: "Agua con gas", categoria: "bebida" },
  { si: algun("agua"), nombre: "Agua", categoria: "bebida" },
  { si: algun("serum"), nombre: "Sérum minoxidil", categoria: "cuidado" },
  { si: algun("minox", "monox"), nombre: "Cera minoxidil", categoria: "cuidado" },
  { si: tiene("cera", "barba"), nombre: "Cera para barba", categoria: "cuidado" },
  { si: tiene("cera", "verde"), nombre: "Cera verde", categoria: "cuidado" },
  { si: (t) => t.includes("cera") && (t.includes("roja") || t.includes("rojo")), nombre: "Cera roja", categoria: "cuidado" },
  { si: (t) => t.includes("cera") && t.includes("ros"), nombre: "Cera rosada", categoria: "cuidado" },
  { si: tiene("cera", "dorad"), nombre: "Cera dorada", categoria: "cuidado" },
  { si: tiene("cera", "azul"), nombre: "Cera azul", categoria: "cuidado" },
  { si: tiene("cera", "terracota"), nombre: "Cera terracota", categoria: "cuidado" },
  { si: (t) => /\bcera\b/.test(t), nombre: "Cera", categoria: "cuidado" },
  { si: (t) => t.includes("polvo") && t.includes("blanc"), nombre: "Polvos texturizantes blancos", categoria: "cuidado" },
  { si: algun("polvo"), nombre: "Polvos texturizantes negros", categoria: "cuidado" },
  { si: algun("aceite"), nombre: "Aceite para barba", categoria: "cuidado" },
  { si: algun("lapiz"), nombre: "Lápiz para barba", categoria: "cuidado" },
  { si: (t) => t.includes("peinilla") && (t.includes("metal") || t.includes("delgada")), nombre: "Peinilla metálica", categoria: "accesorio" },
  { si: tiene("peinilla", "recta"), nombre: "Peinilla recta", categoria: "accesorio" },
  { si: tiene("peinilla", "mango"), nombre: "Peinilla de mango", categoria: "accesorio" },
  { si: tiene("peinilla", "trinche"), nombre: "Peinilla trinche", categoria: "accesorio" },
  { si: algun("peinilla"), nombre: "Peinilla grande", categoria: "accesorio" },
  { si: algun("cepillo"), nombre: "Cepillo", categoria: "accesorio" },
  { si: algun("cooler"), nombre: "Cooler", categoria: "accesorio" },
  { si: algun("pala", "mascarilla"), nombre: "Pala para mascarilla", categoria: "accesorio" },
  { si: algun("velcro"), nombre: "Velcros", categoria: "accesorio" },
  { si: algun("fosforo", "cerillo"), nombre: "Fósforos", categoria: "accesorio" },
  { si: algun("cuchilla"), nombre: "Cuchillas", categoria: "accesorio" },
];

function normalizarProducto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function reglaPara(t: string): Regla | undefined {
  return REGLAS_PRODUCTO.find((r) => r.si(t));
}

export function productoCanonico(texto: string | null | undefined): ProductoCanonico | null {
  if (!texto || !texto.trim()) return null;
  const t = normalizarProducto(texto);
  // "Cera verde + coronita": dos productos en una sola fila.
  const piezas = t.split("+").map((p) => p.trim()).filter(Boolean);
  if (piezas.length > 1) {
    const distintas = new Set(piezas.map((p) => reglaPara(p)?.nombre ?? p));
    if (distintas.size > 1) return { nombre: VARIOS_PRODUCTOS, categoria: "otro", desconocido: false, varios: true };
  }
  const regla = reglaPara(t);
  if (!regla) return { nombre: OTRO_PRODUCTO, categoria: "otro", desconocido: true, varios: false };
  return { nombre: regla.nombre, categoria: regla.categoria, desconocido: false, varios: false };
}

// ---------------------------------------------------------------------------------------------
// Métodos de pago
// ---------------------------------------------------------------------------------------------

export type MetodoCanonico = { nombre: string; esEfectivo: boolean; activo: boolean; reconocido: boolean };

export const SIN_REGISTRAR = "Sin registrar";
export const PAGO_MIXTO = "Pago mixto (histórico)";
export const QR_BOLD = "QR Bold";

/**
 * El negocio cobra solo en efectivo o con el QR de Bold (que también recibe Bre-B). Los demás
 * medios del Excel quedan como métodos históricos inactivos: conservan los reportes del pasado
 * pero no se ofrecen al cobrar.
 */
export function metodoPagoCanonico(texto: string | null | undefined): MetodoCanonico {
  const t = normalizarTexto(texto);
  const historico = (nombre: string): MetodoCanonico => ({ nombre, esEfectivo: false, activo: false, reconocido: true });
  if (!t) return historico(SIN_REGISTRAR);
  const bold = t.includes("bold") || /\bqr\b/.test(t) || /\bbre\b/.test(t);
  const efectivo = /\befec/.test(t);
  if (bold && efectivo) return historico(PAGO_MIXTO);
  if (efectivo) return { nombre: "Efectivo", esEfectivo: true, activo: true, reconocido: true };
  if (bold) return { nombre: QR_BOLD, esEfectivo: false, activo: true, reconocido: true };
  if (t.includes("nequi") && t.includes("saq")) return historico("Nequi SAQ");
  if (t.includes("nequi")) return historico("Nequi");
  if (t.includes("daviplata")) return historico("Daviplata");
  if (t.includes("transfer")) return historico("Transferencia");
  return { nombre: SIN_REGISTRAR, esEfectivo: false, activo: false, reconocido: false };
}

// ---------------------------------------------------------------------------------------------
// Otros
// ---------------------------------------------------------------------------------------------

/** "SI", "Si", "si" → true; "NO", "No" → false; vacío → null. */
export function siNo(texto: string | null | undefined): boolean | null {
  const t = normalizarTexto(texto);
  if (t === "si" || t === "s") return true;
  if (t === "no" || t === "n") return false;
  return null;
}

/** Dirección corta para un barbero: "Moisés" → "moises". */
export function slugBarbero(nombre: string): string {
  return normalizarTexto(nombre).replace(/ /g, "-").slice(0, 40) || "barbero";
}

const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/** Pone mayúscula inicial a nombres escritos todo en minúsculas o todo en mayúsculas. */
export function nombrePropio(texto: string): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio !== limpio.toLowerCase() && limpio !== limpio.toUpperCase()) return limpio;
  return limpio
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
