import { describe, expect, it } from "vitest";
import { z } from "zod";
import { validarVariables } from "./env";

describe("validación de variables de entorno", () => {
  const esquema = z.object({ CLAVE_A: z.string().min(20), DIRECCION: z.url() });

  it("devuelve los valores cuando son válidos", () => {
    expect(validarVariables(esquema, { CLAVE_A: "x".repeat(20), DIRECCION: "https://ejemplo.invalid" })).toEqual({
      CLAVE_A: "x".repeat(20),
      DIRECCION: "https://ejemplo.invalid",
    });
  });

  it("nombra las variables que fallan sin mostrar sus valores", () => {
    const secreto = "secreto-corto";
    let mensaje = "";
    try {
      validarVariables(esquema, { CLAVE_A: secreto, DIRECCION: undefined });
    } catch (e) {
      mensaje = (e as Error).message;
    }
    expect(mensaje).toContain("CLAVE_A");
    expect(mensaje).toContain("DIRECCION");
    expect(mensaje).not.toContain(secreto);
  });
});
