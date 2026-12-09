import { describe, expect, it } from "vitest";
import { CORTES_DIA, CORTES_MES, pedidoDelDia, pedidoDelMes, pedidoPorId } from "./cortes";
import { Grabadora, HERRAMIENTAS, reproducir, type Jugada } from "./jugada";
import {
  ALCANCE,
  ALTURA_DEGRADADO,
  avance,
  cabezaTerminada,
  CANDADO,
  CARA,
  CENTRO,
  contornoArriba,
  CRESTA,
  direccion,
  guardaAlta,
  LARGO_GUARDA,
  LISTO,
  nuevaCabeza,
  pasar,
  punta,
  puntuar,
  requisitos,
  type Estado,
  type Guarda,
  type Herramienta,
  type Pedido,
  type Punto,
} from "./modelo";

const TODOS: readonly Pedido[] = [...CORTES_DIA, ...CORTES_MES];
const grados = (g: number) => (g * Math.PI) / 180;
const arco = (r: number, g0: number, g1: number, paso = 2): Punto[] => {
  const ps: Punto[] = [];
  for (let g = g0; g <= g1; g += paso) ps.push({ x: CENTRO.x + Math.cos(grados(g)) * r, y: CENTRO.y + Math.sin(grados(g)) * r });
  return ps;
};
const ovalo = (drx: number, dry: number, t0: number, t1: number, paso = 2): Punto[] => {
  const ps: Punto[] = [];
  for (let t = t0; t <= t1; t += paso) ps.push({ x: CARA.x + Math.cos(grados(t)) * (CARA.rx + drx), y: CARA.y + Math.sin(grados(t)) * (CARA.ry + dry) });
  return ps;
};

/**
 * Un barbero de prueba que corta cualquier pedido con las herramientas del juego, como lo haría
 * alguien con buen pulso: así se comprueba que los 112 cortes se pueden sacar con tres estrellas.
 */
function cortarComoBarbero(p: Pedido, terminaEnMs: number): { e: Estado; jugada: Jugada } {
  const e = nuevaCabeza(p);
  const g = new Grabadora(e);
  let ms = 0;
  const trazo = (h: Herramienta, guarda: Guarda, puntos: Punto[]) => {
    const vivos = puntos.filter((q) => q.x >= 0 && q.y >= 0 && q.x <= 300 && q.y <= 400);
    if (vivos.length === 0) return;
    g.bajar(h, guarda, vivos[0]!, (ms += 10));
    for (const q of vivos.slice(1)) g.mover(q, (ms += 4));
    g.subir();
  };
  // 1. Lados (y costados de la cresta) con la guarda de arriba.
  const alta = guardaAlta(p.lados);
  const hastaIzq = p.cresta ? -90 - CRESTA - 8 : -156;
  const desdeDer = p.cresta ? -90 + CRESTA + 8 : -24;
  for (const r of [74, 82, 90, 98, 106, 114]) {
    trazo("maquina", alta, arco(r, -206, hastaIzq));
    trazo("maquina", alta, arco(r, desdeDer, 26));
  }
  // 2. Degradado: la guarda de abajo solo por debajo de la línea marcada.
  if (p.lados.tipo === "degradado") {
    const corte = ALTURA_DEGRADADO[p.lados.altura];
    for (const r of [74, 80, 86, 92, 98, 104]) {
      for (const [g0, g1] of [
        [-206, -146],
        [-34, 26],
      ] as const) {
        trazo("maquina", p.lados.abajo, arco(r, g0, g1, 1.5).filter((q) => q.y >= corte + 12));
      }
    }
  }
  // 3. Arriba: tijera por el contorno marcado, o máquina por toda la parte de arriba.
  if (p.arriba.tipo === "tijera") trazo("tijera", 0, contornoArriba(e));
  else for (const r of [84, 96, 108, 120]) trazo("maquina", p.arriba.guarda, arco(r, -150, -30));
  // 4. Líneas a navaja.
  for (const linea of e.lineas) trazo("navaja", 0, linea.map((q) => ({ x: q.x, y: q.y })));
  // 5. Barba.
  if (p.barba) {
    const b = p.barba;
    if (b.tipo !== "afeitada") {
      const [t0, t1] = b.tipo === "candado" ? [CANDADO.desde + 2, CANDADO.hasta - 2] : [24, 156];
      for (const [drx, dry] of [
        [-4, -3],
        [3, 5],
        [10, 13],
        [17, 21],
      ] as const) {
        trazo("maquina", b.guarda, ovalo(drx, dry, t0, t1));
      }
    }
    if (b.tipo !== "maquina") {
      for (const [drx, dry] of [
        [0, 0],
        [-7, -8],
      ] as const) {
        const tramos: [number, number][] = b.tipo === "candado" ? [[24, CANDADO.desde - 3], [CANDADO.hasta + 3, 156]] : [[24, 156]];
        for (const [t0, t1] of tramos) trazo("navaja", 0, ovalo(drx, dry, t0, t1, 1));
      }
    }
  }
  // 6. Cera arriba (o en la cresta).
  if (p.cera) {
    const [g0, g1] = p.cresta ? [-90 - CRESTA, -90 + CRESTA] : [-150, -30];
    for (let i = 0; i < 4; i++) for (const r of [90, 100, 110]) trazo("cera", 0, arco(r, g0, g1, 3));
  }
  return { e, jugada: g.jugada(terminaEnMs) };
}

