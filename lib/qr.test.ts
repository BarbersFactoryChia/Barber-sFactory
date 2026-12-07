import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { MARGEN_QR, enlaceReserva, filasQr, trazoQr } from "./qr";

/** Pinta las filas como imagen RGBA (con margen) y la lee con un lector de QR. */
function leer(filas: string[], escala = 4): string | undefined {
  const lado = (filas.length + 2 * MARGEN_QR) * escala;
  const pixeles = new Uint8ClampedArray(lado * lado * 4).fill(255);
  filas.forEach((fila, y) => {
    [...fila].forEach((m, x) => {
      if (m !== "1") return;
      for (let dy = 0; dy < escala; dy++) {
        for (let dx = 0; dx < escala; dx++) {
          const i = (((y + MARGEN_QR) * escala + dy) * lado + (x + MARGEN_QR) * escala + dx) * 4;
          pixeles[i] = pixeles[i + 1] = pixeles[i + 2] = 0;
        }
      }
    });
  });
  return jsQR(pixeles, lado, lado)?.data;
}

describe("códigos QR de la reserva", () => {
  it("arma los enlaces con la dirección pública", () => {
    expect(enlaceReserva()).toBe("https://barbers-factory.barbersfactorychia.workers.dev/reservar");
    expect(enlaceReserva("barbero-a")).toBe("https://barbers-factory.barbersfactorychia.workers.dev/reservar/barbero-a");
  });

  it("un lector de QR lee el enlace exacto", () => {
    for (const enlace of [enlaceReserva(), enlaceReserva("barbero-a")]) {
      const filas = filasQr(enlace);
      expect(filas.every((f) => f.length === filas.length && /^[01]+$/.test(f))).toBe(true);
      expect(leer(filas)).toBe(enlace);
    }
  });

  it("une los módulos oscuros seguidos de cada fila", () => {
    expect(trazoQr(["0110", "1001"], 0)).toBe("M1 0h2v1h-2zM0 1h1v1h-1zM3 1h1v1h-1z");
    expect(trazoQr(["1"], 4)).toBe("M4 4h1v1h-1z");
  });
});
