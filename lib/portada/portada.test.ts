import { describe, expect, it } from "vitest";
import { apodoConForma, apodoPermitido, limpiarApodo } from "./apodo";
import { codigoReclamo, hashPartida, nuevaPartida, PARTIDA_MAX_MS, PARTIDA_MIN_MS, revisarPartida } from "./partida";

const CLAVE = "clave-de-prueba-de-partidas-no-secreta";

describe("apodo", () => {
  it("acepta apodos comunes y limpia los espacios", () => {
    expect(limpiarApodo("  El   Tigre ")).toBe("El Tigre");
    for (const a of ["Tigre", "La Navaja", "juan_10", "Ñato.23", "Chía-FC", "Bo"]) expect(apodoConForma(a), a).toBe(true);
  });

  it("rechaza lo que no es un apodo", () => {
    for (const a of ["X", "", "<script>", "un apodo demasiado largo", " Tigre", "@tigre", "tigre😀"]) {
      expect(apodoConForma(a), a).toBe(false);
    }
  });

  it("rechaza groserías aunque vengan disfrazadas", () => {
    for (const a of ["Gonorrea", "G0n0rr3a", "hp", "HIJUEPUTA10", "malparido_x"]) expect(apodoPermitido(a), a).toBe(false);
    for (const a of ["Tigre", "La Navaja", "Pelusa", "Kevin10"]) expect(apodoPermitido(a), a).toBe(true);
  });
});

describe("ficha de partida", () => {
  it("solo vale firmada con la clave y en el tiempo de una partida", () => {
    const inicio = Date.UTC(2026, 11, 8, 15);
    const ficha = nuevaPartida(CLAVE, "mes-12", inicio);
    expect(revisarPartida(CLAVE, ficha, inicio + 91_000)).toEqual({ estado: "valida", pedido: "mes-12", transcurrido: 91_000 });
    expect(revisarPartida(CLAVE, ficha, inicio + PARTIDA_MIN_MS - 1).estado).toBe("invalida");
    expect(revisarPartida(CLAVE, ficha, inicio + PARTIDA_MAX_MS + 1).estado).toBe("vencida");
    expect(revisarPartida("otra-clave-distinta-para-la-prueba", ficha, inicio + 61_000).estado).toBe("invalida");
    expect(revisarPartida(CLAVE, ficha.slice(0, -1) + (ficha.endsWith("A") ? "B" : "A"), inicio + 61_000).estado).toBe("invalida");
    expect(revisarPartida(CLAVE, "cualquier-cosa", inicio).estado).toBe("invalida");
  });

  it("el corte del mes va firmado: cambiarlo invalida la ficha", () => {
    const inicio = Date.UTC(2026, 11, 8, 15);
    const ficha = nuevaPartida(CLAVE, "mes-12", inicio);
    expect(revisarPartida(CLAVE, ficha.replace(".mes-12.", ".mes-1."), inicio + 61_000).estado).toBe("invalida");
    expect(() => nuevaPartida(CLAVE, "Mes 12")).toThrow();
  });

  it("cada ficha es distinta y su hash es sha256 en hexadecimal", () => {
    const a = nuevaPartida(CLAVE, "mes-12");
    expect(a).not.toBe(nuevaPartida(CLAVE, "mes-12"));
    expect(hashPartida(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("código de reclamo", () => {
  it("tiene seis letras o cifras que no se confunden y cambia cada vez", () => {
    const codigos = new Set(Array.from({ length: 200 }, () => codigoReclamo()));
    for (const c of codigos) expect(c).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(codigos.size).toBeGreaterThan(195);
  });
});
