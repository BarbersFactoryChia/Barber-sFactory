/**
 * Modo de demostración, SOLO en desarrollo (npm run dev con RESERVA_DEMO=1): las funciones de
 * reserva corren en un Postgres en memoria (PGlite) con todas las migraciones y los datos
 * ficticios de las pruebas. Sirve para probar el flujo en el navegador sin tocar la base real.
 *
 * En producción este archivo no existe: servidor.ts solo lo importa cuando NODE_ENV es
 * "development", y el build elimina esa rama.
 */
import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DATOS_FICTICIOS, ID } from "@/tests/db/datos-ficticios";

const FUNCIONES = new Set([
  "reserva_catalogo",
  "reserva_horas",
  "reserva_crear",
  "reserva_consultar",
  "reserva_cancelar",
  "reserva_mover",
]);
const CON_NEGOCIO = new Set(["reserva_catalogo", "reserva_horas", "reserva_crear"]);

async function preparar(): Promise<PGlite> {
  const raiz = process.cwd();
  const db = await PGlite.create({ extensions: { btree_gist, pg_trgm, pgcrypto } });
  await db.exec(readFileSync(path.join(raiz, "tests", "db", "supabase-simulado.sql"), "utf8"));
  const carpeta = path.join(raiz, "supabase", "migrations");
  for (const archivo of readdirSync(carpeta).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(path.join(carpeta, archivo), "utf8"));
  }
  await db.exec(DATOS_FICTICIOS);
  // Horarios de ejemplo y un par de servicios más para que el flujo se vea completo.
  await db.query(
    `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
     select $1::uuid, b, d, '09:00'::time, '19:00'::time from unnest($2::uuid[]) b cross join generate_series(1, 6) d
     union all
     select $1::uuid, $3::uuid, 0, '10:00'::time, '14:00'::time`,
    [ID.negocio, [ID.barberoA, ID.barberoB], ID.barberoA],
  );
  await db.query(
    `insert into public.servicios (negocio_id, nombre, duracion_min, precio, orden) values
       ($1::uuid, 'Cejas', 10, 8000, 3),
       ($1::uuid, 'Corte niño', 30, 25000, 4)`,
    [ID.negocio],
  );
  return db;
}

// En desarrollo, las páginas y las rutas (/api/...) cargan copias separadas de este módulo: la
// base se guarda en globalThis para que todas usen la misma.
const global = globalThis as typeof globalThis & { __baseDemoReserva?: Promise<PGlite> };

export async function rpcDemo(funcion: string, p: Record<string, unknown>): Promise<unknown> {
  if (!FUNCIONES.has(funcion)) throw new Error(`Función desconocida: ${funcion}`);
  global.__baseDemoReserva ??= preparar().catch((e: unknown) => {
    global.__baseDemoReserva = undefined; // que el siguiente intento vuelva a armarla
    throw e;
  });
  const db = await global.__baseDemoReserva;
  const datos = CON_NEGOCIO.has(funcion) ? { negocioId: ID.negocio, ...p } : p;
  const r = await db.query<{ r: unknown }>(`select public.${funcion}($1::jsonb) as r`, [JSON.stringify(datos)]);
  return r.rows[0]?.r;
}
