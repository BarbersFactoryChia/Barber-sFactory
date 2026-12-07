import { describe, expect, it } from "vitest";
import { POLITICA_ES_BORRADOR, SECCIONES_POLITICA, textoPolitica, VERSION_POLITICA } from "./politica";

describe("política de datos", () => {
  it("la versión cabe en la base (máximo 20 caracteres) y el texto la menciona", () => {
    expect(VERSION_POLITICA.length).toBeLessThanOrEqual(20);
    expect(textoPolitica()).toContain(`Versión ${VERSION_POLITICA}`);
  });

  it("el texto es siempre el mismo para una versión", () => {
    expect(textoPolitica()).toBe(textoPolitica());
    for (const s of SECCIONES_POLITICA) expect(textoPolitica()).toContain(s.titulo);
  });

  it("mientras sea borrador, la versión lo dice", () => {
    if (POLITICA_ES_BORRADOR) expect(VERSION_POLITICA).toContain("borrador");
  });
});
