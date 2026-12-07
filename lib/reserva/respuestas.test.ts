import { describe, expect, it } from "vitest";
import { normalizarFallo } from "./respuestas";

describe("errores de la base", () => {
  it("agrupa las horas libres de hora_no_disponible", () => {
    const f = normalizarFallo({
      ok: false,
      error: "hora_no_disponible",
      fecha: "2026-12-08",
      dias: [{ fecha: "2026-12-08", libre: true }],
      horas: [{ inicio: "2026-12-08T15:00:00+00:00", hora: "10:00", precio: 35000, duracionMin: 40 }],
    });
    expect(f).toEqual({
      ok: false,
      error: "hora_no_disponible",
      disponibilidad: {
        fecha: "2026-12-08",
        dias: [{ fecha: "2026-12-08", libre: true }],
        horas: [{ inicio: "2026-12-08T15:00:00+00:00", hora: "10:00", precio: 35000, duracionMin: 40 }],
      },
    });
  });

  it("deja igual los demás errores", () => {
    expect(normalizarFallo({ ok: false, error: "limite_citas", maximo: 2 })).toEqual({ ok: false, error: "limite_citas", maximo: 2 });
    expect(normalizarFallo({ ok: false, error: "datos_invalidos", campo: "telefono" })).toEqual({
      ok: false,
      error: "datos_invalidos",
      campo: "telefono",
    });
  });
});
