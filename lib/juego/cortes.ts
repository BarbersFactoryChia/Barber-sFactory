/**
 * Los cortes del juego. Cada día sale uno de los 100 cortes del día (el mismo para todos, por la
 * fecha de Colombia), sin que nadie tenga que cambiar nada; cada mes, uno de los 12 cortes del mes,
 * más trabajados y de 90 segundos, que son los que cuentan para el ranking y el corte gratis.
 *
 * Los 100 cortes salen de combinar estilos de verdad (fade, taper, clásico, cresta, militar...)
 * con líneas a navaja, barba y cera, siempre de la misma forma (azar con semilla fija).
 */
import type { Altura, Arriba, Barba, Guarda, LargoArriba, Lados, Linea, Pedido } from "./modelo";

const par = (guarda: Guarda): Lados => ({ tipo: "parejo", guarda });
const deg = (abajo: Guarda, arriba: Guarda, altura: Altura): Lados => ({ tipo: "degradado", abajo, arriba, altura });
const tij = (largo: LargoArriba): Arriba => ({ tipo: "tijera", largo });
const maq = (guarda: Guarda): Arriba => ({ tipo: "maquina", guarda });

type Estilo = { nombre: string; lados: Lados; arriba: Arriba; cresta?: boolean };

const ESTILOS: readonly Estilo[] = [
  { nombre: "Fade bajo", lados: deg(1, 3, "bajo"), arriba: tij("medio") },
  { nombre: "Fade medio", lados: deg(1, 3, "medio"), arriba: tij("medio") },
  { nombre: "Fade alto", lados: deg(1, 3, "alto"), arriba: tij("corto") },
  { nombre: "Fade bajo en cero", lados: deg(0, 2, "bajo"), arriba: tij("largo") },
  { nombre: "Fade medio en cero", lados: deg(0, 2, "medio"), arriba: tij("medio") },
  { nombre: "Fade alto en cero", lados: deg(0, 3, "alto"), arriba: tij("corto") },
  { nombre: "Taper", lados: deg(1, 2, "bajo"), arriba: tij("medio") },
  { nombre: "Taper en cero", lados: deg(0, 1, "bajo"), arriba: tij("largo") },
  { nombre: "Crop", lados: deg(1, 2, "alto"), arriba: tij("corto") },
  { nombre: "Clásico", lados: par(3), arriba: tij("medio") },
  { nombre: "Clásico corto", lados: par(2), arriba: tij("corto") },
  { nombre: "Undercut", lados: par(1), arriba: tij("largo") },
  { nombre: "Undercut en cero", lados: par(0), arriba: tij("largo") },
  { nombre: "Militar", lados: deg(1, 3, "medio"), arriba: maq(3) },
  { nombre: "Militar en cero", lados: deg(0, 2, "alto"), arriba: maq(3) },
  { nombre: "Rapado", lados: par(2), arriba: maq(2) },
  { nombre: "Rapado bajito", lados: par(1), arriba: maq(1) },
  { nombre: "Cresta", lados: par(1), arriba: tij("largo"), cresta: true },
  { nombre: "Cresta corta", lados: par(2), arriba: tij("medio"), cresta: true },
  { nombre: "Mohicano", lados: par(0), arriba: tij("largo"), cresta: true },
  { nombre: "Cresta con fade", lados: deg(0, 2, "medio"), arriba: tij("largo"), cresta: true },
];

type Extra = { linea: Linea | null; barba: Barba | null; cera: boolean };

