/**
 * «Modo barbero»: modelo del juego, sin dibujo ni navegador (se prueba en lib/juego/modelo.test.ts).
 * El servidor usa este mismo modelo para repetir la jugada del corte del mes y sacar el puntaje él
 * mismo (lib/juego/jugada.ts), así que todo aquí es determinista: nada de azar ni de reloj.
 *
 * Una cabeza de maniquí de práctica, de frente, con mechones que nacen en el cuero cabelludo y, si el
 * pedido la lleva, en la barba. El pedido dice cómo debe quedar cada parte: los lados (parejos o en
 * degradado), lo de arriba (con tijera o con máquina, toda la cabeza o solo la cresta), líneas a
 * navaja, cera y barba. Las coordenadas son de un lienzo de 300 x 400.
 */

export type Punto = { x: number; y: number };
export type Zona = "arriba" | "izquierda" | "derecha" | "barba";
/** Qué parte del pedido cuenta cada mechón. Los costados de una cresta cuentan como lados. */
export type Parte = "lados" | "arriba" | "barba";
export type Herramienta = "maquina" | "tijera" | "navaja" | "cera";
export type Guarda = 0 | 1 | 2 | 3;
export type Altura = "bajo" | "medio" | "alto";
export type LargoArriba = "corto" | "medio" | "largo";

export type Lados = { tipo: "parejo"; guarda: Guarda } | { tipo: "degradado"; abajo: Guarda; arriba: Guarda; altura: Altura };
export type Arriba = { tipo: "tijera"; largo: LargoArriba } | { tipo: "maquina"; guarda: Guarda };
/** Lado de la línea a navaja visto de frente, como la ve quien juega. */
export type Linea = "derecha" | "izquierda" | "ambas";
export type Barba = { tipo: "maquina"; guarda: Guarda } | { tipo: "afeitada" } | { tipo: "candado"; guarda: Guarda };

export type Pedido = {
  id: string;
  nombre: string;
  /** Del 1 al 100 en los cortes del día; 0 en el corte del mes. */
  numero: number;
  lados: Lados;
  arriba: Arriba;
  /** Solo se deja largo el centro de arriba; los costados de la cresta van como los lados. */
  cresta: boolean;
  linea: Linea | null;
  cera: boolean;
  barba: Barba | null;
  /** Segundos de la partida. */
  duracion: number;
};

export type Mechon = {
  zona: Zona;
  parte: Parte;
  raiz: Punto;
  /** Dirección de crecimiento, unitaria. */
  dir: Punto;
  largo: number;
  /** 0 a 1: cuánta cera tiene (lo para hacia arriba). */
  cera: number;
  /** Ligera variación propia para que el pelo no se vea peinado con regla. */
  giro: number;
  /** Largo pedido: entre min y max está perfecto (el degradado y los bordes de la cresta aceptan un rango). */
  min: number;
  max: number;
  /** Cómo se mide: la tijera perdona el pulso del dedo; la máquina deja el largo exacto; la navaja, a ras. */
  medida: "tijera" | "maquina" | "navaja";
  /** Nace sobre una línea a navaja: la línea manda y no cuenta para el largo de su parte. */
  enLinea: boolean;
};

export type PuntoGuia = Punto & { hecho: boolean };

export type Estado = {
  pedido: Pedido;
  mechones: Mechon[];
  /** Líneas a navaja: cada una es una curva de puntos; `hecho` cuando la navaja pasó por ahí. */
  lineas: PuntoGuia[][];
};

