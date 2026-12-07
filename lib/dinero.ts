/**
 * Dinero en pesos colombianos (COP). Regla del proyecto: los importes SIEMPRE son enteros en pesos,
 * nunca flotantes ni centavos. Todas las funciones validan y rechazan valores no enteros.
 */

export type Pesos = number;

export function esPesos(valor: unknown): valor is Pesos {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor >= 0;
}

function exigirPesos(valor: number, nombre: string): void {
  if (!Number.isSafeInteger(valor) || valor < 0) {
    throw new RangeError(`${nombre} debe ser un entero de pesos mayor o igual a 0 (recibido: ${valor})`);
  }
}

/**
 * Convierte lo que escribe una persona en pesos enteros.
 * Acepta "35000", "35.000", "$ 35.000" y "35 000". Rechaza decimales ("35.000,50", "35,5")
 * y separadores mal puestos ("3.50"). Devuelve null si el texto no es un monto válido.
 */
export function aPesos(texto: string): Pesos | null {
  const limpio = texto.replace(/[$\s ]/g, "");
  if (limpio === "" || limpio.includes(",")) return null;
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(limpio)) return null;
  const valor = Number(limpio.replace(/\./g, ""));
  return Number.isSafeInteger(valor) ? valor : null;
}

const formato = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** "$ 35.000" (con espacio no separable entre el signo y la cifra). */
export function formatearPesos(valor: Pesos): string {
  exigirPesos(Math.abs(valor), "El valor");
  return formato.format(valor);
}

/** Igual que formatearPesos pero admite negativos (diferencias de caja, conceptos de liquidación). */
export function formatearPesosConSigno(valor: number): string {
  if (!Number.isSafeInteger(valor)) throw new RangeError(`El valor debe ser entero (recibido: ${valor})`);
  const base = formato.format(Math.abs(valor));
  return valor < 0 ? `−${base}` : base;
}

/**
 * Comisión por porcentaje, redondeada al peso más cercano (las mitades hacia arriba).
 * El porcentaje admite hasta dos decimales (60, 62,5). Se calcula en enteros (puntos básicos)
 * para que el resultado sea idéntico al de Postgres: round(precio * pct / 100).
 */
export function comisionPorPorcentaje(precio: Pesos, porcentaje: number): Pesos {
  exigirPesos(precio, "El precio");
  if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) {
    throw new RangeError(`El porcentaje debe estar entre 0 y 100 (recibido: ${porcentaje})`);
  }
  const puntosBasicos = Math.round(porcentaje * 100);
  if (Math.abs(puntosBasicos - porcentaje * 100) > 1e-6) {
    throw new RangeError(`El porcentaje admite máximo dos decimales (recibido: ${porcentaje})`);
  }
  return Math.floor((precio * puntosBasicos + 5000) / 10000);
}

/** Comisión de monto fijo por unidad (por ejemplo, 5.000 por cada cera vendida). */
export function comisionMontoFijo(montoPorUnidad: Pesos, cantidad: number): Pesos {
  exigirPesos(montoPorUnidad, "El monto por unidad");
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
    throw new RangeError(`La cantidad debe ser un entero positivo (recibido: ${cantidad})`);
  }
  return montoPorUnidad * cantidad;
}

export function sumarPesos(valores: readonly Pesos[]): Pesos {
  return valores.reduce((total, v) => {
    exigirPesos(v, "Cada valor");
    return total + v;
  }, 0);
}
