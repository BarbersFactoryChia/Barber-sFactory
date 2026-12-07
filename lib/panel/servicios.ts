/**
 * Servicios y temporadas en el panel: leer lo que se escribe en los formularios y armar lo que se
 * envía a la base. Funciones puras, sin datos de la base.
 *
 * Por barbero y por temporada, un precio o una duración en null significa «el general»: el campo
 * muestra el general mientras no se toque, y si se escribe el mismo valor la base lo guarda como
 * el general.
 */
import { aPesos } from "@/lib/dinero";
import type { CatalogoPanel, ServicioPanel, TemporadaPanel } from "./tipos";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

/** "35.000": como se muestra un precio en un campo para editarlo. */
export function pesosEnCampo(valor: number): string {
  return valor.toLocaleString("es-CO", { maximumFractionDigits: 0 });
}

/** Minutos de 5 a 480, de 5 en 5; null si no lo son. */
export function aMinutos(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= 5 && n <= 480 && n % 5 === 0 ? n : null;
}

/** Precio de 0 a 100 millones de pesos; null si no lo es. */
export function aPrecio(texto: string): number | null {
  const n = aPesos(texto);
  return n !== null && n <= 100_000_000 ? n : null;
}

function corta(fecha: string, conAnio: boolean): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${d} ${MESES[m! - 1]}${conAnio ? ` ${a}` : ""}`;
}

/** "1 dic – 31 dic 2026" o "28 dic 2026 – 6 ene 2027". */
export function textoRango(desde: string, hasta: string): string {
  const mismoAnio = desde.slice(0, 4) === hasta.slice(0, 4);
  return `${corta(desde, !mismoAnio)} – ${corta(hasta, true)}`;
}

export function estadoTemporada(t: Pick<TemporadaPanel, "desde" | "hasta">, hoy: string): "En curso" | "Próxima" | "Terminó" {
  if (t.hasta < hoy) return "Terminó";
  if (t.desde > hoy) return "Próxima";
  return "En curso";
}

// --- Formulario de un servicio ----------------------------------------------

/** Lo de cada barbero: precio y duración en texto, o null mientras siga el general. */
export type FilaBarbero = { barberoId: string; nombre: string; hace: boolean; precio: string | null; duracion: string | null };

export type FormServicio = {
  id: string | null;
  nombre: string;
  descripcion: string;
  precio: string;
  duracion: string;
  enReservas: boolean;
  soloEnTemporada: boolean;
  activo: boolean;
  barberos: FilaBarbero[];
};

export function formDeServicio(s: ServicioPanel | null, barberos: CatalogoPanel["barberos"]): FormServicio {
  return {
    id: s?.id ?? null,
    nombre: s?.nombre ?? "",
    descripcion: s?.descripcion ?? "",
    precio: s ? pesosEnCampo(s.precio) : "",
    duracion: s ? String(s.duracionMin) : "",
    enReservas: s?.enReservas ?? true,
    soloEnTemporada: s?.soloEnTemporada ?? false,
    activo: s?.activo ?? true,
    barberos: barberos.map((b) => {
      const e = s?.barberos.find((x) => x.barberoId === b.id);
      return {
        barberoId: b.id,
        nombre: b.nombre,
        hace: e?.hace ?? true,
        precio: e?.precio != null ? pesosEnCampo(e.precio) : null,
        duracion: e?.duracionMin != null ? String(e.duracionMin) : null,
      };
    }),
  };
}

export type EnvioServicio = {
  id: string | null;
  nombre: string;
  descripcion: string;
  precio: number;
  duracionMin: number;
  enReservas: boolean;
  soloEnTemporada: boolean;
  activo: boolean;
  barberos: { barberoId: string; hace: boolean; precio: number | null; duracionMin: number | null }[];
};

/** Lo que se envía a la base, o el primer error para mostrar. */
export function leerServicio(f: FormServicio): { ok: true; datos: EnvioServicio } | { ok: false; error: string } {
  const nombre = f.nombre.trim().replace(/\s+/g, " ");
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre del servicio." };
  const precio = aPrecio(f.precio);
  if (precio === null) return { ok: false, error: "Revisa el precio: va en pesos, sin decimales." };
  const duracionMin = aMinutos(f.duracion);
  if (duracionMin === null) return { ok: false, error: "La duración va en minutos, de 5 a 480 y de 5 en 5." };
  const barberos: EnvioServicio["barberos"] = [];
  for (const b of f.barberos) {
    const p = b.hace && b.precio !== null ? aPrecio(b.precio) : null;
    if (b.hace && b.precio !== null && p === null) return { ok: false, error: `Revisa el precio de ${b.nombre}.` };
    const d = b.hace && b.duracion !== null ? aMinutos(b.duracion) : null;
    if (b.hace && b.duracion !== null && d === null) {
      return { ok: false, error: `La duración de ${b.nombre} va en minutos, de 5 a 480 y de 5 en 5.` };
    }
    barberos.push({ barberoId: b.barberoId, hace: b.hace, precio: p, duracionMin: d });
  }
  return {
    ok: true,
    datos: {
      id: f.id,
      nombre,
      descripcion: f.descripcion.trim(),
      precio,
      duracionMin,
      enReservas: f.enReservas,
      soloEnTemporada: f.soloEnTemporada,
      activo: f.activo,
      barberos,
    },
  };
}

// --- Formulario de una temporada ----------------------------------------------

export type FilaTemporada = { servicioId: string; nombre: string; precioGeneral: number; disponible: boolean; precio: string | null };

export type FormTemporada = { id: string | null; nombre: string; desde: string; hasta: string; servicios: FilaTemporada[] };

/** Los servicios activos, con lo que cambia en la temporada (o lo normal si no cambia). */
export function formDeTemporada(t: TemporadaPanel | null, servicios: ServicioPanel[]): FormTemporada {
  return {
    id: t?.id ?? null,
    nombre: t?.nombre ?? "",
    desde: t?.desde ?? "",
    hasta: t?.hasta ?? "",
    servicios: servicios
      .filter((s) => s.activo)
      .map((s) => {
        const e = t?.servicios.find((x) => x.servicioId === s.id);
        return {
          servicioId: s.id,
          nombre: s.nombre,
          precioGeneral: s.precio,
          disponible: e ? e.disponible : !s.soloEnTemporada,
          precio: e?.precio != null ? pesosEnCampo(e.precio) : null,
        };
      }),
  };
}

export type EnvioTemporada = {
  id: string | null;
  nombre: string;
  desde: string;
  hasta: string;
  servicios: { servicioId: string; disponible: boolean; precio: number | null }[];
};

export function leerTemporada(f: FormTemporada): { ok: true; datos: EnvioTemporada } | { ok: false; error: string } {
  const nombre = f.nombre.trim().replace(/\s+/g, " ");
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre de la temporada." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.desde) || !/^\d{4}-\d{2}-\d{2}$/.test(f.hasta)) {
    return { ok: false, error: "Elige las fechas de inicio y fin." };
  }
  if (f.hasta < f.desde) return { ok: false, error: "La fecha final debe ser igual o posterior a la de inicio." };
  const servicios: EnvioTemporada["servicios"] = [];
  for (const s of f.servicios) {
    const p = s.disponible && s.precio !== null ? aPrecio(s.precio) : null;
    if (s.disponible && s.precio !== null && p === null) return { ok: false, error: `Revisa el precio de ${s.nombre}.` };
    servicios.push({ servicioId: s.servicioId, disponible: s.disponible, precio: p });
  }
  return { ok: true, datos: { id: f.id, nombre, desde: f.desde, hasta: f.hasta, servicios } };
}