export const LIENZO = { ancho: 300, alto: 400 } as const;
export const CENTRO: Punto = { x: 150, y: 188 };
export const RADIO = 80;
/** Óvalo de la cara: la barba nace en su borde de abajo. */
export const CARA = { x: 150, y: 206, rx: 71, ry: 90 } as const;
export const LARGO_INICIAL = { arriba: 36, lados: 24, barba: 13 } as const;
export const LARGO_GUARDA: Record<Guarda, number> = { 0: 1, 1: 3, 2: 6, 3: 9 };
export const GUARDAS: readonly Guarda[] = [0, 1, 2, 3];
export const LARGO_ARRIBA: Record<LargoArriba, number> = { corto: 14, medio: 20, largo: 27 };
/** Altura (y) donde el degradado pasa de la guarda de abajo a la de arriba. */
export const ALTURA_DEGRADADO: Record<Altura, number> = { bajo: 208, medio: 188, alto: 167 };
/** Alrededor de la altura del degradado se acepta cualquier largo entre las dos guardas. */
const MEDIA_BANDA = 9;
/** Media cresta, en grados a cada lado de la coronilla, y el borde que acepta los dos largos. */
export const CRESTA = 26;
const BORDE_CRESTA = 6;
/** El candado: barba solo en el mentón, entre estos ángulos del óvalo de la cara. */
export const CANDADO = { desde: 62, hasta: 118 } as const;
const BORDE_CANDADO = 5;

/** Radio de cada herramienta alrededor del dedo. */
export const ALCANCE: Record<Herramienta, number> = { maquina: 13, tijera: 5, navaja: 6, cera: 16 };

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

/** La guarda de arriba de los lados: la que también llevan los costados de una cresta. */
export function guardaAlta(l: Lados): Guarda {
  return l.tipo === "parejo" ? l.guarda : l.arriba;
}

/** Rango de largo pedido para un mechón de los lados según su altura. */
function metaLados(p: Pedido, y: number): [number, number] {
  const l = p.lados;
  if (l.tipo === "parejo") return [LARGO_GUARDA[l.guarda], LARGO_GUARDA[l.guarda]];
  const abajo = LARGO_GUARDA[l.abajo];
  const arriba = LARGO_GUARDA[l.arriba];
  const corte = ALTURA_DEGRADADO[l.altura];
  if (y > corte + MEDIA_BANDA) return [abajo, abajo];
  if (y < corte - MEDIA_BANDA) return [arriba, arriba];
  return [Math.min(abajo, arriba), Math.max(abajo, arriba)];
}

/** Cabeza nueva, con el pelo largo y parejo, la barba si el pedido la lleva y sus líneas guía. */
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
      const m: Mechon = { zona, parte: "lados", raiz, dir, largo: base + ruido(i) * 5, cera: 0, giro: ruido(i + 101), min: 0, max: 0, medida: "maquina", enLinea: false };
      metaCabeza(pedido, m, g, radio);
      mechones.push(m);
      i++;
    }
  }
  if (pedido.barba) {
    // La barba nace en el borde de la mandíbula, en dos anillos, y cae hacia abajo y afuera.
    for (const [dx, dy, desfase] of [
      [0, 0, 0],
      [7, 8, 2],
    ] as const) {
      for (let t = 28 + desfase; t <= 152; t += 4) {
        const a = grados(t);
        const raiz = { x: CARA.x + Math.cos(a) * (CARA.rx - dx), y: CARA.y + Math.sin(a) * (CARA.ry - dy) };
        const dir = unitario({ x: Math.cos(a) * 0.55, y: Math.sin(a) + 0.25 });
        const m: Mechon = {
          zona: "barba",
          parte: "barba",
          raiz,
          dir,
          largo: LARGO_INICIAL.barba + ruido(i) * 3,
          cera: 0,
          giro: ruido(i + 101),
          min: 0,
          max: 0,
          medida: "maquina",
          enLinea: false,
        };
        metaBarba(pedido.barba, m, t);
        mechones.push(m);
        i++;
      }
    }
  }
  const lineas = lineasGuia(pedido.linea);
  for (const m of mechones) m.enLinea = lineas.some((l) => l.some((g) => Math.hypot(g.x - m.raiz.x, g.y - m.raiz.y) < 7));
  return { pedido, mechones, lineas };
}

