/**
 * Fase 3: campañas a mano (cumpleaños de la semana y clientes que no vuelven, solo con autorización
 * de datos) y tarjeta de sellos. Datos ficticios; cada prueba corre en una transacción que se deshace.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearBaseDePrueba, error, ID, TELEFONO_FICTICIO, valor } from "./base-de-prueba";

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

const DUENO = ID.usuarioDueno;
const A = ID.usuarioBarberoA;
const TRES = "00000007-0000-4000-8000-000000000099";

/** Cliente Uno autoriza sus datos y cumple en dos días; Cliente Tres (autorizado) no viene hace 60 días. */
async function preparar() {
  await db.query(
    `update public.clientes
        set cumple_dia = extract(day from (now() at time zone 'America/Bogota')::date + 2),
            cumple_mes = extract(month from (now() at time zone 'America/Bogota')::date + 2)
      where id = $1`,
    [ID.clienteUno],
  );
  await db.query(
    `insert into public.clientes (id, negocio_id, nombre, telefono, origen) values ($1, $2, 'Cliente Tres Prueba', '3990000003', 'panel')`,
    [TRES, ID.negocio],
  );
  await db.query(
    `insert into public.consentimientos (negocio_id, cliente_id, politica_id, decision, canal)
     select $1, c, $2, 'otorgada', 'mostrador' from unnest($3::uuid[]) c`,
    [ID.negocio, ID.politica, [ID.clienteUno, TRES]],
  );
  for (const dias of [100, 60]) {
    const visita = await valor<string>(
      db,
      `insert into public.visitas (negocio_id, fecha, barbero_id, cliente_id)
       values ($1, (now() at time zone 'America/Bogota')::date - $2::int, $3, $4) returning id`,
      [ID.negocio, dias, ID.barberoA, TRES],
    );
    await db.query(
      `insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo)
       values ($1, $2, 'servicio', $3, 'Corte', $4, 35000, 'ninguna')`,
      [ID.negocio, visita, ID.corte, ID.barberoA],
    );
    await db.query(`insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto) values ($1, $2, $3, 35000)`, [
      ID.negocio,
      visita,
      ID.nequi,
    ]);
    await db.query(`update public.visitas set estado = 'cobrada', total = 35000, cobrada_en = now() - make_interval(days => $2) where id = $1`, [
      visita,
      dias,
    ]);
  }
}

type Crecer = {
  cumpleanos: { id: string; enDias: number; enviado: boolean; telefono: string }[];
  cumpleanosSinAutorizar: number;
  noVuelven: { id: string; visitas: number; diasSinVenir: number; frecuenciaDias: number; enviado: boolean }[];
  config: { fidelidadVisitas: number | null };
  fidelidad: { id: string }[];
};

describe("campañas", () => {
  it("cumpleaños de la semana y clientes que no vuelven, solo con autorización y celular válido", async () => {
    await con(
      DUENO,
      async () => {
        const r = await rpc<Crecer>("panel_crecer");
        expect(r.cumpleanos).toEqual([expect.objectContaining({ id: ID.clienteUno, enDias: 2, enviado: false, telefono: TELEFONO_FICTICIO })]);
        expect(r.noVuelven).toEqual([expect.objectContaining({ id: TRES, visitas: 2, diasSinVenir: 60, frecuenciaDias: 40, enviado: false })]);
        await rpc("panel_campana_marcar", { clienteId: ID.clienteUno, tipo: "cumpleanos" });
        await rpc("panel_campana_marcar", { clienteId: ID.clienteUno, tipo: "cumpleanos" });
        expect((await rpc<Crecer>("panel_crecer")).cumpleanos[0]?.enviado).toBe(true);
        expect((await falla("panel_campana_marcar", { clienteId: ID.clienteDos, tipo: "no_vuelve" })).message).toMatch(/autorizado/);
      },
      preparar,
    );
  });

  it("sin autorización no aparece: solo cuenta", async () => {
    await con(
      DUENO,
      async () => {
        const r = await rpc<Crecer>("panel_crecer");
        expect(r.cumpleanos).toEqual([]);
        expect(r.cumpleanosSinAutorizar).toBe(1);
      },
      async () => {
        await preparar();
        await db.query(
          `insert into public.consentimientos (negocio_id, cliente_id, politica_id, decision, canal) values ($1, $2, $3, 'revocada', 'mostrador')`,
          [ID.negocio, ID.clienteUno, ID.politica],
        );
      },
    );
  });

  it("solo el dueño", async () => {
    await con(A, async () => {
      expect((await falla("panel_crecer")).code).toBe("42501");
      expect((await falla("panel_crecer_config", { diasSinVolver: 45 })).code).toBe("42501");
    });
  });
});

type Tarjeta = { activa: boolean; visitas?: number; faltan?: number; leToca?: boolean; premio?: string };

describe("tarjeta de sellos", () => {
  it("cuenta las visitas desde que se activa, avisa el premio y registra el canje", async () => {
    await con(DUENO, async () => {
      const { cliente } = await rpc<{ cliente: { id: string } }>("panel_cliente_crear", { nombre: "Cliente Cuatro Prueba" });
      expect(await rpc<Tarjeta>("panel_fidelidad", { clienteId: cliente.id })).toEqual({ activa: false });
      expect((await falla("panel_crecer_config", { visitas: 3, diasSinVolver: 45 })).message).toMatch(/premio/);
      await rpc("panel_crecer_config", { visitas: 3, premio: "Corte gratis", diasSinVolver: 45 });
      const cobrar = () =>
        rpc("panel_cobrar", {
          barberoId: ID.barberoA,
          clienteId: cliente.id,
          lineas: [{ tipo: "servicio", servicioId: ID.barba }],
          pagos: [{ metodoPagoId: ID.nequi, monto: 20000 }],
        });
      await cobrar();
      await cobrar();
      expect(await rpc<Tarjeta>("panel_fidelidad", { clienteId: cliente.id })).toMatchObject({ visitas: 2, faltan: 1, leToca: false });
      expect((await falla("panel_fidelidad_canjear", { clienteId: cliente.id })).message).toMatch(/todavía no/);
      await cobrar();
      expect(await rpc<Tarjeta>("panel_fidelidad", { clienteId: cliente.id })).toMatchObject({ visitas: 3, leToca: true, premio: "Corte gratis" });
      expect((await rpc<Crecer>("panel_crecer")).fidelidad.map((f) => f.id)).toEqual([cliente.id]);
      // El barbero lo canjea desde el cobro.
      await ser(A);
      expect(await rpc<{ premio: string }>("panel_fidelidad_canjear", { clienteId: cliente.id })).toMatchObject({ premio: "Corte gratis" });
      expect(await rpc<Tarjeta>("panel_fidelidad", { clienteId: cliente.id })).toMatchObject({ visitas: 0, faltan: 3, leToca: false });
    });
  });
});
