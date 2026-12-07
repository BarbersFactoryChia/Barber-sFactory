/**
 * Pruebas de las políticas de acceso (RLS): qué ve y qué puede escribir cada rol.
 * Incluye el caso del brief: "un barbero intenta leer los datos de otro".
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { como, crearBaseDePrueba, error, filas, ID, valor, type Sesion } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

const anon: Sesion = { rol: "anon" };
const dueno: Sesion = { rol: "authenticated", usuarioId: ID.usuarioDueno };
const barberoA: Sesion = { rol: "authenticated", usuarioId: ID.usuarioBarberoA };
const barberoB: Sesion = { rol: "authenticated", usuarioId: ID.usuarioBarberoB };
const duenoOtro: Sesion = { rol: "authenticated", usuarioId: ID.usuarioDuenoOtro };
const inactivo: Sesion = { rol: "authenticated", usuarioId: ID.usuarioInactivo };
const temporal: Sesion = { rol: "authenticated", usuarioId: ID.usuarioTemporal };

const contar = (tabla: string, donde = "true", params: unknown[] = []) =>
  valor<number>(db, `select count(*)::int from public.${tabla} where ${donde}`, params);

async function tablasPublicas(): Promise<string[]> {
  const r = await filas<{ t: string }>(
    db,
    `select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v') order by 1`,
  );
  return r.map((x) => x.t);
}

describe("visitante sin sesión (anon)", () => {
  it("no puede leer ninguna tabla", async () => {
    const tablas = await tablasPublicas();
    await como(db, anon, async () => {
      for (const tabla of tablas) {
        const e = await error(db, `select 1 from public.${tabla} limit 1`);
        expect(e.code, tabla).toBe("42501");
      }
    });
  });

  it("no puede crear citas ni clientes", async () => {
    await como(db, anon, async () => {
      const e1 = await error(
        db,
        `insert into public.clientes (negocio_id, nombre, origen) values ($1, 'Intruso', 'reserva')`,
        [ID.negocio],
      );
      expect(e1.code).toBe("42501");
      const e2 = await error(db, `select privado.mi_negocio()`);
      expect(e2.code).toBe("42501");
    });
  });
});

describe("dueño", () => {
  it("ve todo lo de su negocio", async () => {
    await como(db, dueno, async () => {
      expect(await contar("visitas")).toBe(2);
      expect(await contar("barberos")).toBe(4);
      expect(await contar("clientes")).toBe(2);
      expect(await contar("caja_sesiones")).toBe(1);
      expect(await contar("pagos")).toBe(2);
      expect(await contar("productos_costos")).toBe(1);
      expect(await contar("liquidaciones")).toBe(2);
      expect(await contar("auditoria")).toBeGreaterThan(0);
      expect(await valor(db, `select stock from public.stock_productos where producto_id = $1`, [ID.cera])).toBe(10);
    });
  });

  it("no ve nada de otro negocio", async () => {
    await como(db, dueno, async () => {
      expect(await contar("visitas", "negocio_id = $1", [ID.negocioOtro])).toBe(0);
      expect(await contar("clientes", "negocio_id = $1", [ID.negocioOtro])).toBe(0);
      expect(await contar("servicios", "negocio_id = $1", [ID.negocioOtro])).toBe(0);
      expect(await contar("negocios", "id = $1", [ID.negocioOtro])).toBe(0);
      expect(await contar("auditoria", "negocio_id = $1", [ID.negocioOtro])).toBe(0);
    });
    await como(db, duenoOtro, async () => {
      expect(await contar("visitas")).toBe(1);
      expect(await contar("clientes")).toBe(1);
      expect(await contar("visitas", "negocio_id = $1", [ID.negocio])).toBe(0);
    });
  });

  it("no puede crear datos en otro negocio", async () => {
    await como(db, duenoOtro, async () => {
      const e = await error(
        db,
        `insert into public.servicios (negocio_id, nombre, duracion_min, precio) values ($1, 'Intruso', 30, 1000)`,
        [ID.negocio],
      );
      expect(e.code).toBe("42501");
      expect(e.message).toMatch(/row-level security/);
    });
  });

  it("gestiona el catálogo y la configuración", async () => {
    await como(db, dueno, async () => {
      await db.query(
        `insert into public.servicios (negocio_id, nombre, duracion_min, precio) values ($1, 'Corte VIP', 60, 50000)`,
        [ID.negocio],
      );
      await db.query(`update public.servicios set precio = 37000 where id = $1`, [ID.corte]);
      await db.query(`update public.negocios set reserva_dias_max = 30 where id = $1`, [ID.negocio]);
      expect(await valor(db, `select precio from public.servicios where id = $1`, [ID.corte])).toBe(37000);
      expect(await valor(db, `select reserva_dias_max from public.negocios where id = $1`, [ID.negocio])).toBe(30);
    });
  });

  it("no escribe directamente en tablas de dinero: eso va por funciones que validan", async () => {
    await como(db, dueno, async () => {
      const e1 = await error(
        db,
        `insert into public.visitas (negocio_id, fecha, barbero_id) values ($1, current_date, $2)`,
        [ID.negocio, ID.barberoA],
      );
      expect(e1.code).toBe("42501");
      const e2 = await error(db, `update public.caja_sesiones set base_inicial = 0 where id = $1`, [ID.caja]);
      expect(e2.code).toBe("42501");
      const e3 = await error(db, `delete from public.auditoria`);
      expect(e3.code).toBe("42501");
      const e4 = await error(db, `update public.negocios set ultimo_numero_visita = 0 where id = $1`, [ID.negocio]);
      expect(e4.code).toBe("42501");
    });
  });

  it("no puede marcar a mano la autorización de datos de un cliente", async () => {
    await como(db, dueno, async () => {
      const e = await error(
        db,
        `update public.clientes set autorizacion_estado = 'otorgada' where id = $1`,
        [ID.clienteUno],
      );
      expect(e.code).toBe("42501");
    });
  });
});

describe("barbero", () => {
  it("ve el catálogo de su negocio", async () => {
    await como(db, barberoA, async () => {
      expect(await contar("servicios")).toBe(2);
      expect(await contar("productos")).toBe(1);
      expect(await contar("metodos_pago")).toBe(2);
    });
  });

  it("ve solo lo suyo", async () => {
    await como(db, barberoA, async () => {
      expect(await contar("citas")).toBe(1);
      expect(await contar("visitas")).toBe(1);
      expect(await contar("lineas_venta")).toBe(1);
      expect(await contar("propinas")).toBe(1);
      expect(await contar("cargos_barbero")).toBe(1);
      expect(await contar("barberos")).toBe(1);
      expect(await contar("cita_servicios")).toBe(1);
    });
  });

  it("un barbero intenta leer los datos de otro y no ve nada", async () => {
    await como(db, barberoA, async () => {
      for (const tabla of [
        "citas", "visitas", "lineas_venta", "propinas", "cargos_barbero",
        "liquidaciones", "barbero_servicios", "horarios_barbero",
      ]) {
        expect(await contar(tabla, "barbero_id = $1", [ID.barberoB]), tabla).toBe(0);
      }
      // Ni siquiera su ficha (comisión, arriendo).
      expect(await contar("barberos", "id = $1", [ID.barberoB])).toBe(0);
      expect(await contar("cita_servicios", "cita_id = $1", [ID.citaB])).toBe(0);
      expect(await contar("liquidacion_conceptos", "liquidacion_id = $1", [ID.liquidacionB])).toBe(0);
    });
  });

  it("no ve caja, clientes, pagos, costos, inventario, auditoría ni importaciones", async () => {
    await como(db, barberoA, async () => {
      for (const tabla of [
        "caja_sesiones", "caja_movimientos", "clientes", "clientes_sugerencias_fusion", "consentimientos",
        "pagos", "productos_costos", "lineas_venta_costos", "movimientos_inventario", "stock_productos",
        "auditoria", "importaciones", "importacion_incidencias", "importacion_filas", "importacion_mapeos",
        "campanas_envios",
      ]) {
        expect(await contar(tabla), tabla).toBe(0);
      }
      // Solo su propio usuario; no el de los demás.
      expect(await contar("usuarios")).toBe(1);
      expect(await contar("usuario_roles")).toBe(1);
    });
  });

  it("ve su liquidación solo cuando está aprobada, no el borrador", async () => {
    await como(db, barberoA, async () => {
      expect(await contar("liquidaciones")).toBe(0); // la de A está en borrador
    });
    await como(db, barberoB, async () => {
      expect(await contar("liquidaciones")).toBe(1); // la de B está aprobada
      expect(await contar("liquidacion_conceptos")).toBe(1);
    });
  });

  it("no puede escribir en tablas de dinero ni en el catálogo", async () => {
    await como(db, barberoA, async () => {
      const e1 = await error(
        db,
        `insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto) values ($1, $2, $3, 1000)`,
        [ID.negocio, ID.visitaA, ID.efectivo],
      );
      expect(e1.code).toBe("42501");
      const e2 = await error(
        db,
        `insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto) values ($1, $2, 'gasto', 1000, 'x')`,
        [ID.negocio, ID.caja],
      );
      expect(e2.code).toBe("42501");
      const e3 = await error(
        db,
        `insert into public.servicios (negocio_id, nombre, duracion_min, precio) values ($1, 'Corte gratis', 30, 0)`,
        [ID.negocio],
      );
      expect(e3.code).toBe("42501");
    });
  });

  it("no puede cambiarse la comisión ni los precios", async () => {
    await como(db, barberoA, async () => {
      await db.query(`update public.barberos set comision_servicios_pct = 100 where id = $1`, [ID.barberoA]);
      await db.query(`update public.servicios set precio = 1 where id = $1`, [ID.corte]);
      // Las políticas no le dejan tocar ninguna fila: la actualización no afecta nada.
      expect(await valor(db, `select comision_servicios_pct::text from public.barberos where id = $1`, [ID.barberoA])).toBe("60.00");
    });
    expect(await valor(db, `select precio from public.servicios where id = $1`, [ID.corte])).toBe(35000);
  });
});

describe("usuarios sin acceso", () => {
  it("un usuario desactivado no ve nada", async () => {
    await como(db, inactivo, async () => {
      expect(await contar("servicios")).toBe(0);
      expect(await contar("visitas")).toBe(0);
      expect(await contar("negocios")).toBe(0);
    });
  });

  it("con la contraseña temporal solo ve su propio usuario, hasta cambiarla", async () => {
    await como(db, temporal, async () => {
      expect(await contar("usuarios")).toBe(1);
      expect(await contar("servicios")).toBe(0);
      expect(await contar("clientes")).toBe(0);
      expect(await contar("visitas")).toBe(0);
    });
  });
});
