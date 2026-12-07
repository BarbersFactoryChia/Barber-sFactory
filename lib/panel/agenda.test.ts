import { describe, expect, it } from "vitest";
import { formatearPesos } from "@/lib/dinero";
import { enlaceRecordatorio, mensajeRecordatorio, minutoDelDia, sumarDias, tramoDelDia, tramoEnElDia } from "./agenda";
import type { BarberoAgenda, CitaPanel } from "./tipos";

const cita: CitaPanel = {
  id: "c1",
  barberoId: "b1",
  inicio: "2026-12-10T10:00:00-05:00",
  fin: "2026-12-10T10:40:00-05:00",
  duracionMin: 40,
  estado: "reservada",
  origen: "web",
  notas: null,
  servicios: [{ id: "s1", nombre: "Corte", precio: 35000 }],
  total: 35000,
  cliente: { id: "k1", nombre: "Cliente Uno Prueba", telefonoFinal: "0001", whatsapp: "573990000001" },
  venta: null,
};

const barbero = (parcial: Partial<BarberoAgenda>): BarberoAgenda => ({
  id: "b1",
  nombre: "Barbero A",
  horario: [],
  bloqueos: [],
  citas: [],
  ...parcial,
});

describe("agenda del panel", () => {
  it("dibuja el horario y lo que quede por fuera, en horas enteras", () => {
    expect(tramoDelDia([], "2026-12-10")).toEqual({ desde: 540, hasta: 1140 });
    expect(tramoDelDia([barbero({ horario: [{ inicio: "09:30", fin: "18:15" }] })], "2026-12-10")).toEqual({
      desde: 540,
      hasta: 1140,
    });
    const tarde = { ...cita, inicio: "2026-12-10T19:30:00-05:00", fin: "2026-12-10T20:10:00-05:00" };
    expect(tramoDelDia([barbero({ horario: [{ inicio: "09:00", fin: "19:00" }], citas: [tarde] })], "2026-12-10").hasta).toBe(
      21 * 60,
    );
  });

  it("recorta al día un bloqueo de varios días", () => {
    expect(tramoEnElDia("2026-12-09T00:00:00-05:00", "2026-12-12T00:00:00-05:00", "2026-12-10")).toEqual({
      desde: 0,
      hasta: 1440,
    });
    expect(minutoDelDia("2026-12-10T15:30:00Z")).toBe(10 * 60 + 30);
  });

  it("suma días cruzando meses y años", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("arma el recordatorio con el primer nombre, la cita y la dirección", () => {
    const m = mensajeRecordatorio(cita, "Barbero A");
    expect(m).toContain("Hola, Cliente.");
    expect(m).toContain("jueves 10 dic a las 10:00 a. m., con Barbero A");
    expect(m).toContain(`Corte · ${formatearPesos(35000)}`);
    expect(enlaceRecordatorio(cita, "Barbero A")).toMatch(/^https:\/\/wa\.me\/573990000001\?text=Hola/);
    expect(enlaceRecordatorio({ ...cita, cliente: null }, "Barbero A")).toBeNull();
  });
});
