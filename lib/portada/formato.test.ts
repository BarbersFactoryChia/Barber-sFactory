import { describe, expect, it } from "vitest";
import type { Pesos } from "@/lib/dinero";
import { antelacion, diasQueAbre, hora12, horaPartida, minutos, precioEntrada, semana } from "./formato";

const h = (dia: number) => ({ dia, abre: "09:00", cierra: "19:00" });

describe("formato de la portada", () => {
  it("resume los días que abre", () => {
    expect(diasQueAbre([1, 2, 3, 4, 5, 6].map(h))).toBe("lun–sáb");
    expect(diasQueAbre([2, 3, 4, 5, 6, 0].map(h))).toBe("mar–dom");
    expect(diasQueAbre([0, 1, 2, 3, 4, 5, 6].map(h))).toBe("todos los días");
    expect(diasQueAbre([1, 3, 5].map(h))).toBe("lun, mié, vie");
    expect(diasQueAbre([])).toBe("");
  });

  it("escribe las horas como se dicen en Colombia", () => {
    expect(hora12("09:05")).toBe("9:05 a. m.");
    expect(hora12("12:00")).toBe("12:00 p. m.");
    expect(hora12("00:30")).toBe("12:30 a. m.");
    expect(horaPartida("14:20")).toEqual({ cifra: "2:20", sufijo: "p. m." });
  });

  it("arma la semana de lunes a domingo con los días cerrados", () => {
    const s = semana([h(1), h(6)]);
    expect(s.map((d) => d.dia)).toEqual(["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]);
    expect(s[0]!.horas).toBe("9:00 a. m. – 7:00 p. m.");
    expect(s[1]!.horas).toBeNull();
  });

  it("anuncia el precio del corte y, si no hay corte, el más barato de los servicios", () => {
    const s = (nombre: string, desde: number) => ({ id: nombre, nombre, descripcion: null, precio: { desde, hasta: desde }, minutos: { desde: 30, hasta: 30 } });
    expect(precioEntrada([s("Cejas", 8000), s("Corte niño", 25000), s("Corte", 35000)])).toEqual({ etiqueta: "Corte desde", desde: 35000 as Pesos });
    expect(precioEntrada([s("Cejas", 8000), s("Corte niño", 25000), s("Corte clásico", 30000)])).toEqual({ etiqueta: "Corte desde", desde: 30000 as Pesos });
    expect(precioEntrada([s("Barba", 20000), s("Cejas", 8000)])).toEqual({ etiqueta: "Servicios desde", desde: 8000 as Pesos });
    expect(precioEntrada([])).toBeNull();
  });

  it("escribe duraciones y antelaciones", () => {
    expect(minutos(30, 30)).toBe("30 min");
    expect(minutos(60, 60)).toBe("1 h");
    expect(minutos(75, 90)).toBe("1 h 15 min a 1 h 30 min");
    expect(antelacion(30)).toBe("30 minutos");
    expect(antelacion(60)).toBe("1 hora");
    expect(antelacion(150)).toBe("2 horas y 30 minutos");
  });
});
