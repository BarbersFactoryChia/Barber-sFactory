/**
 * Importador del Excel contra la base real (migraciones en PGlite) con datos ficticios: totales que
 * cuadran, idempotencia, permisos y que las ventas importadas pasen por las mismas reglas.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarPlan, ejecutorPglite, type ResultadoAplicar } from "@/scripts/importador/aplicar";
import { conciliacionDelPlan, diferencias } from "@/scripts/importador/conciliacion";
import { CELULAR_FICTICIO, libroFicticio } from "@/scripts/importador/ficticio";
import { construirPlan } from "@/scripts/importador/plan";
import { como, comoAdministrador, crearBaseDePrueba, error, filas, valor } from "./base-de-prueba";

const plan = construirPlan(libroFicticio(), { nombreNegocio: "Barbería de Prueba" });
const archivo = { nombre: "ficticio.xlsx", sha256: "0".repeat(64) };

let db: PGlite;
let primera: ResultadoAplicar;
let segunda: ResultadoAplicar;

beforeAll(async () => {
  db = await crearBaseDePrueba({ conDatos: false });
  // El dueño ya había creado "Corte" con otro precio: la importación no lo cambia.
  await db.exec(`insert into public.negocios (nombre) values ('Barbería de Prueba')`);
  await db.exec(`insert into public.servicios (negocio_id, nombre, duracion_min, precio)
                 select id, 'Corte', 45, 30000 from public.negocios`);
  const ejecutar = await ejecutorPglite(db);
  primera = await aplicarPlan(plan, ejecutar, { archivo, lote: 4 });
  segunda = await aplicarPlan(plan, ejecutar, { archivo, lote: 4 });
  await db.exec("reset role");
});
afterAll(async () => {
  await db?.close();
});

describe("importación", () => {
  it("los totales de la base cuadran con el plan, peso por peso", () => {
    expect(diferencias(conciliacionDelPlan(plan), primera.conciliacion)).toEqual([]);
  });

  it("una segunda corrida no duplica nada", () => {
    expect(segunda.creados).toMatchObject({
      barberos: 0, servicios: 0, productos: 0, metodos: 0, clientes: 0, ventas: 0, ventasYaExistian: 11,
      vales: 0, ajustesInventario: 0, sugerenciasFusion: 0,
    });
    expect(diferencias(conciliacionDelPlan(plan), segunda.conciliacion)).toEqual([]);
  });

  it("respeta lo que el dueño ya había creado en el catálogo", async () => {
    const corte = await filas(db, `select precio, duracion_min from public.servicios where nombre = 'Corte'`);
    expect(corte).toEqual([{ precio: 30000, duracion_min: 45 }]);
    expect(primera.creados.servicios).toBe(plan.servicios.length - 1);
  });

  it("conserva los números del Excel y el consecutivo sigue desde el mayor", async () => {
    expect(await valor(db, `select numero from public.visitas where origen_clave = $1`, [plan.visitas[0]!.clave])).toBe(1);
    expect(await valor(db, `select ultimo_numero_visita from public.negocios`)).toBe(13);
  });

  it("las ventas quedan cobradas, con su pago y por el mismo camino que una venta del sistema", async () => {
    const estados = await filas(db, `select estado, count(*)::int as n from public.visitas group by 1`);
    expect(estados).toEqual([{ estado: "cobrada", n: 11 }]);
    const sinPago = await valor<number>(
      db,
      `select count(*)::int from public.visitas v
        where v.total > 0 and not exists (select 1 from public.pagos p where p.visita_id = v.id)`,
    );
    expect(sinPago).toBe(0);
  });

  it("los clientes quedan con la autorización de datos pendiente", async () => {
    const r = await filas(db, `select autorizacion_estado, origen, count(*)::int as n from public.clientes group by 1, 2`);
    expect(r).toEqual([{ autorizacion_estado: "pendiente", origen: "importacion", n: 3 }]);
    expect(await valor(db, `select count(*)::int from public.clientes_sugerencias_fusion`)).toBe(1);
  });

  it("solo Efectivo y QR Bold quedan activos para cobrar", async () => {
    const activos = await filas(db, `select nombre, es_efectivo from public.metodos_pago where activo order by orden`);
    expect(activos).toEqual([{ nombre: "Efectivo", es_efectivo: true }, { nombre: "QR Bold", es_efectivo: false }]);
  });

  it("no importa liquidaciones pasadas: cada barbero queda con su corte", async () => {
    expect(await valor(db, `select count(*)::int from public.liquidaciones`)).toBe(0);
    const cortes = await filas(db, `select slug, to_char(liquidar_desde, 'YYYY-MM-DD') as desde from public.barberos order by orden`);
    expect(cortes).toEqual([
      { slug: "tomas", desde: "2026-03-11" },
      { slug: "ulises", desde: "2026-03-06" },
      { slug: "victor", desde: null },
    ]);
  });

  it("la primera liquidación del sistema toma lo pendiente y rechaza lo anterior al corte", async () => {
    await comoAdministrador(db, async () => {
      const tomas = await valor<string>(db, `select id from public.barberos where slug = 'tomas'`);
      const negocio = await valor<string>(db, `select id from public.negocios order by creado_en limit 1`);
      const e1 = await error(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-03-01', '2026-03-31')`,
        [negocio, tomas],
      );
      expect(e1.message).toMatch(/antes del 11\/03\/2026/);
      const liq = await valor<string>(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-03-11', '2026-03-31') returning id`,
        [negocio, tomas],
      );
      const asignadas = await filas(
        db,
        `update public.lineas_venta l set liquidacion_id = $1 from public.visitas v
          where v.id = l.visita_id and l.barbero_id = $2 and v.fecha >= '2026-03-11' returning l.id`,
        [liq, tomas],
      );
      expect(asignadas).toHaveLength(3); // filas 7, 8 y 9
      const vale = await filas(db, `update public.cargos_barbero set liquidacion_id = $1 where barbero_id = $2 returning monto`, [liq, tomas]);
      expect(vale).toEqual([{ monto: 20000 }]);
      const e2 = await error(
        db,
        `update public.lineas_venta l set liquidacion_id = $1 from public.visitas v
          where v.id = l.visita_id and l.barbero_id = $2 and v.fecha < '2026-03-11'`,
        [liq, tomas],
      );
      expect(e2.message).toMatch(/antes del corte/);
    });
  });

  it("la auditoría registra que lo hizo el servidor", async () => {
    const roles = await filas(db, `select distinct rol from public.auditoria where tabla = 'visitas'`);
    expect(roles).toEqual([{ rol: "service_role" }]);
  });

  it("guarda la importación con sus incidencias, sin datos personales", async () => {
    const imp = await filas(db, `select estado from public.importaciones order by iniciada_en`);
    expect(imp).toEqual([{ estado: "aplicada" }, { estado: "aplicada" }]);
    const detalles = await filas<{ detalle: string | null }>(db, `select detalle from public.importacion_incidencias`);
    expect(detalles.length).toBe(plan.incidencias.length * 2);
    const texto = JSON.stringify(detalles);
    expect(texto).not.toContain(CELULAR_FICTICIO);
    expect(texto).not.toMatch(/Cliente (Uno|Dos|Tres) Prueba/i);
  });
});

describe("permisos del importador", () => {
  it("ni un visitante ni un usuario del panel pueden ejecutar las funciones de importación", async () => {
    for (const rol of ["anon", "authenticated"] as const) {
      const sesion = rol === "anon" ? { rol } : { rol, usuarioId: "00000000-0000-4000-8000-000000000000" };
      await como(db, sesion, async () => {
        for (const funcion of ["importar_iniciar", "importar_ventas", "importar_conciliacion"]) {
          const e = await error(db, `select public.${funcion}('{}'::jsonb)`);
          expect(e.code, `${rol} ${funcion}`).toBe("42501");
        }
      });
    }
  });

  it("una importación posterior adelanta el corte pero nunca lo retrocede", async () => {
    await como(db, { rol: "service_role" }, async () => {
      const iniciar = (liquidarDesde: string) =>
        db.query(`select public.importar_iniciar($1::jsonb)`, [
          JSON.stringify({ negocio: { nombre: "x" }, archivo, barberos: [{ clave: "tomas", liquidarDesde }] }),
        ]);
      const corte = () => valor(db, `select to_char(liquidar_desde, 'YYYY-MM-DD') from public.barberos where slug = 'tomas'`);
      await iniciar("2026-03-01");
      expect(await corte()).toBe("2026-03-11");
      await iniciar("2026-03-25");
      expect(await corte()).toBe("2026-03-25");
    });
  });

  it("si hay varios negocios hay que indicar en cuál importar", async () => {
    await como(db, { rol: "service_role" }, async () => {
      await db.exec(`insert into public.negocios (nombre) values ('Otra Barbería de Prueba')`);
      const e = await error(db, `select public.importar_iniciar($1::jsonb)`, [JSON.stringify({ negocio: { nombre: "x" }, archivo })]);
      expect(e.message).toMatch(/indica en cuál/);
    });
  });
});
