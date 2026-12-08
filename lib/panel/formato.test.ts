import { describe, expect, it } from "vitest";
import { compacto, diasEntre, fechaConAnio, fechaCorta, finDeMes, haceDias, mesCorto, sumarDias, topeLimpio, variacion } from "./formato";

describe("formato del panel", () => {
  it("fechas", () => {
    expect(fechaCorta("2026-12-06")).toBe("dom 6 dic");
    expect(fechaConAnio("2026-01-09")).toBe("9 ene 2026");
    expect(mesCorto("2026-02")).toBe("feb 2026");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(diasEntre("2026-12-01", "2026-12-07")).toBe(6);
    expect(finDeMes("2028-02-10")).toBe("2028-02-29");
  });

  it("textos relativos y variaciones", () => {
    expect(haceDias(0)).toBe("hoy");
    expect(haceDias(1)).toBe("ayer");
    expect(haceDias(20)).toBe("hace 20 días");
    expect(haceDias(90)).toBe("hace 3 meses");
    expect(haceDias(400)).toBe("hace 1 año");
    expect(variacion(120, 100)).toBe(20);
    expect(variacion(80, 100)).toBe(-20);
    expect(variacion(50, 0)).toBeNull();
  });

  it("ejes de los gráficos", () => {
    expect(topeLimpio(0)).toBe(1);
    expect(topeLimpio(830_000)).toBe(1_000_000);
    expect(topeLimpio(1_200_000)).toBe(2_000_000);
    expect(topeLimpio(2_100_000)).toBe(2_500_000);
    expect(topeLimpio(37)).toBe(50);
    expect(compacto(1_250_000)).toBe("$ 1,3 M");
    expect(compacto(12_000_000)).toBe("$ 12 M");
    expect(compacto(350_000)).toBe("$ 350 mil");
    expect(compacto(42, "numero")).toBe("42");
  });
});
