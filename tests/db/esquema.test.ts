/**
 * Pruebas de la estructura del esquema: RLS en todas las tablas, permisos cerrados por defecto,
 * dinero en enteros y paridad entre las funciones SQL y las de TypeScript.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comisionPorPorcentaje } from "@/lib/dinero";
import { normalizarTelefono } from "@/lib/telefono";
import { normalizarTexto } from "@/lib/texto";
import { crearBaseDePrueba, filas, valor } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba({ conDatos: false });
});
afterAll(async () => {
  await db?.close();
});

type Tabla = { tabla: string; rls: boolean };

async function tablasPublicas(): Promise<Tabla[]> {
  return filas<Tabla>(
    db,
    `select c.relname as tabla, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by 1`,
  );
}

describe("seguridad del esquema", () => {
  it("RLS está activa en todas las tablas", async () => {
    const tablas = await tablasPublicas();
    expect(tablas.length).toBeGreaterThan(30);
    expect(tablas.filter((t) => !t.rls).map((t) => t.tabla)).toEqual([]);
  });

  it("el visitante sin sesión (anon) no tiene ningún permiso sobre tablas ni vistas", async () => {
    const conPermiso = await filas<{ tabla: string }>(
      db,
      `select c.relname as tabla
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'v')
          and has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')`,
    );
    expect(conPermiso).toEqual([]);
  });

  it("en public solo están las funciones del importador, la reserva y el equipo (solo el servidor) y las del panel (solo con sesión)", async () => {
    const enPublic = await filas<{ funcion: string; anon: boolean; panel: boolean; servidor: boolean }>(
      db,
      `select p.proname as funcion,
              has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as panel,
              has_function_privilege('service_role', p.oid, 'execute') as servidor
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
        order by 1`,
    );
    expect(enPublic.map((f) => f.funcion)).toEqual([
      "concurso_registrar",
      "equipo_registrar",
      "importar_clientes",
      "importar_conciliacion",
      "importar_iniciar",
      "importar_inventario",
      "importar_terminar",
      "importar_ventas",
      "panel_agenda",
      "panel_autorizacion",
      "panel_bloqueo_crear",
      "panel_bloqueo_quitar",
      "panel_caja",
      "panel_caja_abrir",
      "panel_caja_anular",
      "panel_caja_cerrar",
      "panel_caja_movimiento",
      "panel_campana_marcar",
      "panel_cargo_anular",
      "panel_cargo_crear",
      "panel_cargos",
      "panel_cita_accion",
      "panel_cita_crear",
      "panel_cita_mover",
      "panel_cliente",
      "panel_cliente_crear",
      "panel_cliente_guardar",
      "panel_clientes",
      "panel_clientes_buscar",
      "panel_cobrar",
      "panel_cobro_preparar",
      "panel_concurso",
      "panel_concurso_config",
      "panel_concurso_ocultar",
      "panel_crecer",
      "panel_crecer_config",
      "panel_descartar_duplicado",
      "panel_duplicados",
      "panel_equipo",
      "panel_fidelidad",
      "panel_fidelidad_canjear",
      "panel_fusionar",
      "panel_horario_guardar",
      "panel_horarios",
      "panel_horas",
      "panel_inventario",
      "panel_inventario_anular",
      "panel_inventario_movimiento",
      "panel_liquidacion",
      "panel_liquidacion_anular",
      "panel_liquidacion_aprobar",
      "panel_liquidacion_crear",
      "panel_liquidacion_descartar",
      "panel_liquidacion_pagar",
      "panel_liquidacion_preparar",
      "panel_liquidaciones",
      "panel_producto_guardar",
      "panel_reportes",
      "panel_servicio_guardar",
      "panel_servicios",
      "panel_temporada_borrar",
      "panel_temporada_guardar",
      "panel_venta_anular",
      "panel_ventas",
      "panel_yo",
      "reserva_cancelar",
      "reserva_catalogo",
      "reserva_consultar",
      "reserva_crear",
      "reserva_horas",
      "reserva_mover",
      "reserva_tablero",
      "sitio_portada",
    ]);
    for (const f of enPublic) {
      // Las del panel corren con la sesión del usuario y revisan dentro quién es y qué puede ver.
      if (f.funcion.startsWith("panel_")) expect(f, f.funcion).toMatchObject({ anon: false, panel: true });
      else expect(f, f.funcion).toEqual({ funcion: f.funcion, anon: false, panel: false, servidor: true });
    }
    const ejecutables = await filas<{ funcion: string }>(
      db,
      `select p.proname as funcion from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'privado' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(ejecutables).toEqual([]);
  });

  it("un usuario del panel solo ejecuta las funciones de identidad y normalización", async () => {
    const ejecutables = await filas<{ funcion: string }>(
      db,
      `select p.proname as funcion from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'privado' and has_function_privilege('authenticated', p.oid, 'execute')
        order by 1`,
    );
    expect(ejecutables.map((f) => f.funcion)).toEqual([
      "mi_barbero",
      "mi_negocio",
      "minutos_del_dia",
      "normalizar_texto",
      "servicio_en_fecha",
      "soy_dueno",
      "telefono_normalizado",
    ]);
  });

  it("las tablas de dinero no se pueden escribir directamente desde el panel", async () => {
    const tablasDinero = [
      "visitas", "lineas_venta", "lineas_venta_costos", "pagos", "propinas",
      "caja_sesiones", "caja_movimientos", "liquidaciones", "liquidacion_conceptos",
      "liquidacion_pagos", "cargos_barbero",
      "movimientos_inventario", "auditoria", "consentimientos", "citas",
    ];
    for (const tabla of tablasDinero) {
      const puede = await valor<boolean>(
        db,
        `select has_table_privilege('authenticated', $1::regclass, 'insert')
             or has_table_privilege('authenticated', $1::regclass, 'update')
             or has_table_privilege('authenticated', $1::regclass, 'delete')
             or has_any_column_privilege('authenticated', $1::regclass, 'insert, update')`,
        [`public.${tabla}`],
      );
      expect(puede, tabla).toBe(false);
    }
  });

  it("ninguna tabla se puede vaciar con TRUNCATE desde la API", async () => {
    const conTruncate = await filas<{ tabla: string }>(
      db,
      `select c.relname as tabla from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and (has_table_privilege('service_role', c.oid, 'truncate')
               or has_table_privilege('authenticated', c.oid, 'truncate'))`,
    );
    expect(conTruncate).toEqual([]);
  });

  it("todas las funciones con privilegios de dueño fijan su search_path", async () => {
    const sinSearchPath = await filas<{ funcion: string }>(
      db,
      `select p.proname as funcion from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'privado') and p.prosecdef
          and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(sinSearchPath).toEqual([]);
  });

  it("todo cuelga de negocio_id (salvo el propio negocio y los límites de peticiones)", async () => {
    const sinNegocio = await filas<{ tabla: string }>(
      db,
      `select c.relname as tabla from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and not exists (
            select 1 from pg_attribute a
            where a.attrelid = c.oid and a.attname = 'negocio_id' and not a.attisdropped)
        order by 1`,
    );
    expect(sinNegocio.map((t) => t.tabla)).toEqual(["limites_peticiones", "negocios"]);
  });

  it("las tablas con actualizado_en lo mantienen al día con un disparador", async () => {
    const sinDisparador = await filas<{ tabla: string }>(
      db,
      `select c.relname as tabla from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'actualizado_en')
          and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'tocar_actualizado_en')`,
    );
    expect(sinDisparador).toEqual([]);
  });
});

describe("el dinero es siempre un entero de pesos", () => {
  it("no hay columnas de punto flotante ni de tipo money", async () => {
    const flotantes = await filas<{ columna: string }>(
      db,
      `select table_name || '.' || column_name as columna from information_schema.columns
        where table_schema = 'public' and data_type in ('real', 'double precision', 'money')`,
    );
    expect(flotantes).toEqual([]);
  });

  it("numeric solo se usa en porcentajes (columnas *_pct)", async () => {
    const numericas = await filas<{ columna: string }>(
      db,
      `select table_name || '.' || column_name as columna from information_schema.columns
        where table_schema = 'public' and data_type = 'numeric' and column_name not like '%\\_pct'`,
    );
    expect(numericas).toEqual([]);
  });

  it("las columnas de importes son bigint", async () => {
    const importes = await filas<{ columna: string; tipo: string }>(
      db,
      `select table_name || '.' || column_name as columna, data_type as tipo
         from information_schema.columns
        where table_schema = 'public'
          and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')
          and column_name ~ '^(precio|monto|total|subtotal|descuento|costo|comision_monto|base_inicial|efectivo|diferencia|arriendo|neto)'`,
    );
    expect(importes.length).toBeGreaterThan(20);
    expect(importes.filter((c) => c.tipo !== "bigint")).toEqual([]);
  });

  it("un importe con decimales se rechaza", async () => {
    await expect(db.query(`select '35000.5'::bigint`)).rejects.toThrow();
  });
});

describe("SQL y TypeScript calculan igual", () => {
  const textos = [
    "Corte + Barba", "corte+barba ", "  CORTE   VIP ", "Diseño", "José Ñúñez", "", "ÁÉÍÓÚ áéíóú ü Ü",
    "Barba/Línea", "Cejas (hilo)", "D'Angelo", "Ángela María", "corte niño", "Keratina 100%",
  ];

  it.each(textos)("normalizar_texto(%j)", async (texto) => {
    expect(await valor(db, "select privado.normalizar_texto($1)", [texto])).toBe(normalizarTexto(texto));
  });

  const telefonos = [
    "399 123 4567", "+57 399-123-4567", "573991234567", "(399) 123.45.67", "no tiene", "", "57 1 234 5678", "3991234",
  ];

  it.each(telefonos)("telefono_normalizado(%j)", async (telefono) => {
    expect(await valor(db, "select privado.telefono_normalizado($1)", [telefono])).toBe(normalizarTelefono(telefono));
  });

  it("la comisión por porcentaje redondea igual (mitades hacia arriba)", async () => {
    const precios = [0, 1, 5, 999, 15000, 20000, 25001, 27000, 30000, 34000, 35000, 44000, 49999, 50000, 123457];
    const porcentajes = [0, 10, 33.33, 40, 50, 55.5, 60, 62.5, 66.67, 70, 100];
    const pares = precios.flatMap((p) => porcentajes.map((pct) => [p, pct] as const));
    const sql = await filas<{ r: string }>(
      db,
      `select round(p * pct / 100)::bigint::text as r
         from unnest($1::bigint[], $2::numeric[]) with ordinality as x(p, pct, i) order by i`,
      [pares.map(([p]) => p), pares.map(([, pct]) => pct)],
    );
    expect(sql.map((f) => Number(f.r))).toEqual(pares.map(([p, pct]) => comisionPorPorcentaje(p, pct)));
  });
});