describe("los cortes", () => {
  it("hay 100 cortes del día y 12 del mes, todos distintos", () => {
    expect(CORTES_DIA).toHaveLength(100);
    expect(CORTES_MES).toHaveLength(12);
    const huella = (p: Pedido) => JSON.stringify([p.nombre, p.lados, p.arriba, p.cresta, p.linea, p.cera, p.barba]);
    expect(new Set(CORTES_DIA.map(huella)).size).toBe(100);
    expect(new Set(TODOS.map((p) => p.id)).size).toBe(112);
    expect(CORTES_DIA.map((p) => p.numero)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    for (const p of TODOS) expect(pedidoPorId(p.id)).toBe(p);
  });

  it("los del día traen de 2 a 4 cosas que hacer; los del mes, al menos 5 y 90 segundos", () => {
    for (const p of CORTES_DIA) {
      expect(requisitos(p).length, p.id).toBeGreaterThanOrEqual(2);
      expect(requisitos(p).length, p.id).toBeLessThanOrEqual(4);
      expect(p.duracion).toBe(60);
    }
    for (const p of CORTES_MES) {
      expect(requisitos(p).length, p.id).toBeGreaterThanOrEqual(5);
      expect(p.duracion).toBe(90);
    }
  });

  it("el mismo estilo no sale dos días seguidos", () => {
    CORTES_DIA.forEach((p, i) => expect(p.nombre, `${p.numero}`).not.toBe(CORTES_DIA[(i + 1) % 100]!.nombre));
  });

  it("hay días sencillos, de 3 y de 4 cosas que hacer", () => {
    const n = (k: number) => CORTES_DIA.filter((p) => requisitos(p).length === k).length;
    expect(n(2)).toBeGreaterThanOrEqual(10);
    expect(n(3)).toBeGreaterThanOrEqual(35);
    expect(n(4)).toBeLessThanOrEqual(45);
  });

  it("todos los estilos salen varias veces en los 100", () => {
    const porNombre = new Map<string, number>();
    for (const p of CORTES_DIA) porNombre.set(p.nombre, (porNombre.get(p.nombre) ?? 0) + 1);
    expect(porNombre.size).toBeGreaterThanOrEqual(20);
    for (const [nombre, n] of porNombre) expect(n, nombre).toBeGreaterThanOrEqual(4);
  });
});

describe("corte del día y corte del mes", () => {
  it("el del día es el mismo todo el día y cambia al siguiente, sin repetirse en 100 días", () => {
    expect(pedidoDelDia("2026-12-08")).toBe(pedidoDelDia("2026-12-08"));
    const vistos = new Set<string>();
    const inicio = Date.parse("2026-12-08T00:00:00Z");
    for (let d = 0; d < 100; d++) vistos.add(pedidoDelDia(new Date(inicio + d * 86_400_000).toISOString().slice(0, 10)).id);
    expect(vistos.size).toBe(100);
  });

  it("el del mes es el mismo todo el mes y cambia cada mes", () => {
    expect(pedidoDelMes("2026-12-01")).toBe(pedidoDelMes("2026-12-31"));
    expect(pedidoDelMes("2026-12-01").id).toBe("mes-12");
    expect(pedidoDelMes("2027-01-01")).not.toBe(pedidoDelMes("2026-12-01"));
    const anio = new Set(Array.from({ length: 12 }, (_, i) => pedidoDelMes(`2027-${String(i + 1).padStart(2, "0")}-01`).id));
    expect(anio.size).toBe(12);
  });
});

describe("cabeza nueva", () => {
  it("trae barba y líneas guía solo si el pedido las lleva", () => {
    const conTodo = CORTES_MES[0]!;
    const e = nuevaCabeza(conTodo);
    expect(new Set(e.mechones.map((m) => m.zona))).toEqual(new Set(["arriba", "derecha", "izquierda", "barba"]));
    expect(e.lineas).toHaveLength(2);
    const sinNada = CORTES_DIA.find((p) => !p.barba && !p.linea)!;
    const s = nuevaCabeza(sinNada);
    expect(s.mechones.some((m) => m.zona === "barba")).toBe(false);
    expect(s.lineas).toEqual([]);
  });

  it("en la cresta, los costados de arriba cuentan como lados", () => {
    const cresta = CORTES_DIA.find((p) => p.cresta)!;
    const e = nuevaCabeza(cresta);
    const arriba = e.mechones.filter((m) => m.zona === "arriba");
    expect(arriba.some((m) => m.parte === "lados")).toBe(true);
    expect(arriba.some((m) => m.parte === "arriba")).toBe(true);
  });
});

describe("herramientas", () => {
  const pedido = CORTES_DIA.find((p) => p.lados.tipo === "parejo" && p.arriba.tipo === "tijera" && p.linea)!;

  it("la máquina deja los mechones que toca al largo de su guarda", () => {
    const e = nuevaCabeza(pedido);
    const m = e.mechones.find((x) => x.zona === "derecha")!;
    expect(pasar(e, "maquina", m.raiz, 2).length).toBeGreaterThan(0);
    expect(m.largo).toBe(LARGO_GUARDA[2]);
    pasar(e, "maquina", m.raiz, 0);
    expect(m.largo).toBe(LARGO_GUARDA[0]);
  });

  it("la tijera corta donde pasa", () => {
    const e = nuevaCabeza(pedido);
    const m = e.mechones.find((x) => x.zona === "arriba")!;
    pasar(e, "tijera", { x: m.raiz.x + m.dir.x * 20, y: m.raiz.y + m.dir.y * 20 }, 1);
    expect(m.largo).toBeCloseTo(20, 0);
  });

  it("un solo tijeretazo por el contorno marcado deja listo lo de arriba, aunque el trazo no sea exacto", () => {
    for (const p of TODOS.filter((x) => x.arriba.tipo === "tijera")) {
      for (const corrido of [0, 2, -2]) {
        const e = nuevaCabeza(p);
        expect(avance(e).arriba).toBeLessThan(LISTO);
        const g = new Grabadora(e);
        const linea = contornoArriba(e).map((q) => ({ x: q.x, y: q.y - corrido }));
        g.bajar("tijera", 0, linea[0]!, 0);
        linea.slice(1).forEach((q, i) => g.mover(q, i + 1));
        expect(avance(e).arriba, `${p.id} corrido ${corrido}`).toBeGreaterThanOrEqual(LISTO);
      }
    }
  });

  it("la navaja rapa a ras y marca la línea guía", () => {
    const e = nuevaCabeza(pedido);
    const g = e.lineas[0]![3]!;
    pasar(e, "navaja", g, 1);
    expect(g.hecho).toBe(true);
    expect(e.mechones.some((m) => m.largo === 0)).toBe(true);
  });

  it("la cera para el pelo de arriba y no corta nada", () => {
    const e = nuevaCabeza(pedido);
    const m = e.mechones.find((x) => x.parte === "arriba")!;
    const antes = punta(m);
    for (let i = 0; i < 20; i++) expect(pasar(e, "cera", antes, 1)).toEqual([]);
    expect(m.cera).toBeGreaterThan(0.5);
    expect(punta(m).y).toBeLessThan(antes.y);
  });
});

describe("puntaje", () => {
  it("la cabeza como la pide el cliente da 900 sin tiempo y 1000 con todo el tiempo", () => {
    for (const p of TODOS) {
      const e = cabezaTerminada(p);
      expect(puntuar(e, 0).total, p.id).toBe(900);
      expect(puntuar(e, p.duracion).total, p.id).toBe(1000);
    }
  });

  it("cada uno de los 112 cortes se puede sacar con tres estrellas usando las herramientas", () => {
    for (const p of TODOS) {
      const { e } = cortarComoBarbero(p, p.duracion * 600);
      const r = puntuar(e, p.duracion * 0.4);
      const a = avance(e);
      for (const clave of ["lados", "arriba", "linea", "cera", "barba"] as const) expect(a[clave], `${p.id} ${clave}`).toBeGreaterThanOrEqual(LISTO);
      expect(r.estrellas, `${p.id} ${r.total}`).toBe(3);
    }
  });

  it("sin tocar la cabeza no hay estrellas y el tiempo no suma", () => {
    for (const p of TODOS) {
      const r = puntuar(nuevaCabeza(p), p.duracion);
      expect(r.tiempo, p.id).toBe(0);
      expect(r.estrellas, p.id).toBe(0);
    }
  });

  it("los lados con la guarda equivocada cuestan puntos", () => {
    const p = CORTES_DIA.find((x) => x.lados.tipo === "parejo" && x.lados.guarda === 3)!;
    const bien = cabezaTerminada(p);
    const mal = cabezaTerminada(p);
    for (const m of mal.mechones) if (m.zona === "izquierda" || m.zona === "derecha") m.largo = LARGO_GUARDA[1];
    expect(puntuar(mal, 0).total).toBeLessThan(puntuar(bien, 0).total);
  });

  it("nunca pasa de 1000", () => {
    expect(puntuar(cabezaTerminada(CORTES_MES[0]!), 999).total).toBe(1000);
  });
});

/** Lo mismo que hace pasar(), pero revisando los 209 mechones uno por uno, sin la cuadrícula. */
function pasarSinCuadricula(e: Estado, h: Herramienta, p: Punto, guarda: Guarda) {
  const alcance2 = ALCANCE[h] * ALCANCE[h];
  for (const m of e.mechones) {
    const dx = p.x - m.raiz.x;
    const dy = p.y - m.raiz.y;
    if (h === "navaja") {
      if (dx * dx + dy * dy < alcance2 && m.largo > 0) m.largo = 0;
      continue;
    }
    if (h === "cera" && (m.zona !== "arriba" || m.largo <= 4)) continue;
    const d = direccion(m);
    const t = Math.max(0, Math.min(m.largo, dx * d.x + dy * d.y));
    if ((dx - d.x * t) ** 2 + (dy - d.y * t) ** 2 >= alcance2) continue;
    if (h === "maquina") m.largo = Math.min(m.largo, LARGO_GUARDA[guarda]);
    else if (h === "tijera") {
      if (t > 0.5 && t < m.largo) m.largo = Math.max(t, 1);
    } else m.cera = Math.min(1, m.cera + 0.06);
  }
  if (h === "navaja") for (const linea of e.lineas) for (const g of linea) if ((p.x - g.x) ** 2 + (p.y - g.y) ** 2 < 49) g.hecho = true;
}

describe("la cuadrícula de mechones", () => {
  it("corta exactamente lo mismo que revisar todos los mechones, también fuera del lienzo", () => {
    for (const pedido of [CORTES_MES[11]!, CORTES_MES[3]!, CORTES_DIA[0]!, CORTES_DIA[57]!]) {
      const conCuadricula = nuevaCabeza(pedido);
      const sinCuadricula = nuevaCabeza(pedido);
      let semilla = 7;
      const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
      // Primero cera arriba, que mueve las puntas a otras celdas; luego ráfagas de cada herramienta.
      for (let k = 0; k < 600; k++) {
        const p = { x: 60 + azar() * 180, y: 90 + azar() * 100 };
        pasar(conCuadricula, "cera", p, 0);
        pasarSinCuadricula(sinCuadricula, "cera", p, 0);
      }
      expect(conCuadricula.mechones.some((m) => m.cera > 0.5), pedido.id).toBe(true);
      // Tijera justo donde quedó cada punta parada con cera: ahí no estaba antes de la cera.
      for (const m of sinCuadricula.mechones.filter((x) => x.cera > 0)) {
        const d = direccion(m);
        const p = { x: m.raiz.x + d.x * (m.largo - 3), y: m.raiz.y + d.y * (m.largo - 3) };
        pasar(conCuadricula, "tijera", p, 0);
        pasarSinCuadricula(sinCuadricula, "tijera", p, 0);
      }
      for (let k = 0; k < 4000; k++) {
        const h = HERRAMIENTAS[Math.floor(k / 40) % 4]!;
        const g = (Math.floor(k / 160) % 4) as Guarda;
        const p = { x: -20 + azar() * 340, y: 40 + azar() * 330 };
        pasar(conCuadricula, h, p, g);
        pasarSinCuadricula(sinCuadricula, h, p, g);
      }
      expect(conCuadricula.mechones.map((m) => [m.largo, m.cera]), pedido.id).toEqual(sinCuadricula.mechones.map((m) => [m.largo, m.cera]));
      expect(conCuadricula.lineas, pedido.id).toEqual(sinCuadricula.lineas);
    }
  });
});

describe("jugada del corte del mes", () => {
  it("el servidor, repitiendo la jugada, saca el mismo puntaje que vio quien jugó", () => {
    for (const p of CORTES_MES) {
      const { e, jugada } = cortarComoBarbero(p, 50_000);
      const visto = puntuar(e, p.duracion - jugada.fin / 1000);
      expect(reproducir(p, jugada), p.id).toEqual(visto);
    }
  });

  it("una jugada vacía no saca estrellas, aunque diga que terminó rápido", () => {
    const p = CORTES_MES[0]!;
    expect(reproducir(p, { fin: 1000, trazos: [] })!.estrellas).toBe(0);
  });

  it("rechaza jugadas imposibles", () => {
    const p = CORTES_MES[0]!;
    const { jugada } = cortarComoBarbero(p, 50_000);
    expect(reproducir(p, { ...jugada, fin: 91_000 })).toBeNull();
    expect(reproducir(p, { ...jugada, fin: 10 })).toBeNull();
    const t = jugada.trazos[3]!;
    expect(reproducir(p, { ...jugada, trazos: [...jugada.trazos, { ...t, p: [0, 10, 10] }] })).toBeNull();
    expect(reproducir(p, { ...jugada, trazos: [{ h: 9, g: 1, p: [0, 10, 10] }] })).toBeNull();
    expect(reproducir(p, { ...jugada, trazos: [{ h: 0, g: 1, p: [0, 10, 99999] }] })).toBeNull();
    expect(reproducir(p, { ...jugada, trazos: [{ h: 0, g: 1, p: [0, 10] }] })).toBeNull();
  });

  it("repetir una jugada es rápido, también la más larga permitida (el worker tiene 10 ms)", () => {
    // Se toma la vuelta más rápida de varias: con las pruebas en paralelo el promedio sale ruidoso.
    const masRapida = (f: () => void) => {
      let mejor = Infinity;
      for (let i = 0; i < 7; i++) {
        const t0 = performance.now();
        f();
        mejor = Math.min(mejor, performance.now() - t0);
      }
      return mejor;
    };
    const p = CORTES_MES[0]!;
    const { jugada } = cortarComoBarbero(p, 60_000);
    expect(masRapida(() => reproducir(p, jugada))).toBeLessThan(10);
    // 9000 puntos en vueltas por toda la cabeza, con las cuatro herramientas.
    const larga: Jugada = { fin: 80_000, trazos: [] };
    let ms = 0;
    for (let t = 0; t < 30; t++) {
      const puntos: number[] = [];
      for (let i = 0; i < 300; i++) {
        const a = (i / 300) * Math.PI * 2 + t;
        puntos.push((ms += 8), Math.round((150 + Math.cos(a) * (60 + t * 2)) * 10), Math.round((200 + Math.sin(a) * (80 + t * 2)) * 10));
      }
      larga.trazos.push({ h: t % 4, g: t % 4, p: puntos });
    }
    expect(reproducir(p, larga)).not.toBeNull();
    expect(masRapida(() => reproducir(p, larga))).toBeLessThan(20);
  });
});
