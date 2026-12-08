/**
 * «Modo barbero»: modelo del juego, sin dibujo ni navegador (se prueba en lib/juego/modelo.test.ts).
 *
 * Una cabeza de maniquí de práctica, de frente, con mechones que nacen en el cuero cabelludo. El
 * pedido del día dice cómo debe quedar: largo de los lados (guarda de la máquina), largo de arriba
 * (tijera), si lleva línea a navaja y si lleva cera. Las coordenadas son de un lienzo de 300 x 400.
 */

export type Punto = { x: number; y: number };
export type Zona = "arriba" | "izquierda" | "derecha";
export type Herramienta = "maquina" | "tijera" | "navaja" | "cera";
export type Guarda = 1 | 2 | 3;

export type Mechon = {
  zona: Zona;
  raiz: Punto;
  /** Dirección de crecimiento, unitaria. */
  dir: Punto;
  largo: number;
  /** 0 a 1: cuánta cera tiene (lo para hacia arriba). */
  cera: number;
  /** Ligera variación propia para que el pelo no se vea peinado con regla. */
  giro: number;
};

export type Pedido = {
  id: string;
  nombre: string;
  guarda: Guarda;
  /** Largo de arriba al terminar. */
  arriba: number;
  linea: boolean;
  cera: boolean;
};

export type Estado = {
  pedido: Pedido;
  mechones: Mechon[];
  /** Puntos de la línea guía a navaja; `hecho` cuando la navaja pasó por ahí. */
  guia: (Punto & { hecho: boolean })[];
};

export const LIENZO = { ancho: 300, alto: 400 } as const;
export const CENTRO: Punto = { x: 150, y: 188 };
export const RADIO = 80;
export const LARGO_INICIAL = { arriba: 36, lados: 24 } as const;
export const LARGO_GUARDA: Record<Guarda, number> = { 1: 3, 2: 6, 3: 9 };
export const DURACION_S = 60;

export const PEDIDOS: readonly Pedido[] = [
  { id: "fade-alto", nombre: "Fade alto", guarda: 1, arriba: 16, linea: true, cera: true },
  { id: "clasico", nombre: "Clásico", guarda: 3, arriba: 22, linea: false, cera: true },
  { id: "taper", nombre: "Taper", guarda: 2, arriba: 14, linea: true, cera: false },
  { id: "cresta", nombre: "Cresta", guarda: 1, arriba: 28, linea: false, cera: true },
];

/** El mismo pedido para todos el mismo día (fecha de Colombia «YYYY-MM-DD»), para que el ranking sea parejo. */
export function pedidoDelDia(fecha: string): Pedido {
  const dias = Math.floor(Date.parse(`${fecha}T00:00:00Z`) / 86_400_000);
  return PEDIDOS[((dias % PEDIDOS.length) + PEDIDOS.length) % PEDIDOS.length] ?? PEDIDOS[0]!;
}

export function pedidoPorId(id: string): Pedido | undefined {
  return PEDIDOS.find((p) => p.id === id);
}

const grados = (g: number) => (g * Math.PI) / 180;
const unitario = (p: Punto): Punto => {
  const n = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / n, y: p.y / n };
};

