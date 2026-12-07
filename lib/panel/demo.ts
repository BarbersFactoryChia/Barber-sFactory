/**
 * Panel en modo de demostración, SOLO en desarrollo (npm run dev:demo): las funciones panel_*
 * corren en la base en memoria (lib/demo/base.ts) con la sesión simulada de un usuario ficticio,
 * igual que lo haría Supabase con el rol authenticated y el JWT de la persona.
 *
 * En producción este archivo no existe: servidor.ts y equipo.ts solo lo importan cuando NODE_ENV
 * es "development", y el build elimina esas ramas.
 */
import "server-only";
import type { Transaction } from "@electric-sql/pglite";
import { cookies } from "next/headers";
import { baseDemo } from "@/lib/demo/base";
import { ID } from "@/tests/db/datos-ficticios";

export const COOKIE_DEMO = "panel_demo";

export const USUARIOS_DEMO = [
  { id: ID.usuarioDueno, etiqueta: "Dueño" },
  { id: ID.usuarioBarberoA, etiqueta: "Barbero A" },
  { id: ID.usuarioBarberoB, etiqueta: "Barbero B" },
  { id: ID.usuarioTemporal, etiqueta: "Socio con contraseña temporal" },
] as const;

export async function usuarioDemo(): Promise<string | null> {
  const valor = (await cookies()).get(COOKIE_DEMO)?.value;
  return USUARIOS_DEMO.some((u) => u.id === valor) ? valor! : null;
}

export type ErrorDemo = { code?: string; message: string };

/** Llama una función del panel como el usuario de la cookie (o como visitante sin sesión). */
export async function rpcPanelDemo(funcion: string, p: Record<string, unknown> | null): Promise<{ data: unknown } | { error: ErrorDemo }> {
  if (!/^panel_[a-z_]+$/.test(funcion)) throw new Error(`Función desconocida: ${funcion}`);
  const usuario = await usuarioDemo();
  const db = await baseDemo();
  try {
    const data = await db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: usuario, role: usuario ? "authenticated" : "anon" }),
      ]);
      await tx.exec(`set local role ${usuario ? "authenticated" : "anon"}`);
      const r =
        p === null
          ? await tx.query<{ r: unknown }>(`select public.${funcion}() as r`)
          : await tx.query<{ r: unknown }>(`select public.${funcion}($1::jsonb) as r`, [JSON.stringify(p)]);
      return r.rows[0]?.r ?? null;
    });
    return { data };
  } catch (e) {
    const error = e as { code?: string; message?: string };
    return { error: { code: error.code, message: error.message ?? "" } };
  }
}

/** Lo que en producción hace el servidor con la llave secreta (crear cuentas, contraseñas). */
export async function comoServidorDemo<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const db = await baseDemo();
  return db.transaction(fn);
}
