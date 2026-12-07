import { describe, expect, it } from "vitest";
import { aMinutos, aPrecio, estadoTemporada, formDeServicio, formDeTemporada, leerServicio, leerTemporada, textoRango } from "./servicios";
import type { ServicioPanel } from "./tipos";

const barberos = [
  { id: "b1", nombre: "Barbero A" },
  { id: "b2", nombre: "Barbero B" },
];
const corte: ServicioPanel = {
  id: "s1",
  nombre: "Corte",
  descripcion: null,
  precio: 35000,
  duracionMin: 40,
  enReservas: true,
  soloEnTemporada: false,
  activo: true,
  barberos: [{ barberoId: "b2", hace: true, precio: 40000, duracionMin: null }],
};

describe("campos de servicios", () => {
  it("lee minutos de 5 en 5 y precios en pesos enteros", () => {
    expect(aMinutos("45")).toBe(45);
    expect(aMinutos("47")).toBeNull();
    expect(aMinutos("0")).toBeNull();
    expect(aMinutos("485")).toBeNull();
    expect(aPrecio("35.000")).toBe(35000);
    expect(aPrecio("35000,5")).toBeNull();
    expect(aPrecio("")).toBeNull();
  });

  it("el rango de fechas lleva el año una vez, o dos si cambia", () => {
    expect(textoRango("2026-12-01", "2026-12-31")).toBe("1 dic – 31 dic 2026");
    expect(textoRango("2026-12-28", "2027-01-06")).toBe("28 dic 2026 – 6 ene 2027");
  });

  it("dice si la temporada está en curso, viene o ya terminó", () => {
    const t = { desde: "2026-12-01", hasta: "2026-12-31" };
    expect(estadoTemporada(t, "2026-12-07")).toBe("En curso");
    expect(estadoTemporada(t, "2026-11-30")).toBe("Próxima");
    expect(estadoTemporada(t, "2027-01-01")).toBe("Terminó");
  });
});

describe("formulario de un servicio", () => {
  it("por barbero sigue el general mientras no se toque, y envía solo lo propio", () => {
    const f = formDeServicio(corte, barberos);
    expect(f.barberos).toEqual([
      { barberoId: "b1", nombre: "Barbero A", hace: true, precio: null, duracion: null },
      { barberoId: "b2", nombre: "Barbero B", hace: true, precio: "40.000", duracion: null },
    ]);
    const r = leerServicio({ ...f, precio: "38.000" });
    expect(r).toMatchObject({
      ok: true,
      datos: {
        precio: 38000,
        duracionMin: 40,
        barberos: [
          { barberoId: "b1", hace: true, precio: null, duracionMin: null },
          { barberoId: "b2", hace: true, precio: 40000, duracionMin: null },
        ],
      },
    });
  });

  it("un servicio nuevo empieza vacío y pide nombre, precio y duración", () => {
    const f = formDeServicio(null, barberos);
    expect(f).toMatchObject({ id: null, nombre: "", precio: "", duracion: "", enReservas: true, activo: true });
    expect(leerServicio(f)).toEqual({ ok: false, error: "Escribe el nombre del servicio." });
    expect(leerServicio({ ...f, nombre: "Cejas" })).toEqual({ ok: false, error: "Revisa el precio: va en pesos, sin decimales." });
    expect(leerServicio({ ...f, nombre: "Cejas", precio: "8000", duracion: "12" })).toMatchObject({ ok: false, error: /de 5 en 5/ });
    const malo = { ...f, nombre: "Cejas", precio: "8000", duracion: "15", barberos: [{ ...f.barberos[0]!, precio: "8,5" }] };
    expect(leerServicio(malo)).toEqual({ ok: false, error: "Revisa el precio de Barbero A." });
  });
});

describe("formulario de una temporada", () => {
  it("lista los servicios activos con lo normal y envía lo que cambia", () => {
    const inactivo = { ...corte, id: "s2", nombre: "Viejo", activo: false };
    const soloDiciembre = { ...corte, id: "s3", nombre: "Navideño", soloEnTemporada: true, barberos: [] };
    const f = formDeTemporada(null, [corte, inactivo, soloDiciembre]);
    expect(f.servicios.map((s) => [s.nombre, s.disponible, s.precio])).toEqual([
      ["Corte", true, null],
      ["Navideño", false, null],
    ]);
    expect(leerTemporada({ ...f, nombre: "Diciembre", desde: "2026-12-01", hasta: "2026-11-30" })).toMatchObject({ ok: false, error: /posterior/ });
    const r = leerTemporada({
      ...f,
      nombre: "Diciembre",
      desde: "2026-12-01",
      hasta: "2026-12-31",
      servicios: f.servicios.map((s) => (s.servicioId === "s1" ? { ...s, precio: "40.000" } : { ...s, disponible: true })),
    });
    expect(r).toMatchObject({
      ok: true,
      datos: {
        servicios: [
          { servicioId: "s1", disponible: true, precio: 40000 },
          { servicioId: "s3", disponible: true, precio: null },
        ],
      },
    });
  });
});