/** Variación fija por mechón (sin azar: la misma cabeza para todos). */
function ruido(i: number): number {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

/** Cabeza nueva, con el pelo largo y parejo, y la línea guía si el pedido la lleva. */
export function nuevaCabeza(pedido: Pedido): Estado {
  const mechones: Mechon[] = [];
  let i = 0;
  // Dos anillos de raíces, el segundo corrido medio paso, para que el pelo se vea tupido.
  for (const [radio, desfase] of [
    [RADIO, 0],
    [RADIO - 7, 1.6],
  ] as const) {
    for (let g = -206 + desfase; g <= 26; g += 3.2) {
      const a = grados(g);
      const raiz = { x: CENTRO.x + Math.cos(a) * radio, y: CENTRO.y + Math.sin(a) * radio };
      const radial = { x: Math.cos(a), y: Math.sin(a) };
      const zona: Zona = g < -146 ? "izquierda" : g > -34 ? "derecha" : "arriba";
      // Arriba crece hacia afuera; a los lados cae un poco por su peso.
      const dir = zona === "arriba" ? unitario({ x: radial.x * 0.85, y: radial.y }) : unitario({ x: radial.x, y: radial.y + 0.9 });
      // El anillo de adentro arranca más largo arriba para que las puntas formen un solo contorno.
      const base = zona === "arriba" ? LARGO_INICIAL.arriba + (RADIO - radio) : LARGO_INICIAL.lados;
      mechones.push({ zona, raiz, dir, largo: base + ruido(i) * 5, cera: 0, giro: ruido(i + 101) });
      i++;
    }
  }
  return { pedido, mechones, guia: pedido.linea ? lineaGuia() : [] };
}

/** La raya a navaja: una curva corta en el lado derecho, sobre la sien. */
function lineaGuia(): (Punto & { hecho: boolean })[] {
  const puntos: (Punto & { hecho: boolean })[] = [];
  for (let k = 0; k <= 10; k++) {
    const g = -30 + k * 3.4;
    const a = grados(g);
    puntos.push({ x: CENTRO.x + Math.cos(a) * (RADIO - 2), y: CENTRO.y + Math.sin(a) * (RADIO - 2) - 6 + k * 0.4, hecho: false });
  }
  return puntos;
}

/** Punta del mechón (con la cera se para hacia arriba). */
export function punta(m: Mechon): Punto {
  const d = direccion(m);
  return { x: m.raiz.x + d.x * m.largo, y: m.raiz.y + d.y * m.largo };
}

export function direccion(m: Mechon): Punto {
  if (m.zona !== "arriba" || m.cera === 0) return m.dir;
  const parado = unitario({ x: m.dir.x * 0.5 + m.giro * 0.6, y: -1 });
  return unitario({ x: m.dir.x + (parado.x - m.dir.x) * m.cera, y: m.dir.y + (parado.y - m.dir.y) * m.cera });
}

/** Distancia de p al segmento a-b, y cuánto avanza su proyección desde a (en unidades de largo). */
function distanciaSegmento(p: Punto, a: Punto, b: Punto): { d: number; t: number } {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  const largo2 = ab.x * ab.x + ab.y * ab.y;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / largo2));
  const q = { x: a.x + ab.x * t, y: a.y + ab.y * t };
  return { d: Math.hypot(p.x - q.x, p.y - q.y), t: t * Math.sqrt(largo2) };
}

export type Corte = { mechon: number; antes: number; despues: number };

/**
 * Pasa la herramienta por el punto p. Devuelve los mechones que cortó (para soltar pelitos) y
 * cambia el estado en el sitio: el juego lo llama decenas de veces por segundo.
 */
export function pasar(e: Estado, herramienta: Herramienta, p: Punto, guarda: Guarda): Corte[] {
  const cortes: Corte[] = [];
  e.mechones.forEach((m, i) => {
    const fin = punta(m);
    const { d, t } = distanciaSegmento(p, m.raiz, fin);
    const antes = m.largo;
    if (herramienta === "maquina") {
      if (d < 13) m.largo = Math.min(m.largo, LARGO_GUARDA[guarda]);
    } else if (herramienta === "tijera") {
      // Corta donde pasa la punta de la tijera.
      if (d < 5 && t > 0.5 && t < m.largo) m.largo = Math.max(t, 1);
    } else if (herramienta === "navaja") {
      if (Math.hypot(p.x - m.raiz.x, p.y - m.raiz.y) < 6) m.largo = 0;
    } else if (herramienta === "cera") {
      if (m.zona === "arriba" && m.largo > 4 && d < 16) m.cera = Math.min(1, m.cera + 0.06);
    }
    if (m.largo < antes - 0.01) cortes.push({ mechon: i, antes, despues: m.largo });
  });
  if (herramienta === "navaja") {
    for (const g of e.guia) if (Math.hypot(p.x - g.x, p.y - g.y) < 7) g.hecho = true;
  }
  return cortes;
}

/**
 * Largo que pide el cliente para un mechón de arriba. Se mide desde el anillo de afuera: el de
 * adentro necesita lo que le falta para llegar al mismo contorno, así un solo tijeretazo los empareja.
 */
export function metaArriba(e: Estado, m: Mechon): number {
  return e.pedido.arriba + (RADIO - Math.hypot(m.raiz.x - CENTRO.x, m.raiz.y - CENTRO.y));
}

/** Dónde pasar la tijera arriba: las puntas que tendría el anillo de afuera con el largo pedido. */
export function contornoArriba(e: Estado): Punto[] {
  return e.mechones
    .filter((m) => m.zona === "arriba" && Math.hypot(m.raiz.x - CENTRO.x, m.raiz.y - CENTRO.y) > RADIO - 1)
    .map((m) => {
      const d = direccion(m);
      return { x: m.raiz.x + d.x * e.pedido.arriba, y: m.raiz.y + d.y * e.pedido.arriba };
    });
}

