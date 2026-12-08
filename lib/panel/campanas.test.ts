import { describe, expect, it } from "vitest";
import { mensajeCumpleanos, mensajeNoVuelve, primerNombre } from "./campanas";

describe("mensajes de campañas", () => {
  it("usa solo el primer nombre, bien escrito", () => {
    expect(primerNombre("  PRUEBA DOS  ")).toBe("Prueba");
    expect(primerNombre("ñandú ficticio")).toBe("Ñandú");
  });

  it("arma los mensajes con el enlace de reserva", () => {
    expect(mensajeCumpleanos("prueba uno", 0)).toMatch(/^¡Feliz cumpleaños, Prueba!.*\/reservar$/);
    expect(mensajeCumpleanos("prueba uno", 3)).toMatch(/^¡Hola, Prueba! Se acerca tu cumpleaños\./);
    expect(mensajeNoVuelve("prueba uno")).toMatch(/Hace rato no te vemos.*\/reservar$/);
  });
});
