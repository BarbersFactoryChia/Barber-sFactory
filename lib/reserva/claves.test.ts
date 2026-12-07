import { describe, expect, it } from "vitest";
import { esToken, hashToken, huella, ipDesdeEncabezados, nuevoToken } from "./claves";

const CLAVE = "clave-de-prueba-solo-para-tests-0001";

describe("enlace de la cita", () => {
  it("genera tokens de 43 caracteres base64url, distintos cada vez", () => {
    const a = nuevoToken();
    const b = nuevoToken();
    expect(esToken(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("guarda solo el sha256 en hexadecimal", () => {
    const token = "A".repeat(43);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
  });

  it("rechaza tokens con otro formato", () => {
    expect(esToken("corto")).toBe(false);
    expect(esToken("A".repeat(42) + "=")).toBe(false);
    expect(() => hashToken("../../etc")).toThrow(RangeError);
  });
});

describe("huellas para los límites", () => {
  it("son estables y no repiten el dato original", () => {
    const h = huella(CLAVE, "telefono", "3990000001");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(huella(CLAVE, "telefono", "3990000001"));
    expect(h).not.toContain("3990000001");
  });

  it("separan la IP del teléfono aunque el texto sea igual", () => {
    expect(huella(CLAVE, "ip", "1")).not.toBe(huella(CLAVE, "telefono", "1"));
  });

  it("cambian con la clave", () => {
    expect(huella(CLAVE, "ip", "203.0.113.7")).not.toBe(huella(CLAVE + "x", "ip", "203.0.113.7"));
  });
});

describe("IP de la petición", () => {
  it("prefiere la de Cloudflare", () => {
    const h = new Headers({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" });
    expect(ipDesdeEncabezados(h)).toBe("203.0.113.7");
  });

  it("sin Cloudflare usa la última de x-forwarded-for, no la que manda el navegador", () => {
    const h = new Headers({ "x-forwarded-for": "1.1.1.1, 198.51.100.9" });
    expect(ipDesdeEncabezados(h)).toBe("198.51.100.9");
  });

  it("sin encabezados devuelve un valor fijo", () => {
    expect(ipDesdeEncabezados(new Headers())).toBe("sin-ip");
  });
});
