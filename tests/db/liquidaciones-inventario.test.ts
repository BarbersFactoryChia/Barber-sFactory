/**
 * Fase 2: inventario con costo promedio y salidas a barberos, cargos, liquidaciones (borrador,
 * aprobación, saldo negativo, pagos divididos, anulación) y reportes. Datos ficticios; cada prueba
 * corre en una transacción que se deshace.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearBaseDePrueba, error, ID, valor } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

type Quien = string | null;

async function ser(quien: Quien) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: quien, role: quien ? "authenticated" : "anon" }),
  ]);
  await db.exec(`set local role ${quien ? "authenticated" : "anon"}`);
}

async function con<T>(quien: Quien, fn: () => Promise<T>, preparar?: () => Promise<unknown>): Promise<T> {
  await db.exec("begin");
  try {
    if (preparar) await preparar();
    await ser(quien);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

const rpc = <T = Record<string, unknown>>(funcion: string, p: Record<string, unknown> = {}) =>
  valor<T>(db, `select public.${funcion}($1::jsonb) as r`, [JSON.stringify(p)]);
const falla = (funcion: string, p: Record<string, unknown> = {}) =>
  error(db, `select public.${funcion}($1::jsonb)`, [JSON.stringify(p)]);
const admin = async <T>(sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return valor<T>(db, sql, params);
};

const DUENO = ID.usuarioDueno;
const A = ID.usuarioBarberoA;
const B = ID.usuarioBarberoB;

type Producto = { id: string; nombre: string; stock: number; costo: number | null; bajo: boolean };
type Inventario = { productos: Producto[]; valorInventario: number };

describe("inventario", () => {
  it("solo el dueño lo ve, con stock y costo", async () => {
    await con(DUENO, async () => {
      const r = await rpc<Inventario>("panel_inventario");
      expect(r.productos.find((p) => p.id === ID.cera)).toMatchObject({ stock: 10, costo: 12000, bajo: false });
      expect(r.valorInventario).toBe(120000);
    });
    await con(A, async () => {
      expect((await falla("panel_inventario")).code).toBe("42501");
      expect((await falla("panel_inventario_movimiento", { productoId: ID.cera, tipo: "entrada", cantidad: 1 })).code).toBe("42501");
    });
  });

  it("crea productos con su ficha y no repite nombre ni código", async () => {
    await con(DUENO, async () => {
      const r = await rpc<{ id: string }>("panel_producto_guardar", {
        nombre: "Gel fijador",
        codigo: "7701234567890",
        marca: "Marca Ficticia",
        presentacion: "250 ml",
        precio: 20000,
        precioBarbero: 15000,
        costo: 9000,
        stockMinimo: 3,
        comisionTipo: "porcentaje",
        comisionPct: 10,
      });
      const inv = await rpc<Inventario>("panel_inventario");
      expect(inv.productos.find((p) => p.id === r.id)).toMatchObject({ stock: 0, costo: 9000, bajo: true });
      expect((await falla("panel_producto_guardar", { nombre: "Otro", codigo: "7701234567890", precio: 1000 })).message).toMatch(
        /código/,
      );
      expect((await falla("panel_producto_guardar", { nombre: "Cera mate", precio: 1000 })).message).toMatch(/nombre/);
    });
  });

  it("una entrada con costo recalcula el costo promedio; el conteo ajusta el stock", async () => {
    await con(DUENO, async () => {
      await rpc("panel_inventario_movimiento", { productoId: ID.cera, tipo: "entrada", cantidad: 10, costoUnitario: 14000 });
      let cera = (await rpc<Inventario>("panel_inventario")).productos.find((p) => p.id === ID.cera);
      expect(cera).toMatchObject({ stock: 20, costo: 13000 });
      expect((await falla("panel_inventario_movimiento", { productoId: ID.cera, tipo: "ajuste", conteo: 20 })).message).toMatch(
        /coincide/,
      );
      await rpc("panel_inventario_movimiento", { productoId: ID.cera, tipo: "ajuste", conteo: 18 });
      cera = (await rpc<Inventario>("panel_inventario")).productos.find((p) => p.id === ID.cera);
      expect(cera?.stock).toBe(18);
    });
  });

  it("lo que se lleva un barbero sale del stock y queda como cargo; al anularlo se anula el cargo", async () => {
    await con(DUENO, async () => {
      const r = await rpc<{ id: string; stock: number }>("panel_inventario_movimiento", {
        productoId: ID.cera,
        tipo: "salida_barbero",
        cantidad: 2,
        barberoId: ID.barberoA,
      });
      expect(r.stock).toBe(8);
      const cargos = await rpc<{ cargos: { tipo: string; monto: number; concepto: string; origen: string }[] }>("panel_cargos", {
        barberoId: ID.barberoA,
      });
      expect(cargos.cargos.find((c) => c.tipo === "producto")).toMatchObject({ monto: 50000, concepto: "Cera mate ×2", origen: "inventario" });
      await rpc("panel_inventario_anular", { movimientoId: r.id, motivo: "Lo devolvió" });
      const despues = await rpc<{ cargos: { tipo: string }[] }>("panel_cargos", { barberoId: ID.barberoA });
      expect(despues.cargos.some((c) => c.tipo === "producto")).toBe(false);
      expect(await admin(`select privado.stock($1)`, [ID.cera])).toBe(10);
    });
  });
});

type Pendiente = { servicios: number; productos: number; propinas: number; cargos: number; arriendo: number };
type Liquidaciones = { barberos: { id: string; pendiente: Pendiente; sugerida: { desde: string; hasta: string } }[] };
type Liquidacion = {
  estado: string;
  totales: { neto: number; descuentos: number; aFavor: number };
  conceptos: { tipo: string; monto: number }[];
  pagado: number;
};

/** A se liquida desde hoy: sin la liquidación de ejemplo y con ventas, propina, vale y anticipo de hoy. */
async function periodoDeA() {
  await db.query(`delete from public.liquidaciones where id = $1`, [ID.liquidacionA]);
  await db.query(`update public.barberos set liquidar_desde = (now() at time zone 'America/Bogota')::date where id = $1`, [
    ID.barberoA,
  ]);
}

