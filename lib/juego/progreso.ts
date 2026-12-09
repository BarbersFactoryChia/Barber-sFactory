/**
 * Lo que cada quien lleva en el corte del día, guardado solo en su celular (localStorage): su
 * mejor puntaje en cada corte, los días que ha jugado (para la racha) y cuántos de los 100 cortes
 * ya sacó con tres estrellas. No sale del navegador ni lleva datos personales.
 */
const CLAVE = "modo-barbero:v1";
const TRES_ESTRELLAS = 850;

type Guardado = { mejores: Record<string, number>; dias: string[] };

export type Progreso = {
  /** Mejor puntaje en este corte (incluida la partida de ahora). */
  mejor: number;
  /** La partida de ahora es su mejor puntaje en este corte (y no es la primera). */
  record: boolean;
  /** Es la primera vez que juega este corte. */
  primera: boolean;
  /** Días seguidos jugando, contando hoy. */
  racha: number;
  /** Cortes distintos sacados con tres estrellas. */
  coleccion: number;
};

function leer(): Guardado {
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Partial<Guardado> | null;
    const mejores = crudo && typeof crudo.mejores === "object" && crudo.mejores ? crudo.mejores : {};
    const dias = Array.isArray(crudo?.dias) ? crudo.dias.filter((d): d is string => typeof d === "string") : [];
    return { mejores, dias };
  } catch {
    return { mejores: {}, dias: [] };
  }
}

const diaAnterior = (fecha: string) => new Date(Date.parse(`${fecha}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

function resumen(g: Guardado, hoy: string, pedido: string | null): Omit<Progreso, "record" | "primera"> {
  const jugados = new Set(g.dias);
  let racha = 0;
  for (let d = hoy; jugados.has(d); d = diaAnterior(d)) racha++;
  const coleccion = Object.entries(g.mejores).filter(([id, p]) => id.startsWith("dia-") && p >= TRES_ESTRELLAS).length;
  return { mejor: pedido ? (g.mejores[pedido] ?? 0) : 0, racha, coleccion };
}

/** Lo que lleva hasta ahora (para mostrarlo antes de jugar). */
export function progresoGuardado(hoy: string): Omit<Progreso, "mejor" | "record" | "primera"> & { jugoHoy: boolean } {
  const g = leer();
  const r = resumen(g, hoy, null);
  return { racha: r.racha, coleccion: r.coleccion, jugoHoy: g.dias.includes(hoy) };
}

/** Guarda una partida del corte del día y devuelve cómo va. */
export function guardarPartida(hoy: string, pedido: string, total: number): Progreso {
  const g = leer();
  const antes = g.mejores[pedido];
  if (antes === undefined || total > antes) g.mejores[pedido] = total;
  if (!g.dias.includes(hoy)) g.dias = [...g.dias, hoy].sort().slice(-120);
  try {
    localStorage.setItem(CLAVE, JSON.stringify(g));
  } catch {
    // Sin almacenamiento (modo privado lleno): la partida igual cuenta en pantalla.
  }
  return { ...resumen(g, hoy, pedido), record: antes !== undefined && total > antes, primera: antes === undefined };
}
