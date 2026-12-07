import { describe, expect, it } from "vitest";
import { normalizarTexto } from "./texto";

describe("normalizarTexto", () => {
  it.each([
    ["Corte + Barba", "corte barba"],
    ["corte+barba ", "corte barba"],
    ["  CORTE   VIP ", "corte vip"],
    ["Diseño", "diseno"],
    ["José Ñúñez", "jose nunez"],
    ["", ""],
  ])("%s → %s", (entrada, salida) => {
    expect(normalizarTexto(entrada)).toBe(salida);
  });
});