/** Azar con semilla (mulberry32): la lista sale igual en el navegador y en el servidor. */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function barajar<T>(xs: T[], r: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

/**
 * Las combinaciones de un estilo con a lo más dos agregados (línea, barba, cera), en un orden que
 * alterna cortes de 3 y de 4 cosas que hacer con alguno sencillo de 2, para que no todos los días
 * pesen igual.
 */
function extras(e: Estilo, r: () => number): Extra[] {
  const lado = (): Linea => (r() < 0.5 ? "derecha" : "izquierda");
  const guarda = (): Guarda => (r() < 0.5 ? 1 : 2);
  const lineas: (Linea | null)[] = [null, lado(), "ambas"];
  const barbas: (Barba | null)[] = [null, { tipo: "maquina", guarda: guarda() }, { tipo: "afeitada" }, { tipo: "candado", guarda: 2 }];
  const ceras = e.arriba.tipo === "tijera" ? [false, true] : [false];
  const todas: Extra[] = [];
  for (const linea of lineas)
    for (const barba of barbas)
      for (const cera of ceras) {
        const n = (linea ? 1 : 0) + (barba ? 1 : 0) + (cera ? 1 : 0);
        if (n <= 2) todas.push({ linea, barba, cera });
      }
  const cuantos = (x: Extra) => (x.linea ? 1 : 0) + (x.barba ? 1 : 0) + (x.cera ? 1 : 0);
  const grupos = [0, 1, 2].map((n) => barajar(todas.filter((x) => cuantos(x) === n), r));
  const orden: Extra[] = [];
  for (const n of [1, 2, 1, 0, 2, 1, 2]) {
    const x = grupos[n]!.shift();
    if (x) orden.push(x);
  }
  return orden;
}

function cortesDelDia(): Pedido[] {
  const r = azar(20261208);
  // Por turnos: un corte de cada estilo, luego otro de cada uno..., hasta completar 100.
  const porEstilo = ESTILOS.map((e) => ({ e, xs: extras(e, r) }));
  const elegidos: { e: Estilo; x: Extra }[] = [];
  for (let vuelta = 0; elegidos.length < 100; vuelta++) {
    for (const { e, xs } of porEstilo) {
      const x = xs[vuelta];
      if (x && elegidos.length < 100) elegidos.push({ e, x });
    }
  }
  return separarEstilos(barajar(elegidos, r)).map(({ e, x }, i) => ({
    id: `dia-${i + 1}`,
    nombre: e.nombre,
    numero: i + 1,
    lados: e.lados,
    arriba: e.arriba,
    cresta: e.cresta ?? false,
    linea: x.linea,
    cera: x.cera,
    barba: x.barba,
    duracion: 60,
  }));
}

/** Que el mismo estilo no salga dos días seguidos (tampoco del día 100 al 1). */
function separarEstilos<T extends { e: Estilo }>(xs: T[]): T[] {
  for (let i = 1; i < xs.length; i++) {
    const anterior = xs[i - 1]!.e;
    const siguiente = xs[(i + 1) % xs.length]!.e;
    if (xs[i]!.e !== anterior && !(i === xs.length - 1 && xs[i]!.e === xs[0]!.e)) continue;
    const j = xs.findIndex((x, k) => k > i && x.e !== anterior && x.e !== siguiente && xs[k - 1]!.e !== xs[i]!.e && xs[(k + 1) % xs.length]!.e !== xs[i]!.e);
    if (j > i) [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

export const CORTES_DIA: readonly Pedido[] = cortesDelDia();

/** Los cortes del mes: todo junto (degradado, línea, barba y casi siempre cera) y 90 segundos. */
const mes = (n: number, nombre: string, lados: Lados, arriba: Arriba, linea: Linea, barba: Barba, cera: boolean, cresta = false): Pedido => ({
  id: `mes-${n}`,
  nombre,
  numero: 0,
  lados,
  arriba,
  cresta,
  linea,
  cera,
  barba,
  duracion: 90,
});

export const CORTES_MES: readonly Pedido[] = [
  mes(1, "Fade en cero con diseño", deg(0, 3, "medio"), tij("medio"), "ambas", { tipo: "candado", guarda: 2 }, true),
  mes(2, "Cresta de campeón", deg(0, 2, "alto"), tij("largo"), "derecha", { tipo: "maquina", guarda: 1 }, true, true),
  mes(3, "Taper de gala", deg(0, 2, "bajo"), tij("largo"), "izquierda", { tipo: "afeitada" }, true),
  mes(4, "Undercut con candado", par(0), tij("largo"), "ambas", { tipo: "candado", guarda: 1 }, true),
  mes(5, "Fade alto completo", deg(1, 3, "alto"), tij("corto"), "ambas", { tipo: "maquina", guarda: 2 }, true),
  mes(6, "Mohicano de calle", par(0), tij("largo"), "ambas", { tipo: "afeitada" }, true, true),
  mes(7, "Undercut con barba", par(1), tij("largo"), "derecha", { tipo: "maquina", guarda: 3 }, true),
  mes(8, "Crop con candado", deg(0, 2, "alto"), tij("corto"), "izquierda", { tipo: "candado", guarda: 2 }, true),
  mes(9, "Fade medio de estreno", deg(0, 3, "medio"), tij("largo"), "derecha", { tipo: "afeitada" }, true),
  mes(10, "Cresta con candado", deg(1, 3, "medio"), tij("medio"), "izquierda", { tipo: "candado", guarda: 1 }, true, true),
  mes(11, "Clásico de domingo", deg(1, 3, "bajo"), tij("medio"), "ambas", { tipo: "maquina", guarda: 1 }, true),
  mes(12, "Fade navideño", deg(0, 2, "medio"), tij("medio"), "ambas", { tipo: "candado", guarda: 2 }, true),
];

/** El mismo corte para todos el mismo día (fecha de Colombia «YYYY-MM-DD»); cambia solo cada día. */
export function pedidoDelDia(fecha: string): Pedido {
  const dias = Math.floor(Date.parse(`${fecha.slice(0, 10)}T00:00:00Z`) / 86_400_000);
  const n = CORTES_DIA.length;
  return CORTES_DIA[(((Number.isFinite(dias) ? dias : 0) % n) + n) % n]!;
}

/** El corte del mes (fecha «YYYY-MM-…»): el que cuenta para el ranking y el corte gratis. */
export function pedidoDelMes(fecha: string): Pedido {
  const anio = Number(fecha.slice(0, 4));
  const mesDelAnio = Number(fecha.slice(5, 7));
  // Diciembre de 2026, el mes en que arrancó el concurso, trae el corte navideño.
  const indice = Number.isFinite(anio) && Number.isFinite(mesDelAnio) ? anio * 12 + mesDelAnio - 1 : 0;
  return CORTES_MES[((indice % 12) + 12) % 12]!;
}

export function pedidoPorId(id: string): Pedido | undefined {
  return CORTES_DIA.find((p) => p.id === id) ?? CORTES_MES.find((p) => p.id === id);
}