function metaCabeza(p: Pedido, m: Mechon, g: number, radio: number) {
  const alto = LARGO_GUARDA[guardaAlta(p.lados)];
  if (m.zona !== "arriba") {
    [m.min, m.max] = metaLados(p, m.raiz.y);
    return;
  }
  const lejos = Math.abs(g + 90);
  const largoArriba = p.arriba.tipo === "tijera" ? LARGO_ARRIBA[p.arriba.largo] + (RADIO - radio) : LARGO_GUARDA[p.arriba.guarda];
  if (p.cresta && lejos > CRESTA + BORDE_CRESTA) {
    m.min = m.max = alto;
    return;
  }
  if (p.cresta && lejos > CRESTA - BORDE_CRESTA) {
    m.min = Math.min(alto, largoArriba);
    m.max = Math.max(alto, largoArriba) + 3;
    return;
  }
  m.parte = "arriba";
  m.min = m.max = largoArriba;
  m.medida = p.arriba.tipo === "tijera" ? "tijera" : "maquina";
}

function metaBarba(b: Barba, m: Mechon, t: number) {
  if (b.tipo === "maquina") {
    m.min = m.max = LARGO_GUARDA[b.guarda];
    return;
  }
  const enMenton = b.tipo === "candado" && t >= CANDADO.desde && t <= CANDADO.hasta;
  const enBorde = b.tipo === "candado" && t >= CANDADO.desde - BORDE_CANDADO && t <= CANDADO.hasta + BORDE_CANDADO;
  if (b.tipo === "candado" && enMenton) {
    m.min = m.max = LARGO_GUARDA[b.guarda];
  } else if (b.tipo === "candado" && enBorde) {
    m.min = 0;
    m.max = LARGO_GUARDA[b.guarda];
  } else {
    m.min = 0;
    m.max = 0.3;
    m.medida = "navaja";
  }
}

