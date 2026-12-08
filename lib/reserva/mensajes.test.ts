import { describe, expect, it } from "vitest";
import {
  enlaceWhatsappBarbero,
  etiquetaDia,
  franja,
  mensajeError,
  mensajeHoraTomada,
  textoCuando,
  textoCuandoCorto,
  textoMinutos,
  textoParaCompartir,
  textoPrecio,
} from "./mensajes";
import type { ResumenCita } from "./tipos";

const cita: ResumenCita = {
  inicio: "2026-12-12T20:30:00+00:00",
  fin: "2026-12-12T21:30:00+00:00",
  duracionMin: 60,
  estado: "reservada",
  barbero: { slug: "barbero-a", nombre: "Barbero A", whatsapp: null },
  servicios: [
    { id: "1", nombre: "Corte", precio: 35000, duracionMin: 40 },
    { id: "2", nombre: "Barba", precio: 20000, duracionMin: 20 },
  ],
  total: 55000,
  cambiosHasta: "2026-12-12T18:30:00+00:00",
  puedeCambiar: true,
};

describe("textos de la reserva", () => {
  it("dice el día y la hora en Bogotá", () => {
    expect(textoCuando(cita.inicio)).toBe("sábado 12 dic · 3:30 p. m.");
  });

  it("nombra hoy y mañana, y los demás días por su nombre", () => {
    expect(etiquetaDia("2026-12-07", "2026-12-07")).toMatchObject({ nombre: "Hoy", numero: "7" });
    expect(etiquetaDia("2026-12-08", "2026-12-07")).toMatchObject({ nombre: "Mañana", numero: "8" });
    expect(etiquetaDia("2026-12-12", "2026-12-07")).toMatchObject({ nombre: "sáb", numero: "12", completo: "sábado 12 dic" });
    expect(etiquetaDia("2027-01-01", "2026-12-31").nombre).toBe("Mañana");
  });

  it("la barra de abajo dice hoy, mañana o la fecha corta", () => {
    expect(textoCuandoCorto("2026-12-07T20:15:00Z", "2026-12-07")).toBe("Hoy · 3:15 p. m.");
    expect(textoCuandoCorto("2026-12-08T14:00:00Z", "2026-12-07")).toBe("Mañana · 9:00 a. m.");
    expect(textoCuandoCorto(cita.inicio, "2026-12-07")).toBe("sáb 12 dic · 3:30 p. m.");
  });

  it("agrupa las horas por franja", () => {
    expect(franja("09:00")).toBe("Mañana");
    expect(franja("12:00")).toBe("Tarde");
    expect(franja("18:30")).toBe("Noche");
  });

  it("usa «la» para la 1 y «las» para las demás horas", () => {
    expect(mensajeHoraTomada("2026-12-12T18:00:00Z", true)).toBe("Alguien acaba de tomar la 1:00 p. m. Estas horas siguen libres:");
    expect(mensajeHoraTomada(cita.inicio, false)).toMatch(/^Alguien acaba de tomar las 3:30 p\. m\. y ese día/);
  });

  it("precios y duraciones con rango", () => {
    expect(textoPrecio({ desde: 35000, hasta: 35000 })).toBe("$ 35.000");
    expect(textoPrecio({ desde: 35000, hasta: 40000 })).toBe("Desde $ 35.000");
    expect(textoMinutos({ desde: 40, hasta: 50 })).toBe("40 min a 50 min");
    expect(textoMinutos(90)).toBe("1 h 30 min");
  });

  it("el mensaje para WhatsApp lleva la cita y el enlace, sin datos del cliente", () => {
    const texto = textoParaCompartir(cita, "https://ejemplo.test/cita/abc");
    expect(texto).toContain("sábado 12 dic · 3:30 p. m., con Barbero A");
    expect(texto).toContain("Corte + Barba");
    expect(texto).toContain("https://ejemplo.test/cita/abc");
  });
});

describe("WhatsApp del barbero", () => {
  it("el enlace va al número del barbero de la cita, y sin número no hay enlace", () => {
    expect(enlaceWhatsappBarbero(cita, "Hola")).toBeNull();
    const conNumero = { ...cita, barbero: { ...cita.barbero, whatsapp: "573990000002" } };
    expect(enlaceWhatsappBarbero(conNumero, "Hola, ¿todo bien?")).toBe("https://wa.me/573990000002?text=Hola%2C%20%C2%BFtodo%20bien%3F");
  });

  it("los avisos mandan al barbero, no a un WhatsApp de la barbería", () => {
    expect(mensajeError({ ok: false, error: "fuera_de_plazo" })).toMatch(/escríbele a tu barbero/i);
    expect(mensajeError({ ok: false, error: "limite_citas", maximo: 2 })).toMatch(/escríbele a tu barbero/i);
  });
});
