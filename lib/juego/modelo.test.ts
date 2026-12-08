import { describe, expect, it } from "vitest";
import {
  avance,
  contornoArriba,
  LARGO_GUARDA,
  LISTO,
  metaArriba,
  nuevaCabeza,
  pasar,
  pedidoDelDia,
  pedidoPorId,
  PEDIDOS,
  punta,
  puntuar,
  type Estado,
} from "./modelo";

const pedido = (id: string) => pedidoPorId(id)!;

/** Deja la cabeza como pide el pedido, sin pasar por las herramientas. */
function perfecto(e: Estado): Estado {
  for (const m of e.mechones) {
    m.largo = m.zona === "arriba" ? metaArriba(e, m) : LARGO_GUARDA[e.pedido.guarda];
    if (m.zona === "arriba" && e.pedido.cera) m.cera = 1;
  }
  for (const g of e.guia) g.hecho = true;
  return e;
}

describe("pedido del día", () => {
  it("es el mismo para todos el mismo día y cambia de un día al siguiente", () => {
    expect(pedidoDelDia("2026-12-08")).toBe(pedidoDelDia("2026-12-08"));
    expect(pedidoDelDia("2026-12-08")).not.toBe(pedidoDelDia("2026-12-09"));
    const vistos = new Set(["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"].map((f) => pedidoDelDia(f).id));
    expect(vistos.size).toBe(PEDIDOS.length);
  });
});

describe("cabeza nueva", () => {
  it("trae pelo arriba y a los dos lados, y la línea guía solo si el pedido la lleva", () => {
    const e = nuevaCabeza(pedido("fade-alto"));
    const zonas = new Set(e.mechones.map((m) => m.zona));
    expect([...zonas].sort()).toEqual(["arriba", "derecha", "izquierda"]);
    expect(e.guia.length).toBeGreaterThan(5);
    expect(nuevaCabeza(pedido("clasico")).guia).toEqual([]);
  });
});

describe("herramientas", () => {
  it("la máquina deja los mechones que toca al largo de su guarda", () => {
    const e = nuevaCabeza(pedido("fade-alto"));
    const m = e.mechones.find((x) => x.zona === "derecha")!;
    const cortes = pasar(e, "maquina", m.raiz, 2);
    expect(cortes.length).toBeGreaterThan(0);
    expect(m.largo).toBe(LARGO_GUARDA[2]);
  });

  it("la tijera corta donde pasa", () => {
    const e = nuevaCabeza(pedido("clasico"));
    const m = e.mechones.find((x) => x.zona === "arriba")!;
    const p = { x: m.raiz.x + m.dir.x * 20, y: m.raiz.y + m.dir.y * 20 };
    pasar(e, "tijera", p, 1);
    expect(m.largo).toBeCloseTo(20, 0);
  });

  it("un solo tijeretazo por el contorno marcado deja listo el pelo de arriba, aunque el trazo no sea exacto", () => {
    for (const p of PEDIDOS) {
      for (const corrido of [0, 2, -2]) {
        const e = nuevaCabeza(p);
        expect(avance(e).arriba).toBeLessThan(LISTO);
        // El dedo pasa por la línea punteada (o un poco por fuera o por dentro), en pasos de 3 como en la pantalla.
        const linea = contornoArriba(e).map((q) => ({ x: q.x, y: q.y - corrido }));
        for (let i = 1; i < linea.length; i++) {
          const a = linea[i - 1]!;
          const b = linea[i]!;
          const pasos = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
          for (let k = 0; k <= pasos; k++) pasar(e, "tijera", { x: a.x + ((b.x - a.x) * k) / pasos, y: a.y + ((b.y - a.y) * k) / pasos }, 1);
        }
        expect(avance(e).arriba, `${p.id} corrido ${corrido}`).toBeGreaterThanOrEqual(LISTO);
      }
    }
  });

  it("la navaja rapa a ras y marca la línea guía", () => {
    const e = nuevaCabeza(pedido("taper"));
    const g = e.guia[3]!;
    pasar(e, "navaja", g, 1);
    expect(g.hecho).toBe(true);
    expect(e.mechones.some((m) => m.largo === 0)).toBe(true);
  });

  it("la cera para el pelo de arriba y no corta nada", () => {
    const e = nuevaCabeza(pedido("cresta"));
    const m = e.mechones.find((x) => x.zona === "arriba")!;
    const antes = punta(m);
    for (let i = 0; i < 20; i++) expect(pasar(e, "cera", antes, 1)).toEqual([]);
    expect(m.cera).toBeGreaterThan(0.5);
    expect(punta(m).y).toBeLessThan(antes.y);
  });
});

describe("puntaje", () => {
  it("un corte como el pedido saca tres estrellas, y más si sobra tiempo", () => {
    for (const p of PEDIDOS) {
      const e = perfecto(nuevaCabeza(p));
      const sinTiempo = puntuar(e, 0);
      expect(sinTiempo.estrellas, p.id).toBe(3);
      expect(sinTiempo.total, p.id).toBe(900);
      expect(puntuar(e, 30).total, p.id).toBe(950);
      expect(puntuar(e, 60).total, p.id).toBe(1000);
    }
  });

  it("sin tocar la cabeza no hay estrellas y el tiempo no suma", () => {
    const e = nuevaCabeza(pedido("fade-alto"));
    const r = puntuar(e, 60);
    expect(r.tiempo).toBe(0);
    expect(r.estrellas).toBe(0);
    expect(r.total).toBeLessThan(400);
  });

  it("rapar los lados con la guarda equivocada cuesta puntos", () => {
    const bien = perfecto(nuevaCabeza(pedido("clasico")));
    const mal = perfecto(nuevaCabeza(pedido("clasico")));
    for (const m of mal.mechones) if (m.zona !== "arriba") m.largo = LARGO_GUARDA[1];
    expect(avance(mal).lados).toBeLessThan(avance(bien).lados);
    expect(puntuar(mal, 0).total).toBeLessThan(puntuar(bien, 0).total);
  });

  it("nunca pasa de 1000", () => {
    expect(puntuar(perfecto(nuevaCabeza(pedido("taper"))), 999).total).toBe(1000);
  });
});