async function movimientosDeA() {
  await rpc("panel_cobrar", {
    barberoId: ID.barberoA,
    lineas: [{ tipo: "servicio", servicioId: ID.corte }],
    pagos: [{ metodoPagoId: ID.efectivo, monto: 35000 }],
  });
  await rpc("panel_cobrar", {
    barberoId: ID.barberoA,
    lineas: [{ tipo: "servicio", servicioId: ID.barba }],
    propina: { monto: 3000, metodoPagoId: ID.nequi },
    pagos: [{ metodoPagoId: ID.nequi, monto: 23000 }],
  });
  await rpc("panel_caja_movimiento", { tipo: "vale", monto: 10000, barberoId: ID.barberoA });
  await rpc("panel_cargo_crear", { barberoId: ID.barberoA, tipo: "otro", monto: 5000, concepto: "Anticipo" });
}

const hoy = () => valor<string>(db, `select ((now() at time zone 'America/Bogota')::date)::text`);

describe("liquidaciones", () => {
  it("reúne lo pendiente: comisiones, propinas electrónicas y cargos", async () => {
    await con(
      DUENO,
      async () => {
        await movimientosDeA();
        const r = await rpc<Liquidaciones>("panel_liquidaciones");
        const a = r.barberos.find((b) => b.id === ID.barberoA)!;
        expect(a.pendiente).toMatchObject({ servicios: 33000, productos: 0, propinas: 3000, cargos: 15000, arriendo: 500000 });
        expect(a.sugerida.desde).toBe(await hoy());
      },
      periodoDeA,
    );
  });

  it("si los descuentos pasan lo ganado, el saldo pasa a la próxima y esta queda pagada en cero", async () => {
    await con(
      DUENO,
      async () => {
        await movimientosDeA();
        const dia = await hoy();
        const { id } = await rpc<{ id: string }>("panel_liquidacion_crear", { barberoId: ID.barberoA, desde: dia, hasta: dia, arriendo: true });
        let l = await rpc<Liquidacion>("panel_liquidacion", { id });
        expect(l).toMatchObject({ estado: "borrador", totales: { neto: 33000 + 3000 - 15000 - 500000 } });
        const r = await rpc<{ saldo: number }>("panel_liquidacion_aprobar", { id });
        expect(r.saldo).toBe(479000);
        l = await rpc<Liquidacion>("panel_liquidacion", { id });
        expect(l).toMatchObject({ estado: "pagada", totales: { neto: 0 } });
        expect(l.conceptos.at(-1)).toMatchObject({ tipo: "saldo", monto: 479000 });
        const cargos = await rpc<{ cargos: { concepto: string; monto: number }[] }>("panel_cargos", { barberoId: ID.barberoA });
        expect(cargos.cargos.find((c) => c.concepto?.startsWith("Saldo de la liquidación"))).toMatchObject({ monto: 479000 });
        // El barbero ve la suya; otro barbero no.
        await ser(A);
        expect((await rpc<Liquidacion>("panel_liquidacion", { id })).estado).toBe("pagada");
        await ser(B);
        expect((await falla("panel_liquidacion", { id })).message).toMatch(/no existe/);
      },
      periodoDeA,
    );
  });

  it("se paga en uno o varios medios; el efectivo sale de la caja y no se paga de más", async () => {
    await con(
      DUENO,
      async () => {
        await movimientosDeA();
        const dia = await hoy();
        const { id } = await rpc<{ id: string }>("panel_liquidacion_crear", {
          barberoId: ID.barberoA,
          desde: dia,
          hasta: dia,
          arriendo: false,
          ajustes: [{ descripcion: "Bono por domingo", monto: 2000 }],
        });
        expect((await falla("panel_liquidacion_pagar", { id, pagos: [{ metodoPagoId: ID.nequi, monto: 1000 }] })).message).toMatch(
          /aprobadas/,
        );
        await rpc("panel_liquidacion_aprobar", { id });
        expect((await rpc<Liquidacion>("panel_liquidacion", { id })).totales).toMatchObject({ neto: 23000, aFavor: 2000, descuentos: 15000 });
        expect((await falla("panel_liquidacion_pagar", { id, pagos: [{ metodoPagoId: ID.nequi, monto: 30000 }] })).message).toMatch(
          /solo quedan \$ 23\.000/,
        );
        await rpc("panel_liquidacion_pagar", {
          id,
          pagos: [
            { metodoPagoId: ID.efectivo, monto: 20000 },
            { metodoPagoId: ID.nequi, monto: 3000 },
          ],
        });
        const l = await rpc<Liquidacion>("panel_liquidacion", { id });
        expect(l).toMatchObject({ estado: "pagada", pagado: 23000 });
        const caja = await rpc<{ caja: { resumen: { liquidaciones: number } } }>("panel_caja");
        expect(caja.caja.resumen.liquidaciones).toBe(20000);
        expect((await falla("panel_liquidacion_anular", { id, motivo: "Se hizo mal" })).message).toMatch(/pagos/);
        // Lo liquidado ya no se vuelve a liquidar ni se anula como venta.
        const pend = (await rpc<Liquidaciones>("panel_liquidaciones")).barberos.find((b) => b.id === ID.barberoA)!;
        expect(pend.pendiente).toMatchObject({ servicios: 0, propinas: 0, cargos: 0 });
        expect((await falla("panel_liquidacion_crear", { barberoId: ID.barberoA, desde: dia, hasta: dia })).message).toMatch(
          /cubre parte/,
        );
      },
      periodoDeA,
    );
  });

  it("descartar un borrador o anular una aprobada deja todo pendiente otra vez", async () => {
    await con(
      DUENO,
      async () => {
        await movimientosDeA();
        const dia = await hoy();
        const pendiente = async () =>
          (await rpc<Liquidaciones>("panel_liquidaciones")).barberos.find((b) => b.id === ID.barberoA)!.pendiente;
        let { id } = await rpc<{ id: string }>("panel_liquidacion_crear", { barberoId: ID.barberoA, desde: dia, hasta: dia });
        expect((await pendiente()).servicios).toBe(0);
        await rpc("panel_liquidacion_descartar", { id });
        expect(await pendiente()).toMatchObject({ servicios: 33000, cargos: 15000 });
        ({ id } = await rpc<{ id: string }>("panel_liquidacion_crear", { barberoId: ID.barberoA, desde: dia, hasta: dia }));
        await rpc("panel_liquidacion_aprobar", { id });
        await rpc("panel_liquidacion_anular", { id, motivo: "Faltó un vale" });
        expect(await pendiente()).toMatchObject({ servicios: 33000, propinas: 3000, cargos: 15000 });
      },
      periodoDeA,
    );
  });

  it("el barbero ve lo suyo pendiente pero no liquida", async () => {
    await con(A, async () => {
      const r = await rpc<Liquidaciones>("panel_liquidaciones");
      expect(r.barberos.map((b) => b.id)).toEqual([ID.barberoA]);
      expect((await falla("panel_liquidacion_crear", { barberoId: ID.barberoA, desde: "2026-12-01", hasta: "2026-12-01" })).code).toBe(
        "42501",
      );
      expect((await falla("panel_cargo_crear", { barberoId: ID.barberoA, tipo: "otro", monto: 1, concepto: "Nada" })).code).toBe("42501");
    });
  });
});