/** Un dedo no corta al milímetro: hasta 3 de diferencia cuenta como exacto. */
const cercania = (diferencia: number, tope: number) => Math.max(0, Math.min(1, 1 - (Math.abs(diferencia) - 3) / (tope - 3)));

/** Mechones de la línea guía: no cuentan para el largo de los lados cuando el pedido lleva línea. */
function enLaLinea(e: Estado, m: Mechon): boolean {
  return e.guia.some((g) => Math.hypot(g.x - m.raiz.x, g.y - m.raiz.y) < 7);
}

export type Desglose = {
  lados: number;
  arriba: number;
  linea: number;
  cera: number;
  tiempo: number;
  total: number;
  estrellas: 0 | 1 | 2 | 3;
};

/** Qué tan cerca está cada parte de lo pedido, de 0 a 1. */
export function avance(e: Estado): { lados: number; arriba: number; linea: number; cera: number } {
  const objetivoLados = LARGO_GUARDA[e.pedido.guarda];
  const lados = e.mechones.filter((m) => m.zona !== "arriba" && !(e.pedido.linea && enLaLinea(e, m)));
  const arriba = e.mechones.filter((m) => m.zona === "arriba");
  const promedio = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
  return {
    lados: promedio(lados.map((m) => Math.max(0, 1 - Math.abs(m.largo - objetivoLados) / 12))),
    arriba: promedio(arriba.map((m) => cercania(m.largo - metaArriba(e, m), 14))),
    linea: e.pedido.linea ? e.guia.filter((g) => g.hecho).length / Math.max(1, e.guia.length) : 1,
    cera: e.pedido.cera ? Math.min(1, promedio(arriba.map((m) => m.cera)) / 0.8) : 1,
  };
}

/**
 * Lo que vale cada parte. El corte reparte 900 entre lo que el pedido lleva (lados y arriba pesan
 * el doble que la línea o la cera), así el desglose siempre suma el total; el tiempo da hasta 100.
 */
export function maximos(p: Pedido): { lados: number; arriba: number; linea: number; cera: number; tiempo: number } {
  const pesos = { lados: 2, arriba: 2, linea: p.linea ? 1 : 0, cera: p.cera ? 1 : 0 };
  const unidad = 900 / (pesos.lados + pesos.arriba + pesos.linea + pesos.cera);
  return { lados: pesos.lados * unidad, arriba: pesos.arriba * unidad, linea: pesos.linea * unidad, cera: pesos.cera * unidad, tiempo: 100 };
}

/** Puntaje de 0 a 1000. El tiempo que sobra solo suma si el corte quedó bien. */
export function puntuar(e: Estado, segundosRestantes: number): Desglose {
  const a = avance(e);
  const max = maximos(e.pedido);
  const lados = Math.round(a.lados * max.lados);
  const arriba = Math.round(a.arriba * max.arriba);
  const linea = Math.round(a.linea * max.linea);
  const cera = Math.round(a.cera * max.cera);
  const calidad = (lados + arriba + linea + cera) / 900;
  const restantes = Math.max(0, Math.min(DURACION_S, segundosRestantes));
  const tiempo = calidad >= 0.75 ? Math.round((restantes / DURACION_S) * max.tiempo) : 0;
  const total = Math.min(1000, lados + arriba + linea + cera + tiempo);
  const estrellas = total >= 850 ? 3 : total >= 650 ? 2 : total >= 400 ? 1 : 0;
  return { lados, arriba, linea, cera, tiempo, total, estrellas };
}

/** Cuándo una parte ya se da por lista en la ficha del pedido. */
export const LISTO = 0.85;

const largoArriba = (p: Pedido) => (p.arriba <= 16 ? "corto" : p.arriba <= 22 ? "medio" : "largo");

/** El pedido del cliente como lista para ir tachando. */
export function requisitos(p: Pedido): { clave: "lados" | "arriba" | "linea" | "cera"; texto: string }[] {
  return [
    { clave: "lados" as const, texto: `Lados con máquina #${p.guarda}` },
    { clave: "arriba" as const, texto: `Arriba ${largoArriba(p)}, con tijera` },
    ...(p.linea ? [{ clave: "linea" as const, texto: "Línea a navaja" }] : []),
    ...(p.cera ? [{ clave: "cera" as const, texto: "Cera arriba" }] : []),
  ];
}