/** La raya a navaja: una curva corta sobre la sien, a la derecha, a la izquierda o a los dos lados. */
function lineasGuia(linea: Linea | null): PuntoGuia[][] {
  if (!linea) return [];
  const derecha: PuntoGuia[] = [];
  for (let k = 0; k <= 10; k++) {
    const a = grados(-30 + k * 3.4);
    derecha.push({ x: CENTRO.x + Math.cos(a) * (RADIO - 2), y: CENTRO.y + Math.sin(a) * (RADIO - 2) - 6 + k * 0.4, hecho: false });
  }
  const espejo = derecha.map((p) => ({ x: 2 * CENTRO.x - p.x, y: p.y, hecho: false }));
  return linea === "derecha" ? [derecha] : linea === "izquierda" ? [espejo] : [derecha, espejo];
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

export type Corte = { mechon: number; antes: number; despues: number };

/**
 * Pasa la herramienta por el punto p. Devuelve los mechones que cortó (para soltar pelitos) y
 * cambia el estado en el sitio.
 */
export function pasar(e: Estado, herramienta: Herramienta, p: Punto, guarda: Guarda): Corte[] {
  const cortes: Corte[] = [];
  aplicar(e, herramienta, p.x, p.y, guarda, cortes);
  return cortes;
}

/**
 * Cuadrícula de mechones para no revisar los 209 en cada punto del dedo: cada mechón queda anotado
 * en las celdas que toca su segmento (de la raíz a la punta) más el alcance más grande. Como un
 * mechón solo se acorta o se para con cera, al cambiar se vuelve a anotar si su caja se sale de la
 * que tenía. Se arma la primera vez que se corta esa cabeza y vive mientras viva la cabeza.
 */
const CELDA = 16;
const MARGEN = Math.max(...Object.values(ALCANCE));
const COLUMNAS = Math.ceil(LIENZO.ancho / CELDA);
const FILAS = Math.ceil(LIENZO.alto / CELDA);
type Cuadricula = { celdas: number[][]; cajas: Int16Array };
const cuadriculas = new WeakMap<Estado, Cuadricula>();

// Dirección del último mechón orientado (sin crear objetos en el camino caliente).
let UX = 0;
let UY = 0;
/** La misma dirección de direccion(), en UX y UY. */
function orientar(m: Mechon): void {
  UX = m.dir.x;
  UY = m.dir.y;
  if (m.zona !== "arriba" || m.cera === 0) return;
  let ax = UX * 0.5 + m.giro * 0.6;
  let ay = -1;
  let n = Math.hypot(ax, ay) || 1;
  ax /= n;
  ay /= n;
  const vx = UX + (ax - UX) * m.cera;
  const vy = UY + (ay - UY) * m.cera;
  n = Math.hypot(vx, vy) || 1;
  UX = vx / n;
  UY = vy / n;
}

const columna = (x: number) => Math.min(COLUMNAS - 1, Math.max(0, Math.floor(x / CELDA)));
const fila = (y: number) => Math.min(FILAS - 1, Math.max(0, Math.floor(y / CELDA)));

/**
 * Anota el mechón i en las celdas de su caja. Con `yaAnotado`, si la caja nueva cabe en la que ya
 * tenía (se acortó o la cera lo movió poco) no hace nada: sobrar celdas no cambia el resultado y
 * volver a anotar cuesta más que revisarlo de más.
 */
function anotar(c: Cuadricula, mechones: Mechon[], i: number, yaAnotado = false): void {
  const m = mechones[i]!;
  orientar(m);
  const tx = m.raiz.x + UX * m.largo;
  const ty = m.raiz.y + UY * m.largo;
  const c0 = columna(Math.min(m.raiz.x, tx) - MARGEN);
  const c1 = columna(Math.max(m.raiz.x, tx) + MARGEN);
  const f0 = fila(Math.min(m.raiz.y, ty) - MARGEN);
  const f1 = fila(Math.max(m.raiz.y, ty) + MARGEN);
  const b = i * 4;
  if (yaAnotado) {
    if (c0 >= c.cajas[b]! && f0 >= c.cajas[b + 1]! && c1 <= c.cajas[b + 2]! && f1 <= c.cajas[b + 3]!) return;
    borrar(c, i);
  }
  c.cajas[b] = c0;
  c.cajas[b + 1] = f0;
  c.cajas[b + 2] = c1;
  c.cajas[b + 3] = f1;
  for (let f = f0; f <= f1; f++) for (let k = c0; k <= c1; k++) c.celdas[f * COLUMNAS + k]!.push(i);
}

function borrar(c: Cuadricula, i: number): void {
  const b = i * 4;
  const c1 = c.cajas[b + 2]!;
  const f1 = c.cajas[b + 3]!;
  for (let f = c.cajas[b + 1]!; f <= f1; f++) {
    for (let k = c.cajas[b]!; k <= c1; k++) {
      const lista = c.celdas[f * COLUMNAS + k]!;
      const j = lista.indexOf(i);
      if (j >= 0) {
        lista[j] = lista[lista.length - 1]!;
        lista.pop();
      }
    }
  }
}

function cuadricula(e: Estado): Cuadricula {
  let c = cuadriculas.get(e);
  if (!c) {
    c = { celdas: Array.from({ length: COLUMNAS * FILAS }, () => []), cajas: new Int16Array(e.mechones.length * 4) };
    for (let i = 0; i < e.mechones.length; i++) anotar(c, e.mechones, i);
    cuadriculas.set(e, c);
  }
  return c;
}

/**
 * El corazón del juego: el navegador lo llama decenas de veces por segundo y el servidor miles de
 * veces al repetir una jugada, con 10 ms de CPU en todo el pedido. Por eso solo revisa los mechones
 * de la celda donde está el dedo y trabaja con números sueltos, sin crear objetos por mechón.
 * `cortes` es null cuando no hace falta saber qué se cortó (al repetir la jugada).
 */
function aplicar(e: Estado, herramienta: Herramienta, px: number, py: number, guarda: Guarda, cortes: Corte[] | null): void {
  const alcance = ALCANCE[herramienta];
  const alcance2 = alcance * alcance;
  const tope = LARGO_GUARDA[guarda];
  const mechones = e.mechones;
  const c = cuadricula(e);
  const lista = c.celdas[fila(py) * COLUMNAS + columna(px)]!;
  let cambiados: number[] | null = null;
  for (let k = 0; k < lista.length; k++) {
    const i = lista[k]!;
    const m = mechones[i]!;
    // Lo que esta herramienta ya no puede cambiar se descarta sin hacer cuentas.
    if (herramienta === "maquina" ? m.largo <= tope : herramienta === "cera" ? m.cera >= 1 || m.zona !== "arriba" || m.largo <= 4 : herramienta === "navaja" && m.largo === 0) continue;
    const dx = px - m.raiz.x;
    const dy = py - m.raiz.y;
    if (herramienta === "navaja") {
      if (dx > alcance || dx < -alcance || dy > alcance || dy < -alcance) continue;
      if (dx * dx + dy * dy < alcance2) {
        cortes?.push({ mechon: i, antes: m.largo, despues: 0 });
        m.largo = 0;
        (cambiados ??= []).push(i);
      }
      continue;
    }
    const largo = m.largo;
    const lejos = largo + alcance;
    if (dx > lejos || dx < -lejos || dy > lejos || dy < -lejos) continue;
    orientar(m);
    // Distancia del punto al mechón (segmento de la raíz a la punta) y hasta dónde llega a lo largo.
    let t = dx * UX + dy * UY;
    if (t < 0) t = 0;
    else if (t > largo) t = largo;
    const qx = dx - UX * t;
    const qy = dy - UY * t;
    if (qx * qx + qy * qy >= alcance2) continue;
    const cera = m.cera;
    if (herramienta === "maquina") {
      m.largo = tope;
    } else if (herramienta === "tijera") {
      // Corta donde pasa la punta de la tijera.
      if (t > 0.5 && t < largo) m.largo = Math.max(t, 1);
    } else {
      m.cera = Math.min(1, cera + 0.06);
    }
    if (m.largo !== largo || m.cera !== cera) (cambiados ??= []).push(i);
    if (cortes && m.largo < largo - 0.01) cortes.push({ mechon: i, antes: largo, despues: m.largo });
  }
  // La lista de la celda no se toca mientras se recorre: los cambiados se anotan de nuevo al final.
  if (cambiados) {
    for (const i of cambiados) anotar(c, mechones, i, true);
  }
  if (herramienta === "navaja") {
    for (const linea of e.lineas) {
      for (const g of linea) {
        const gx = px - g.x;
        const gy = py - g.y;
        if (gx * gx + gy * gy < 49) g.hecho = true;
      }
    }
  }
}

/** Paso entre un punto y otro de un trazo: el dedo no se salta mechones aunque vaya rápido. */
export const PASO_TRAZO = 3;

/**
 * Pasa la herramienta de un punto a otro en pasos cortos, como un trazo del dedo. Con `juntar` en
 * false no arma la lista de cortes (el servidor no la necesita).
 */
export function tramo(e: Estado, herramienta: Herramienta, guarda: Guarda, desde: Punto, hasta: Punto, juntar = true): Corte[] {
  const ancho = hasta.x - desde.x;
  const alto = hasta.y - desde.y;
  const pasos = Math.max(1, Math.ceil(Math.hypot(ancho, alto) / PASO_TRAZO));
  const cortes: Corte[] | null = juntar ? [] : null;
  for (let i = 1; i <= pasos; i++) aplicar(e, herramienta, desde.x + (ancho * i) / pasos, desde.y + (alto * i) / pasos, guarda, cortes);
  return cortes ?? [];
}

/** Dónde pasar la tijera arriba: las puntas que tendría el anillo de afuera con el largo pedido. */
export function contornoArriba(e: Estado): Punto[] {
  if (e.pedido.arriba.tipo !== "tijera") return [];
  const largo = LARGO_ARRIBA[e.pedido.arriba.largo];
  return e.mechones
    .filter((m) => m.zona === "arriba" && Math.hypot(m.raiz.x - CENTRO.x, m.raiz.y - CENTRO.y) > RADIO - 1)
    .filter((m) => !e.pedido.cresta || Math.abs(Math.atan2(m.raiz.y - CENTRO.y, m.raiz.x - CENTRO.x) * (180 / Math.PI) + 90) <= CRESTA)
    .map((m) => {
      const d = direccion(m);
      return { x: m.raiz.x + d.x * largo, y: m.raiz.y + d.y * largo };
    });
}

/** Qué tan cerca está un mechón de lo pedido, de 0 a 1. */
export function cercania(m: Mechon): number {
  const dif = m.largo < m.min ? m.min - m.largo : m.largo > m.max ? m.largo - m.max : 0;
  // Un dedo no corta al milímetro: con tijera, hasta 3 de diferencia cuenta como exacto.
  if (m.medida === "tijera") return Math.max(0, Math.min(1, 1 - (dif - 3) / 11));
  if (m.medida === "navaja") return Math.max(0, 1 - dif / 5);
  return Math.max(0, 1 - dif / (m.parte === "barba" ? 8 : 12));
}

export type Clave = "lados" | "arriba" | "linea" | "cera" | "barba";
export type Avance = Record<Clave, number>;

export type Desglose = Avance & {
  tiempo: number;
  total: number;
  estrellas: 0 | 1 | 2 | 3;
};

const promedio = (xs: number[]) => (xs.length === 0 ? 1 : xs.reduce((a, b) => a + b, 0) / xs.length);

/** Qué tan cerca está cada parte de lo pedido, de 0 a 1 (1 si el pedido no la lleva). */
export function avance(e: Estado): Avance {
  const lados: number[] = [];
  const arriba: number[] = [];
  const barba: number[] = [];
  const cera: number[] = [];
  for (const m of e.mechones) {
    if (m.enLinea) continue;
    if (m.parte === "lados") {
      lados.push(cercania(m));
    } else if (m.parte === "arriba") {
      arriba.push(cercania(m));
      cera.push(m.cera);
    } else {
      barba.push(cercania(m));
    }
  }
  const puntos = e.lineas.flat();
  return {
    lados: promedio(lados),
    arriba: promedio(arriba),
    linea: puntos.length === 0 ? 1 : puntos.filter((g) => g.hecho).length / puntos.length,
    cera: e.pedido.cera ? Math.min(1, promedio(cera) / 0.8) : 1,
    barba: promedio(barba),
  };
}

/**
 * Lo que vale cada parte. El corte reparte 900 entre lo que el pedido lleva (lados y arriba pesan
 * el doble que la línea o la cera; la barba, uno y medio), así el desglose siempre suma el total;
 * el tiempo da hasta 100.
 */
export function maximos(p: Pedido): Record<Clave | "tiempo", number> {
  const pesos = { lados: 2, arriba: 2, linea: p.linea ? 1 : 0, cera: p.cera ? 1 : 0, barba: p.barba ? 1.5 : 0 };
  const unidad = 900 / (pesos.lados + pesos.arriba + pesos.linea + pesos.cera + pesos.barba);
  return {
    lados: pesos.lados * unidad,
    arriba: pesos.arriba * unidad,
    linea: pesos.linea * unidad,
    cera: pesos.cera * unidad,
    barba: pesos.barba * unidad,
    tiempo: 100,
  };
}

/**
 * Redondea cada parte sin que el desglose deje de sumar el total redondeado: los puntos que se
 * pierden al quitar decimales van a las partes con más decimales.
 */
function repartir(valores: number[]): number[] {
  const total = Math.round(valores.reduce((a, b) => a + b, 0));
  const enteros = valores.map(Math.floor);
  let falta = total - enteros.reduce((a, b) => a + b, 0);
  const orden = valores.map((v, i) => ({ i, resto: v - Math.floor(v) })).sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of orden) {
    if (falta <= 0) break;
    enteros[i]!++;
    falta--;
  }
  return enteros;
}

