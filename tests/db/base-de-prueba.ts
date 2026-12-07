/**
 * Base de datos de prueba: Postgres en WebAssembly (PGlite) con un entorno que imita a Supabase,
 * todas las migraciones de supabase/migrations y datos de ejemplo totalmente ficticios.
 */
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DATOS_FICTICIOS } from "./datos-ficticios";

export { ID, TELEFONO_FICTICIO } from "./datos-ficticios";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const CARPETA_MIGRACIONES = path.join(RAIZ, "supabase", "migrations");

export function archivosDeMigracion(): string[] {
  return readdirSync(CARPETA_MIGRACIONES)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => path.join(CARPETA_MIGRACIONES, f));
}

export async function crearBaseDePrueba({ conDatos = true } = {}): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { btree_gist, pg_trgm, pgcrypto } });
  await db.exec(readFileSync(path.join(RAIZ, "tests", "db", "supabase-simulado.sql"), "utf8"));
  for (const archivo of archivosDeMigracion()) {
    try {
      await db.exec(readFileSync(archivo, "utf8"));
    } catch (e) {
      throw new Error(`Falló la migración ${path.basename(archivo)}: ${(e as Error).message}`);
    }
  }
  if (conDatos) await db.exec(DATOS_FICTICIOS);
  return db;
}

export type Sesion =
  | { rol: "anon" }
  | { rol: "service_role"; usuarioId?: string }
  | { rol: "authenticated"; usuarioId: string };

/**
 * Ejecuta `fn` con el rol y el usuario de una petición de Supabase, dentro de una transacción
 * que siempre se deshace: cada prueba deja la base como estaba.
 */
export async function como<T>(db: PGlite, sesion: Sesion, fn: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    const usuarioId = "usuarioId" in sesion ? sesion.usuarioId : undefined;
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: usuarioId ?? null, role: sesion.rol }),
    ]);
    await db.exec(`set local role ${sesion.rol}`);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

/** Como postgres (dueño de las tablas), también dentro de una transacción que se deshace. */
export async function comoAdministrador<T>(db: PGlite, fn: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

export type ErrorPg = { code?: string; message: string };

/**
 * Ejecuta una sentencia que debe fallar y devuelve el error. Usa un punto de guardado para que la
 * transacción siga viva y la prueba pueda continuar.
 */
export async function error(db: PGlite, sql: string, params: unknown[] = []): Promise<ErrorPg> {
  await db.exec("savepoint intento");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.exec("rollback to savepoint intento");
    const err = e as ErrorPg;
    return { code: err.code, message: err.message };
  }
  await db.exec("release savepoint intento");
  throw new Error(`Se esperaba un error y la sentencia funcionó: ${sql}`);
}

export async function filas<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}

export async function valor<T = unknown>(db: PGlite, sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, T>>(sql, params);
  const fila = r.rows[0];
  if (!fila) throw new Error(`La consulta no devolvió filas: ${sql}`);
  return Object.values(fila)[0] as T;
}
