import { describe, expect, it } from "vitest";
import { diaSemanaDeFecha, fechaNegocio, formatearFechaCorta, formatearFechaLarga, formatearHora, instanteBogota, partesEnBogota } from "./tiempo";

describe("hora del negocio (America/Bogota)", () => {
  it("Colombia es UTC−5 todo el año", () => {
    for (const iso of ["2026-01-15T12:00:00Z", "2026-07-15T12:00:00Z", "2026-12-06T12:00:00Z"]) {
      expect(partesEnBogota(new Date(iso)).hora).toBe(7);
    }
  });

  it("una venta a las 11:30 p. m. pertenece a ese día, aunque en UTC ya sea el siguiente", () => {
    const instante = instanteBogota("2026-12-06", "23:30");
    expect(instante.toISOString()).toBe("2026-12-07T04:30:00.000Z");
    expect(fechaNegocio(instante)).toBe("2026-12-06");
  });

  it("formatea horas en 12 horas como en Colombia", () => {
    expect(formatearHora(instanteBogota("2026-12-06", "15:30"))).toBe("3:30 p. m.");
    expect(formatearHora(instanteBogota("2026-12-06", "09:05"))).toBe("9:05 a. m.");
    expect(formatearHora(instanteBogota("2026-12-06", "12:00"))).toBe("12:00 p. m.");
    expect(formatearHora(instanteBogota("2026-12-06", "00:15"))).toBe("12:15 a. m.");
  });

  it("formatea fechas en español", () => {
    expect(formatearFechaCorta(instanteBogota("2026-12-06", "10:00"))).toBe("dom 6 dic");
    expect(formatearFechaLarga(instanteBogota("2026-12-12", "10:00"))).toBe("sábado 12 dic");
    expect(diaSemanaDeFecha("2026-12-12")).toBe(6);
  });

  it("rechaza formatos inválidos", () => {
    expect(() => instanteBogota("6/12/2026", "15:30")).toThrow(RangeError);
    expect(() => instanteBogota("2026-12-06", "3:30")).toThrow(RangeError);
  });
});