/** Puntaje de 0 a 1000. El tiempo que sobra solo suma si el corte quedó bien. */
export function puntuar(e: Estado, segundosRestantes: number): Desglose {
  const a = avance(e);
  const max = maximos(e.pedido);
  const claves = ["lados", "arriba", "linea", "cera", "barba"] as const;
  const [lados = 0, arriba = 0, linea = 0, cera = 0, barba = 0] = repartir(claves.map((c) => a[c] * max[c]));
  const corte = lados + arriba + linea + cera + barba;
  const restantes = Math.max(0, Math.min(e.pedido.duracion, segundosRestantes));
  const tiempo = corte / 900 >= 0.75 ? Math.round((restantes / e.pedido.duracion) * max.tiempo) : 0;
  const total = Math.min(1000, corte + tiempo);
  const estrellas = total >= 850 ? 3 : total >= 650 ? 2 : total >= 400 ? 1 : 0;
  return { lados, arriba, linea, cera, barba, tiempo, total, estrellas };
}

/** Cuándo una parte ya se da por lista en la ficha del pedido. */
export const LISTO = 0.85;

/** Cómo debe quedar la cabeza: para la foto de referencia («así lo quiere») y las pruebas. */
export function cabezaTerminada(pedido: Pedido): Estado {
  const e = nuevaCabeza(pedido);
  const l = pedido.lados;
  for (const m of e.mechones) {
    if (m.min === m.max) m.largo = m.min;
    else if (m.parte === "lados" && m.zona !== "arriba" && l.tipo === "degradado") {
      // En la banda del degradado el largo sube poco a poco, como se ve en una cabeza de verdad.
      const corte = ALTURA_DEGRADADO[l.altura];
      const t = Math.max(0, Math.min(1, (corte + MEDIA_BANDA - m.raiz.y) / (2 * MEDIA_BANDA)));
      m.largo = LARGO_GUARDA[l.abajo] + (LARGO_GUARDA[l.arriba] - LARGO_GUARDA[l.abajo]) * t;
    } else {
      m.largo = (m.min + m.max) / 2;
    }
    if (pedido.cera && m.parte === "arriba") m.cera = 0.9;
  }
  for (const linea of e.lineas) for (const g of linea) g.hecho = true;
  for (const m of e.mechones) if (m.enLinea) m.largo = 0;
  return e;
}

