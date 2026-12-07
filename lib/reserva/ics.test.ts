import { describe, expect, it } from "vitest";
import { crearIcs, escaparTexto, plegarLinea } from "./ics";

const evento = {
  uid: "cita-abc@barbers-factory",
  inicio: new Date("2026-12-10T15:30:00-05:00"),
  fin: new Date("2026-12-10T16:30:00-05:00"),
  titulo: "Corte + barba en Barber's Factory",
  lugar: "Cra. 9 #19A-17, Chía, Cundinamarca",
  descripcion: "Con Barbero Uno.\nPara cancelar o cambiar: enlace",
  url: "https://ejemplo.test/cita/abc",
  generado: new Date("2026-12-07T12:00:00Z"),
};

describe("archivo de calendario", () => {
  it("lleva las horas en UTC, el lugar y una alarma una hora antes", () => {
    const ics = crearIcs(evento);
    expect(ics).toContain("DTSTART:20261210T203000Z\r\n");
    expect(ics).toContain("DTEND:20261210T213000Z\r\n");
    expect(ics).toContain("DTSTAMP:20261207T120000Z\r\n");
    expect(ics).toContain("LOCATION:Cra. 9 #19A-17\\, Chía\\, Cundinamarca\r\n");
    expect(ics).toContain("TRIGGER:-PT1H");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapa comas, punto y coma, barras y saltos de línea", () => {
    expect(escaparTexto("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("parte las líneas largas en trozos de máximo 75 bytes sin cortar tildes", () => {
    const linea = "DESCRIPTION:" + "ñ".repeat(80);
    const plegada = plegarLinea(linea);
    const trozos = plegada.split("\r\n");
    expect(trozos.length).toBeGreaterThan(1);
    for (const t of trozos) expect(new TextEncoder().encode(t).length).toBeLessThanOrEqual(75);
    expect(trozos.map((t, i) => (i === 0 ? t : t.slice(1))).join("")).toBe(linea);
  });

  it("no acepta un evento que termina antes de empezar", () => {
    expect(() => crearIcs({ ...evento, fin: evento.inicio })).toThrow(RangeError);
  });
});
