import { describe, expect, it } from "vitest";
import { enlaceWhatsapp, esCelularColombiano, formatearTelefono, normalizarTelefono, ultimos4 } from "./telefono";

// Números ficticios: el prefijo 399 no está asignado a operadores móviles en Colombia.
describe("teléfonos", () => {
  it("normaliza espacios, guiones e indicativo", () => {
    expect(normalizarTelefono("399 123 4567")).toBe("3991234567");
    expect(normalizarTelefono("+57 399-123-4567")).toBe("3991234567");
    expect(normalizarTelefono("573991234567")).toBe("3991234567");
    expect(normalizarTelefono(null)).toBe("");
  });

  it("valida celulares colombianos: 10 dígitos que empiezan por 3", () => {
    expect(esCelularColombiano("3991234567")).toBe(true);
    expect(esCelularColombiano("399123456")).toBe(false); // 9 dígitos
    expect(esCelularColombiano("39912345678")).toBe(false); // 11 dígitos
    expect(esCelularColombiano("6011234567")).toBe(false); // fijo
    expect(esCelularColombiano("no tiene")).toBe(false);
  });

  it("formatea para mostrar", () => {
    expect(formatearTelefono("3991234567")).toBe("399 123 4567");
    expect(formatearTelefono("12345")).toBe("12345");
  });

  it("muestra solo los últimos 4 dígitos", () => {
    expect(ultimos4("3991234567")).toBe("4567");
    expect(ultimos4("12")).toBe("");
  });

  it("arma el enlace de WhatsApp con el mensaje codificado", () => {
    expect(enlaceWhatsapp("399 123 4567", "Hola, ¿confirmas tu cita?")).toBe(
      "https://wa.me/573991234567?text=Hola%2C%20%C2%BFconfirmas%20tu%20cita%3F",
    );
    expect(enlaceWhatsapp("123", "x")).toBeNull();
  });
});