const ALTURA_TEXTO: Record<Altura, string> = { bajo: "bajo", medio: "medio", alto: "alto" };
const CRESTA_TEXTO: Record<LargoArriba, string> = { corto: "corta", medio: "media", largo: "larga" };

/** El pedido del cliente como lista para ir tachando. */
export function requisitos(p: Pedido): { clave: Clave; texto: string }[] {
  const lados =
    p.lados.tipo === "parejo"
      ? `Lados con máquina #${p.lados.guarda}`
      : `Degradado ${ALTURA_TEXTO[p.lados.altura]} del #${p.lados.abajo} al #${p.lados.arriba}`;
  const arriba =
    p.arriba.tipo === "maquina"
      ? `Arriba con máquina #${p.arriba.guarda}`
      : p.cresta
        ? `Cresta ${CRESTA_TEXTO[p.arriba.largo]}, con tijera`
        : `Arriba ${p.arriba.largo}, con tijera`;
  const linea = p.linea === "ambas" ? "Líneas a navaja a los dos lados" : p.linea ? `Línea a navaja a la ${p.linea}` : null;
  const barba = !p.barba
    ? null
    : p.barba.tipo === "maquina"
      ? `Barba con máquina #${p.barba.guarda}`
      : p.barba.tipo === "afeitada"
        ? "Barba afeitada a navaja"
        : `Candado #${p.barba.guarda}, lo demás a navaja`;
  return [
    { clave: "lados" as const, texto: p.cresta ? `${lados} hasta la cresta` : lados },
    { clave: "arriba" as const, texto: arriba },
    ...(linea ? [{ clave: "linea" as const, texto: linea }] : []),
    ...(p.cera ? [{ clave: "cera" as const, texto: p.cresta ? "Cera en la cresta" : "Cera arriba" }] : []),
    ...(barba ? [{ clave: "barba" as const, texto: barba }] : []),
  ];
}
