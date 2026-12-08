/**
 * Caja diaria (movimientos, vales, anulaciones, cierre con faltante), ventas del día con su anulación
 * y clientes (lista, ficha, notas y fusión de duplicados). Todo con datos ficticios; cada prueba corre
 * en una transacción que se deshace.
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

type Resumen = { base: number; ventasEfectivo: number; propinasEfectivo: number; vales: number; gastos: number; esperado: number };
type Mov = { id: string; tipo: string; monto: number; barbero: { nombre: string } | null; puedeAnular: boolean; anulado: boolean };
type Caja = { caja: { id: string; estado: string; resumen: Resumen; movimientos: Mov[] } | null; historial: unknown[]; barberos: unknown[] };

describe("caja diaria", () => {
  it("calcula lo esperado: base + ventas en efectivo − propinas en efectivo − vales − gastos", async () => {
    await con(DUENO, async () => {
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.resumen).toMatchObject({ base: 100000, ventasEfectivo: 40000, vales: 30000, esperado: 110000 });
      expect(r.barberos).toHaveLength(3);
    });
    // La propina en efectivo se le entrega al barbero: sale del cajón.
    await con(DUENO, async () => {
      await rpc("panel_cobrar", {
        barberoId: ID.barberoA,
        lineas: [{ tipo: "servicio", servicioId: ID.corte }],
        propina: { monto: 5000, metodoPagoId: ID.efectivo },
        pagos: [{ metodoPagoId: ID.efectivo, monto: 40000 }],
      });
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.resumen).toMatchObject({ ventasEfectivo: 80000, propinasEfectivo: 5000, esperado: 145000 });
    });
  });

  it("al barbero no le dice de qué otro barbero es un vale, y solo se puede dar vales a sí mismo", async () => {
    await con(B, async () => {
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.movimientos[0]).toMatchObject({ tipo: "vale", monto: 30000, barbero: null, puedeAnular: false });
      expect(r.barberos).toHaveLength(1);
      expect(r.historial).toEqual([]);
      expect((await falla("panel_caja_movimiento", { tipo: "vale", monto: 10000, barberoId: ID.barberoA })).code).toBe("42501");
      await rpc("panel_caja_movimiento", { tipo: "vale", monto: 10000 });
      const cargo = await admin<{ tipo: string; monto: number }>(
        `select to_jsonb(c) from public.cargos_barbero c where barbero_id = $1 and creado_en = now()`,
        [ID.barberoB],
      );
      expect(cargo).toMatchObject({ tipo: "vale", monto: 10000 });
    });
    await con(A, async () => {
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.movimientos[0]?.barbero).toMatchObject({ nombre: "Barbero A" });
    });
  });

  it("un gasto pide concepto y monto en pesos enteros", async () => {
    await con(A, async () => {
      expect((await falla("panel_caja_movimiento", { tipo: "gasto", monto: 5000 })).message).toMatch(/concepto/);
      expect((await falla("panel_caja_movimiento", { tipo: "gasto", monto: "5000.5", concepto: "Café" })).message).toMatch(/enteros/);
      await rpc("panel_caja_movimiento", { tipo: "gasto", monto: 8000, concepto: "Toallas" });
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.resumen).toMatchObject({ gastos: 8000, esperado: 102000 });
    });
  });

  it("anula un movimiento con motivo (el dueño o quien lo registró) y con él, el vale", async () => {
    await con(B, async () => {
      expect((await falla("panel_caja_anular", { movimientoId: ID.valeA, motivo: "Se registró mal" })).code).toBe("42501");
    });
    await con(DUENO, async () => {
      expect((await falla("panel_caja_anular", { movimientoId: ID.valeA, motivo: "no" })).message).toMatch(/motivo/);
      await rpc("panel_caja_anular", { movimientoId: ID.valeA, motivo: "Se registró dos veces" });
      expect(await admin(`select anulado_en is not null from public.cargos_barbero where id = $1`, [ID.cargoValeA])).toBe(true);
      await ser(DUENO);
      const r = await rpc<Caja>("panel_caja");
      expect(r.caja?.resumen.esperado).toBe(140000);
    });
  });

  it("no anula un vale que ya está en una liquidación", async () => {
    await con(
      DUENO,
      async () => {
        expect((await falla("panel_caja_anular", { movimientoId: ID.valeA, motivo: "Se registró dos veces" })).message).toMatch(
          /liquidación/,
        );
      },
      () => db.query(`update public.cargos_barbero set liquidacion_id = $1 where id = $2`, [ID.liquidacionA, ID.cargoValeA]),
    );
  });

  it("cierra con el conteo: la diferencia se explica y el faltante se puede cargar a un barbero", async () => {
    await con(DUENO, async () => {
      expect((await falla("panel_caja_cerrar", { contado: 100000 })).message).toMatch(/no cuadra por \$ 10\.000/);
      const r = await rpc<{ diferencia: number }>("panel_caja_cerrar", {
        contado: 100000,
        observaciones: "Faltaron 10.000 en el cajón",
        faltanteBarberoId: ID.barberoB,
      });
      expect(r.diferencia).toBe(-10000);
      const cargo = await admin<{ tipo: string; monto: number; concepto: string }>(
        `select to_jsonb(c) from public.cargos_barbero c where tipo = 'faltante'`,
      );
      expect(cargo).toMatchObject({ tipo: "faltante", monto: 10000, concepto: "Faltante de caja del 10/12" });
      await ser(DUENO);
      expect((await falla("panel_caja_movimiento", { tipo: "gasto", monto: 1000, concepto: "Café" })).message).toMatch(/cerrada/);
      const caja = await rpc<Caja>("panel_caja");
      expect(caja.caja).toBeNull();
      expect(caja.historial).toHaveLength(1);
      const pasada = await rpc<Caja>("panel_caja", { id: ID.caja });
      expect(pasada.caja).toMatchObject({ estado: "cerrada" });
    });
  });

  it("si cuadra, cierra sin observaciones; el barbero no ve cajas pasadas ni carga faltantes a otro", async () => {
    await con(A, async () => {
      expect((await falla("panel_caja_cerrar", { contado: 100000, observaciones: "Faltó plata", faltanteBarberoId: ID.barberoB })).code).toBe(
        "42501",
      );
      await rpc("panel_caja_cerrar", { contado: 110000 });
      expect((await falla("panel_caja", { id: ID.caja })).code).toBe("42501");
    });
  });
});

type Ventas = {
  totales: { ventas: number; vendido: number; comisiones: number; utilidadBruta: number | null };
  ventas: { id: string; numero: number; puedeAnular: boolean; liquidada: boolean; cliente: { nombre: string } | null }[];
};

describe("ventas del día", () => {
  it("el dueño ve todas con la utilidad bruta; el barbero, las suyas sin utilidad", async () => {
    await con(DUENO, async () => {
      const r = await rpc<Ventas>("panel_ventas", { fecha: "2026-12-10" });
      expect(r.totales).toEqual({ ventas: 2, vendido: 55000, comisiones: 33000, propinas: 5000, utilidadBruta: 22000 });
      expect(r.ventas.find((v) => v.liquidada)?.puedeAnular).toBe(false);
    });
    await con(A, async () => {
      const r = await rpc<Ventas>("panel_ventas", { fecha: "2026-12-10", barberoId: ID.barberoB });
      expect(r.totales).toMatchObject({ ventas: 1, vendido: 35000, utilidadBruta: null });
      expect(r.ventas.every((v) => !v.puedeAnular)).toBe(true);
    });
  });

  it("solo el dueño anula, con motivo, y no si la venta ya está liquidada", async () => {
    await con(A, async () => {
      expect((await falla("panel_venta_anular", { visitaId: ID.visitaA, motivo: "El cliente no pagó" })).code).toBe("42501");
    });
    await con(DUENO, async () => {
      expect((await falla("panel_venta_anular", { visitaId: ID.visitaB, motivo: "Error al cobrar" })).message).toMatch(/liquidación/);
      const r = await rpc<{ efectivo: number; cajaCerrada: boolean }>("panel_venta_anular", {
        visitaId: ID.visitaA,
        motivo: "Se cobró dos veces",
      });
      expect(r).toMatchObject({ efectivo: 40000, cajaCerrada: false });
      const caja = await rpc<Caja>("panel_caja");
      expect(caja.caja?.resumen.ventasEfectivo).toBe(0);
      const ventas = await rpc<Ventas>("panel_ventas", { fecha: "2026-12-10" });
      expect(ventas.totales).toMatchObject({ ventas: 1, vendido: 20000 });
      expect(await admin(`select anulado_en is not null from public.propinas where id = $1`, [ID.propinaA])).toBe(true);
    });
  });

  it("anular devuelve los productos al inventario", async () => {
    await con(DUENO, async () => {
      const venta = await rpc<{ venta: { id: string } }>("panel_cobrar", {
        barberoId: ID.barberoA,
        lineas: [{ tipo: "producto", productoId: ID.cera, cantidad: 2 }],
        pagos: [{ metodoPagoId: ID.nequi, monto: 50000 }],
      });
      const stock = () => admin<number>(`select stock from public.stock_productos where producto_id = $1`, [ID.cera]);
      expect(await stock()).toBe(8);
      await ser(DUENO);
      await rpc("panel_venta_anular", { visitaId: venta.venta.id, motivo: "Devolvió la cera" });
      expect(await stock()).toBe(10);
    });
  });
});

type Lista = { total: number; duplicados: number; clientes: { id: string; nombre: string; telefono: string | null; visitas: number }[] };
type Ficha = {
  fusionadoEn?: string;
  cliente: { id: string; nombre: string; telefono: string | null; notas: string | null };
  resumen: { visitas: number; gastoTotal: number | null };
  visitas: unknown[];
};

describe("clientes", () => {
  it("el dueño ve a todos los de su negocio; el barbero solo a los que ha atendido, sin el celular", async () => {
    await con(DUENO, async () => {
      const r = await rpc<Lista>("panel_clientes");
      expect(r.clientes.map((c) => c.id).sort()).toEqual([ID.clienteUno, ID.clienteDos].sort());
      expect(r.clientes[0]?.telefono).toMatch(/^399/);
    });
    await con(A, async () => {
      const r = await rpc<Lista>("panel_clientes");
      expect(r.clientes.map((c) => c.id)).toEqual([ID.clienteUno]);
      expect(r.clientes[0]?.telefono).toBeNull();
      expect((await falla("panel_cliente", { id: ID.clienteDos })).code).toBe("42501");
      const ficha = await rpc<Ficha>("panel_cliente", { id: ID.clienteUno });
      expect(ficha.cliente.telefono).toBeNull();
      expect(ficha.resumen).toMatchObject({ visitas: 1, gastoTotal: null });
    });
  });

  it("busca por nombre o por los últimos dígitos", async () => {
    await con(DUENO, async () => {
      expect((await rpc<Lista>("panel_clientes", { q: "dos" })).clientes.map((c) => c.id)).toEqual([ID.clienteDos]);
      expect((await rpc<Lista>("panel_clientes", { q: "0001" })).total).toBe(2);
    });
  });

  it("el barbero solo cambia las notas; el dueño, la ficha completa con validación", async () => {
    await con(A, async () => {
      await rpc("panel_cliente_guardar", { id: ID.clienteUno, nombre: "Otro nombre", notas: "Degradado bajo, máquina 1" });
      expect(await admin(`select nombre || ' | ' || notas from public.clientes where id = $1`, [ID.clienteUno])).toBe(
        "Cliente Uno Prueba | Degradado bajo, máquina 1",
      );
    });
    await con(DUENO, async () => {
      expect(
        (await falla("panel_cliente_guardar", { id: ID.clienteUno, nombre: "Cliente Uno", cumpleDia: 31, cumpleMes: 4 })).message,
      ).toMatch(/cumpleaños/);
      expect((await falla("panel_cliente_guardar", { id: ID.clienteUno, nombre: "Cliente Uno", telefono: "123" })).message).toMatch(
        /celular/,
      );
      await rpc("panel_cliente_guardar", { id: ID.clienteUno, nombre: "Cliente Uno", telefono: "", cumpleDia: 2, cumpleMes: 2 });
      expect(await admin(`select coalesce(telefono, '-') || cumple_dia || cumple_mes from public.clientes where id = $1`, [ID.clienteUno])).toBe(
        "-22",
      );
    });
  });

  it("fusiona duplicados: la ficha suma las ventas de los dos y la sugerencia queda resuelta", async () => {
    const [a, b] = [ID.clienteUno, ID.clienteDos].sort();
    await con(
      DUENO,
      async () => {
        expect((await rpc<Lista>("panel_clientes")).duplicados).toBe(1);
        const d = await rpc<{ total: number; sugerencias: { id: string }[] }>("panel_duplicados");
        expect(d.total).toBe(1);
        await rpc("panel_fusionar", { conservarId: ID.clienteUno, fusionarId: ID.clienteDos });
        const ficha = await rpc<Ficha>("panel_cliente", { id: ID.clienteUno });
        expect(ficha.resumen).toMatchObject({ visitas: 2, gastoTotal: 55000 });
        expect(await rpc<Ficha>("panel_cliente", { id: ID.clienteDos })).toEqual({ fusionadoEn: ID.clienteUno });
        expect((await rpc<{ total: number }>("panel_duplicados")).total).toBe(0);
        expect((await rpc<Lista>("panel_clientes")).clientes.map((c) => c.id)).toEqual([ID.clienteUno]);
        expect(await admin(`select cliente_id from public.citas where id = $1`, [ID.citaB])).toBe(ID.clienteUno);
      },
      () =>
        db.query(
          `insert into public.clientes_sugerencias_fusion (negocio_id, cliente_a_id, cliente_b_id, motivo, puntaje)
           values ($1, $2, $3, 'mismo_telefono', 80)`,
          [ID.negocio, a, b],
        ),
    );
    await con(A, async () => {
      expect((await falla("panel_duplicados")).code).toBe("42501");
      expect((await falla("panel_fusionar", { conservarId: ID.clienteUno, fusionarId: ID.clienteDos })).code).toBe("42501");
    });
  });
});
