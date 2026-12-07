import { describe, expect, it } from "vitest";
import { campoConError, esquemaHoras, esquemaMover, esquemaReserva, limpiarNombre, nombreValido } from "./entradas";

const SERVICIO = "00000004-0000-4000-8000-000000000001";
const TOKEN = "A".repeat(43);

const reserva = {
  servicios: [SERVICIO],
  barbero: null,
  inicio: "2026-12-10T15:30:00-05:00",
  nombre: "Cliente Ficticio",
  telefono: "3990000001",
  autorizacion: true,
  sitio: "",
};

describe("entradas de la reserva", () => {
  it("acepta una reserva bien formada", () => {
    expect(esquemaReserva.safeParse(reserva).success).toBe(true);
    expect(esquemaReserva.safeParse({ ...reserva, barbero: "barbero-a" }).success).toBe(true);
  });

  it("rechaza campos de más, sin servicios o con más de cinco", () => {
    expect(esquemaReserva.safeParse({ ...reserva, precio: 1 }).success).toBe(false);
    expect(esquemaReserva.safeParse({ ...reserva, servicios: [] }).success).toBe(false);
    expect(esquemaReserva.safeParse({ ...reserva, servicios: Array(6).fill(SERVICIO) }).success).toBe(false);
  });

  it("exige la hora con zona horaria y un slug limpio", () => {
    expect(esquemaReserva.safeParse({ ...reserva, inicio: "2026-12-10T15:30:00" }).success).toBe(false);
    expect(esquemaReserva.safeParse({ ...reserva, barbero: "Barbero A" }).success).toBe(false);
    expect(esquemaReserva.safeParse({ ...reserva, barbero: "../x" }).success).toBe(false);
  });

  it("horas: con servicios o con el token de una cita, no con ambos", () => {
    expect(esquemaHoras.safeParse({ servicios: [SERVICIO], barbero: null }).success).toBe(true);
    expect(esquemaHoras.safeParse({ token: TOKEN, barbero: "barbero-a", fecha: "2026-12-10" }).success).toBe(true);
    expect(esquemaHoras.safeParse({ servicios: [SERVICIO], token: TOKEN, barbero: null }).success).toBe(false);
    expect(esquemaHoras.safeParse({ barbero: null }).success).toBe(false);
    expect(esquemaHoras.safeParse({ token: "corto", barbero: null }).success).toBe(false);
  });

  it("mover: token, barbero e inicio", () => {
    expect(esquemaMover.safeParse({ token: TOKEN, barbero: null, inicio: "2026-12-10T15:30:00-05:00" }).success).toBe(true);
    expect(esquemaMover.safeParse({ token: TOKEN, barbero: null }).success).toBe(false);
  });
});

describe("nombre y campos del formulario", () => {
  it("limpia espacios como la base", () => {
    expect(limpiarNombre("  Cliente   Ficticio ")).toBe("Cliente Ficticio");
  });

  it("pide de 2 a 80 caracteres con alguna letra", () => {
    expect(nombreValido("Al")).toBe(true);
    expect(nombreValido("A")).toBe(false);
    expect(nombreValido("1234")).toBe(false);
    expect(nombreValido("...")).toBe(false);
    expect(nombreValido("x".repeat(81))).toBe(false);
    expect(nombreValido("Ana\u0007")).toBe(false);
  });

  it("señala el primer campo con problema, en el orden del formulario", () => {
    expect(campoConError({ nombre: "", telefono: "123", autorizacion: false })).toBe("nombre");
    expect(campoConError({ nombre: "Ana", telefono: "123", autorizacion: false })).toBe("telefono");
    expect(campoConError({ nombre: "Ana", telefono: "399 000 0001", autorizacion: false })).toBe("autorizacion");
    expect(campoConError({ nombre: "Ana", telefono: "+57 399 000 0001", autorizacion: true })).toBeNull();
  });
});
