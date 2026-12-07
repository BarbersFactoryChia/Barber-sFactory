import { describe, expect, it } from "vitest";
import {
  contrasenaTemporal,
  correoDeUsuario,
  esUsuarioValido,
  problemaContrasena,
  slugDesdeNombre,
  usuarioDesdeNombre,
} from "./usuario";

describe("cuentas del panel", () => {
  it("arma el correo interno del usuario en un dominio que no existe", () => {
    expect(correoDeUsuario("  Barbero.A ")).toBe("barbero.a@panel.barbers-factory.invalid");
  });

  it("valida el usuario como la base de datos", () => {
    expect(esUsuarioValido("barbero.a")).toBe(true);
    expect(esUsuarioValido("ab")).toBe(false);
    expect(esUsuarioValido(".punto")).toBe(false);
    expect(esUsuarioValido("con espacio")).toBe(false);
    expect(esUsuarioValido("tildé")).toBe(false);
  });

  it("sugiere usuario y dirección de reservas desde el nombre", () => {
    expect(usuarioDesdeNombre("  Barbero Ñandú Pérez ")).toBe("barbero.nandu.perez");
    expect(slugDesdeNombre("Barbero Ñandú")).toBe("barbero-nandu");
  });

  it("pide contraseñas de al menos 8 caracteres e iguales", () => {
    expect(problemaContrasena("corta", "corta")).toMatch(/al menos 8/);
    expect(problemaContrasena("suficiente", "otra cosa")).toMatch(/no coinciden/);
    expect(problemaContrasena("suficiente", "suficiente")).toBeNull();
  });

  it("genera contraseñas temporales legibles y distintas", () => {
    const vistas = new Set(Array.from({ length: 200 }, contrasenaTemporal));
    expect(vistas.size).toBe(200);
    for (const c of vistas) expect(c).toMatch(/^[a-km-np-z2-9]{5}-[a-km-np-z2-9]{5}$/);
  });
});
