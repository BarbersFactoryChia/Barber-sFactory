import { describe, expect, it } from "vitest";
import { aPesos, comisionMontoFijo, comisionPorPorcentaje, esPesos, formatearPesos, formatearPesosConSigno, sumarPesos } from "./dinero";

const nbsp = " ";

describe("aPesos", () => {
  it.each([
    ["35000", 35000],
    ["35.000", 35000],
    ["$ 35.000", 35000],
    ["35 000", 35000],
    ["1.250.000", 1250000],
    ["0", 0],
  ])("convierte %s en %d", (texto, esperado) => {
    expect(aPesos(texto)).toBe(esperado);
  });

  it.each(["", "35,5", "35.000,50", "3.50", "abc", "-5000", "35.00", "1e5"])("rechaza %s", (texto) => {
    expect(aPesos(texto)).toBeNull();
  });
});

describe("formatearPesos", () => {
  it("usa el formato colombiano sin decimales", () => {
    expect(formatearPesos(35000)).toBe(`$${nbsp}35.000`);
    expect(formatearPesos(1250000)).toBe(`$${nbsp}1.250.000`);
    expect(formatearPesos(0)).toBe(`$${nbsp}0`);
  });

  it("rechaza decimales", () => {
    expect(() => formatearPesos(35000.5)).toThrow(RangeError);
  });

  it("muestra el signo en diferencias negativas", () => {
    expect(formatearPesosConSigno(-5100)).toBe(`−$${nbsp}5.100`);
    expect(formatearPesosConSigno(2000)).toBe(`$${nbsp}2.000`);
  });
});

describe("comisiones", () => {
  it("60 % de los precios del catálogo da enteros exactos", () => {
    expect(comisionPorPorcentaje(25000, 60)).toBe(15000);
    expect(comisionPorPorcentaje(27000, 60)).toBe(16200);
    expect(comisionPorPorcentaje(34000, 60)).toBe(20400);
    expect(comisionPorPorcentaje(49000, 60)).toBe(29400);
  });

  it("redondea al peso, con las mitades hacia arriba", () => {
    expect(comisionPorPorcentaje(33333, 60)).toBe(20000); // 19.999,8
    expect(comisionPorPorcentaje(25001, 50)).toBe(12501); // 12.500,5
    expect(comisionPorPorcentaje(25003, 62.5)).toBe(15627); // 15.626,875
  });

  it("sin comisión es cero", () => {
    expect(comisionPorPorcentaje(18000, 0)).toBe(0);
  });

  it("rechaza porcentajes fuera de rango o con más de dos decimales", () => {
    expect(() => comisionPorPorcentaje(25000, 101)).toThrow(RangeError);
    expect(() => comisionPorPorcentaje(25000, 60.123)).toThrow(RangeError);
    expect(() => comisionPorPorcentaje(25000.5, 60)).toThrow(RangeError);
  });

  it("monto fijo por unidad", () => {
    expect(comisionMontoFijo(5000, 2)).toBe(10000);
    expect(() => comisionMontoFijo(5000, 0)).toThrow(RangeError);
  });
});

describe("utilidades", () => {
  it("esPesos solo acepta enteros no negativos", () => {
    expect(esPesos(35000)).toBe(true);
    expect(esPesos(0.1 + 0.2)).toBe(false);
    expect(esPesos(-1)).toBe(false);
    expect(esPesos("35000")).toBe(false);
  });

  it("sumarPesos suma enteros y rechaza flotantes", () => {
    expect(sumarPesos([25000, 35000, 5000])).toBe(65000);
    expect(() => sumarPesos([25000, 0.5])).toThrow(RangeError);
  });
});
