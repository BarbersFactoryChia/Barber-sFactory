/**
 * Aplica un plan a una base llamando a las funciones public.importar_* (migración 08). El mismo
 * código sirve para la prueba en memoria (PGlite) y para Supabase: solo cambia el "ejecutor".
 */
import type { PGlite } from "@electric-sql/pglite";
import { type Conciliacion, leerConciliacion } from "./conciliacion";
import type { Plan } from "./plan";

/** Llama a una función importar_* con su único argumento jsonb y devuelve lo que responde. */
export type Ejecutor = (funcion: string, p: unknown) => Promise<unknown>;

const FUNCION_VALIDA = /^importar_[a-z_]+$/;

/**
 * Ejecutor sobre PGlite, con el rol del servidor (service_role) como lo haría la API de Supabase.
 * Los errores se devuelven sin el "detail" de Postgres, que puede traer la fila completa.
 */
export async function ejecutorPglite(db: PGlite): Promise<Ejecutor> {
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: "service_role" })]);
  await db.exec("set role service_role");
  return async (funcion, p) => {
    if (!FUNCION_VALIDA.test(funcion)) throw new Error(`Función no permitida: ${funcion}`);
    try {
      const r = await db.query<{ r: unknown }>(`select public.${funcion}($1::jsonb) as r`, [JSON.stringify(p)]);
      return r.rows[0]?.r;
    } catch (e) {
      const err = e as { message?: string; code?: string };
      throw new Error(`${funcion}: ${err.message ?? "error"}${err.code ? ` (${err.code})` : ""}`);
    }
  };
}

export type ResultadoAplicar = {
  negocioId: string;
  importacionId: string;
  creados: Record<string, number>;
  conciliacion: Conciliacion;
};

function enLotes<T>(lista: T[], tamano: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamano) lotes.push(lista.slice(i, i + tamano));
  return lotes;
}

export async function aplicarPlan(
  plan: Plan,
  ejecutar: Ejecutor,
  opciones: {
    archivo: { nombre: string; sha256: string };
    negocioId?: string;
    lote?: number;
    resumen?: Record<string, unknown>;
    alAvanzar?: (paso: string) => void;
  },
): Promise<ResultadoAplicar> {
  const avisar = opciones.alAvanzar ?? (() => {});
  const lote = opciones.lote ?? 300;
  const inicio = (await ejecutar("importar_iniciar", {
    negocioId: opciones.negocioId ?? null,
    negocio: plan.negocio,
    archivo: opciones.archivo,
    resumen: opciones.resumen ?? {},
    barberos: plan.barberos,
    servicios: plan.servicios,
    productos: plan.productos,
    metodos: plan.metodos,
  })) as { negocioId: string; importacionId: string; creados: Record<string, number> };
  const importacionId = inicio.importacionId;
  const creados: Record<string, number> = { ...inicio.creados };
  const contar = (clave: string, n: unknown) => {
    creados[clave] = (creados[clave] ?? 0) + Number(n ?? 0);
  };

  try {
    avisar("catálogo listo");
    for (const clientes of enLotes(plan.clientes, 1000)) {
      const r = (await ejecutar("importar_clientes", { importacionId, clientes, sugerencias: [] })) as Record<string, number>;
      contar("clientes", r.creados);
    }
    const r0 = (await ejecutar("importar_clientes", { importacionId, clientes: [], sugerencias: plan.sugerencias })) as Record<string, number>;
    contar("sugerenciasFusion", r0.sugerencias);
    avisar("clientes listos");

    const lotes = enLotes(plan.visitas, lote);
    for (const [i, visitas] of lotes.entries()) {
      const r = (await ejecutar("importar_ventas", { importacionId, visitas, cargos: [] })) as Record<string, number>;
      contar("ventas", r.creadas);
      contar("ventasYaExistian", r.yaExistian);
      avisar(`ventas: lote ${i + 1} de ${lotes.length}`);
    }
    for (const cargos of enLotes(plan.cargos, 1000)) {
      const r = (await ejecutar("importar_ventas", { importacionId, visitas: [], cargos })) as Record<string, number>;
      contar("vales", r.cargosCreados);
    }
    const ri = (await ejecutar("importar_inventario", { importacionId, ajustes: plan.inventario })) as Record<string, number>;
    contar("ajustesInventario", ri.creados);
    avisar("inventario listo");

    const conciliacion = leerConciliacion(await ejecutar("importar_conciliacion", { importacionId }));
    await ejecutar("importar_terminar", {
      importacionId,
      estado: "aplicada",
      resumen: { ...(opciones.resumen ?? {}), creados },
      incidencias: plan.incidencias,
    });
    return { negocioId: inicio.negocioId, importacionId, creados, conciliacion };
  } catch (e) {
    await ejecutar("importar_terminar", {
      importacionId,
      estado: "fallida",
      resumen: { ...(opciones.resumen ?? {}), creados, error: (e as Error).message.slice(0, 300) },
      incidencias: [],
    }).catch(() => {});
    throw e;
  }
}
