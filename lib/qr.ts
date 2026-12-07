/**
 * Códigos QR de la reserva, para imprimir. Llevan la dirección pública del sitio (marca.sitio):
 * si cambia, los QR ya impresos dejan de funcionar.
 */
import { encode } from "uqr";
import { marca } from "@/config/brand";

/** Margen blanco alrededor del código, en módulos. El estándar pide 4 para que los celulares lo lean. */
export const MARGEN_QR = 4;

/** Enlace de la reserva general o de un barbero. */
export function enlaceReserva(slugBarbero?: string | null): string {
  const ruta = slugBarbero ? `/reservar/${encodeURIComponent(slugBarbero)}` : "/reservar";
  return new URL(ruta, marca.sitio).toString();
}

/**
 * Filas del código, de arriba abajo, como texto: "1" es un módulo oscuro y "0" uno claro. Sin
 * margen. Corrección de errores Q (25 %): un afiche impreso se raya o se mancha.
 */
export function filasQr(texto: string): string[] {
  const { data } = encode(texto, { ecc: "Q", border: 0 });
  return data.map((fila) => fila.map((oscuro) => (oscuro ? "1" : "0")).join(""));
}

/** Trazo SVG de los módulos oscuros (cada uno mide 1), uniendo los seguidos de cada fila. */
export function trazoQr(filas: readonly string[], margen = MARGEN_QR): string {
  let d = "";
  filas.forEach((fila, y) => {
    for (const tramo of fila.matchAll(/1+/g)) {
      const largo = tramo[0].length;
      d += `M${tramo.index + margen} ${y + margen}h${largo}v1h-${largo}z`;
    }
  });
  return d;
}