describe("reportes", () => {
  it("solo el dueño; totales, barberos, servicios y medios de pago del rango", async () => {
    await con(DUENO, async () => {
      const r = await rpc<{
        totales: { ventas: number; vendido: number; comisiones: number; utilidadBruta: number };
        porBarbero: { nombre: string }[];
        porMetodo: { metodo: string; total: number }[];
        porMes: unknown[];
        clientes: { nuevos: number; recurrentes: number };
      }>("panel_reportes", { desde: "2026-12-10", hasta: "2026-12-10" });
      expect(r.totales).toMatchObject({ ventas: 2, vendido: 55000, comisiones: 33000, utilidadBruta: 22000 });
      expect(r.porBarbero).toHaveLength(2);
      expect(r.porMetodo).toEqual(
        expect.arrayContaining([
          { metodo: "Efectivo", total: 40000, pagos: 1 },
          { metodo: "Nequi", total: 20000, pagos: 1 },
        ]),
      );
      expect(r.porMes).toHaveLength(12);
      expect(r.clientes).toMatchObject({ nuevos: 2, recurrentes: 0 });
      const mes = await rpc<{ desde: string; proyeccion: unknown }>("panel_reportes");
      expect(mes.desde.endsWith("-01")).toBe(true);
      expect(mes.proyeccion).not.toBeNull();
    });
    await con(A, async () => {
      expect((await falla("panel_reportes")).code).toBe("42501");
    });
  });
});
