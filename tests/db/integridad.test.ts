/**
 * Reglas que la base de datos hace cumplir sin importar quién escriba (incluido el servidor con la
 * llave secreta): agenda sin cruces, ventas cobradas intocables, auditoría, una sola caja abierta,
 * liquidaciones sin dobles pagos y autorización de datos para campañas.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { como, comoAdministrador, crearBaseDePrueba, error, filas, ID, TELEFONO_FICTICIO, valor } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

const servidor = { rol: "service_role" as const };

async function nuevaCita(barbero: string, inicio: string, duracion = 30, margen = 5, estado = "reservada") {
  const cancelada = estado === "cancelada";
  return db.query(
    `insert into public.citas (negocio_id, barbero_id, inicio, duracion_min, margen_min, estado, origen, cancelada_en, cancelada_por)
     values ($1, $2, $3, $4, $5, $6, 'panel', $7, $8) returning id`,
    [ID.negocio, barbero, inicio, duracion, margen, estado, cancelada ? new Date() : null, cancelada ? "cliente" : null],
  );
}

describe("agenda sin dobles reservas", () => {
  // La cita de A del 10 de diciembre ocupa 10:00 a 10:45 (40 min + 5 de margen).
  it("rechaza una cita que se cruza con otra del mismo barbero", async () => {
    await como(db, servidor, async () => {
      const e = await error(
        db,
        `insert into public.citas (negocio_id, barbero_id, inicio, duracion_min, margen_min, origen)
         values ($1, $2, '2026-12-10 10:30-05', 30, 5, 'web')`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.code).toBe("23P01");
    });
  });

  it("respeta el margen entre citas y deja reservar justo cuando termina", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.citas (negocio_id, barbero_id, inicio, duracion_min, origen)
         values ($1, $2, '2026-12-10 10:40-05', 30, 'web')`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.code).toBe("23P01");
      await nuevaCita(ID.barberoA, "2026-12-10 10:45-05");
    });
  });

  it("otro barbero sí puede tener cita a la misma hora", async () => {
    await comoAdministrador(db, async () => {
      await nuevaCita(ID.barberoSinAcceso, "2026-12-10 10:00-05");
    });
  });

  it("una cita cancelada libera el espacio", async () => {
    await comoAdministrador(db, async () => {
      await nuevaCita(ID.barberoA, "2026-12-10 10:00-05", 30, 5, "cancelada");
      await db.query(
        `update public.citas set estado = 'cancelada', cancelada_en = now(), cancelada_por = 'cliente' where id = $1`,
        [ID.citaA],
      );
      await nuevaCita(ID.barberoA, "2026-12-10 10:00-05");
    });
  });

  it("no se puede mover una cita encima de otra", async () => {
    await comoAdministrador(db, async () => {
      await nuevaCita(ID.barberoA, "2026-12-10 11:00-05");
      const e = await error(db, `update public.citas set inicio = '2026-12-10 10:50-05' where id = $1`, [ID.citaA]);
      expect(e.code).toBe("23P01");
    });
  });

  it("el tramo ocupado lo calcula la base, no quien escribe", async () => {
    await comoAdministrador(db, async () => {
      await db.query(`update public.citas set ocupa = tstzrange(now(), now() + interval '1 minute') where id = $1`, [ID.citaA]);
      const ocupa = await valor<string>(
        db,
        `select (upper(ocupa) - lower(ocupa))::text from public.citas where id = $1`,
        [ID.citaA],
      );
      expect(ocupa).toBe("00:45:00");
    });
  });

  it("los horarios de un barbero no se pueden cruzar el mismo día", async () => {
    await comoAdministrador(db, async () => {
      await db.query(
        `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
         values ($1, $2, 1, '09:00', '13:00'), ($1, $2, 1, '14:00', '19:00')`,
        [ID.negocio, ID.barberoA],
      );
      const e = await error(
        db,
        `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
         values ($1, $2, 1, '12:00', '15:00')`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.code).toBe("23P01");
    });
  });
});

describe("clientes", () => {
  it("el teléfono no es único: una familia puede compartirlo", async () => {
    expect(
      await valor<number>(db, `select count(*)::int from public.clientes where telefono = $1`, [TELEFONO_FICTICIO]),
    ).toBe(2);
  });

  it("normaliza el teléfono y marca si es un celular válido", async () => {
    await comoAdministrador(db, async () => {
      const r = await filas<{ telefono: string | null; telefono_valido: boolean }>(
        db,
        `insert into public.clientes (negocio_id, nombre, telefono, origen) values
           ($1, '  Cliente   Tres  ', '+57 399-000-0003', 'panel'),
           ($1, 'Cliente Cuatro', 'no tiene', 'importacion'),
           ($1, 'Cliente Cinco', '399000', 'importacion')
         returning telefono, telefono_valido`,
        [ID.negocio],
      );
      expect(r).toEqual([
        { telefono: "3990000003", telefono_valido: true },
        { telefono: null, telefono_valido: false },
        { telefono: "399000", telefono_valido: false },
      ]);
      expect(await valor(db, `select nombre from public.clientes where telefono = '3990000003'`)).toBe("Cliente Tres");
    });
  });

  it("del cumpleaños guarda día y mes, y rechaza fechas imposibles", async () => {
    await comoAdministrador(db, async () => {
      const e1 = await error(
        db,
        `insert into public.clientes (negocio_id, nombre, cumple_dia, cumple_mes, origen) values ($1, 'X', 31, 2, 'panel')`,
        [ID.negocio],
      );
      expect(e1.code).toBe("23514");
      const e2 = await error(
        db,
        `insert into public.clientes (negocio_id, nombre, cumple_dia, origen) values ($1, 'X', 5, 'panel')`,
        [ID.negocio],
      );
      expect(e2.code).toBe("23514");
      await db.query(
        `insert into public.clientes (negocio_id, nombre, cumple_dia, cumple_mes, origen) values ($1, 'X', 29, 2, 'panel')`,
        [ID.negocio],
      );
    });
  });

  it("los clientes importados quedan con la autorización pendiente", async () => {
    expect(await valor(db, `select autorizacion_estado from public.clientes where id = $1`, [ID.clienteDos])).toBe(
      "pendiente",
    );
  });

  it("registrar un consentimiento actualiza la ficha y el historial no se borra", async () => {
    await comoAdministrador(db, async () => {
      await db.query(
        `insert into public.consentimientos (negocio_id, cliente_id, politica_id, decision, canal, registrado_por)
         values ($1, $2, $3, 'otorgada', 'mostrador', $4)`,
        [ID.negocio, ID.clienteDos, ID.politica, ID.usuarioDueno],
      );
      expect(await valor(db, `select autorizacion_estado from public.clientes where id = $1`, [ID.clienteDos])).toBe(
        "otorgada",
      );
      const e = await error(db, `delete from public.consentimientos`);
      expect(e.message).toMatch(/no se borran/);
    });
  });

  it("no se envían campañas a quien no autorizó sus datos", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.campanas_envios (negocio_id, cliente_id, tipo, periodo) values ($1, $2, 'cumpleanos', '2026')`,
        [ID.negocio, ID.clienteUno],
      );
      expect(e.message).toMatch(/no ha autorizado/);
    });
  });

  it("no se puede referenciar un cliente de otro negocio", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.citas (negocio_id, barbero_id, cliente_id, inicio, duracion_min, origen)
         values ($1, $2, $3, '2026-12-11 09:00-05', 30, 'panel')`,
        [ID.negocio, ID.barberoA, ID.clienteOtro],
      );
      expect(e.code).toBe("23503");
    });
  });
});

describe("ventas", () => {
  async function ventaAbierta(barbero = ID.barberoA): Promise<string> {
    const v = await valor<string>(
      db,
      `insert into public.visitas (negocio_id, fecha, barbero_id) values ($1, '2026-12-10', $2) returning id`,
      [ID.negocio, barbero],
    );
    await db.query(
      `insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo, comision_pct, comision_monto)
       values ($1, $2, 'servicio', $3, 'Corte', $4, 35000, 'porcentaje', 60, 21000)`,
      [ID.negocio, v, ID.corte, barbero],
    );
    return v;
  }

  it("numera las ventas en consecutivo y continúa la numeración importada", async () => {
    await comoAdministrador(db, async () => {
      const antes = await valor<number>(db, `select ultimo_numero_visita from public.negocios where id = $1`, [ID.negocio]);
      expect(antes).toBe(2);
      await db.query(
        `insert into public.visitas (negocio_id, numero, fecha, barbero_id, origen) values ($1, 2521, '2026-12-06', $2, 'importacion')`,
        [ID.negocio, ID.barberoA],
      );
      const v = await valor<number>(
        db,
        `insert into public.visitas (negocio_id, fecha, barbero_id) values ($1, current_date, $2) returning numero`,
        [ID.negocio, ID.barberoA],
      );
      expect(v).toBe(2522);
    });
  });

  it("solo se cobra si el total cuadra con las líneas y los pagos con total más propinas", async () => {
    await comoAdministrador(db, async () => {
      const v = await ventaAbierta();
      const e1 = await error(db, `update public.visitas set estado = 'cobrada', total = 30000, cobrada_en = now() where id = $1`, [v]);
      expect(e1.message).toMatch(/no coincide con la suma de sus líneas/);
      const e2 = await error(db, `update public.visitas set estado = 'cobrada', total = 35000, cobrada_en = now() where id = $1`, [v]);
      expect(e2.message).toMatch(/pagos/);
      // Pago dividido: parte en efectivo y parte por Nequi.
      await db.query(
        `insert into public.pagos (negocio_id, visita_id, metodo_pago_id, monto) values ($1, $2, $3, 20000), ($1, $2, $4, 15000)`,
        [ID.negocio, v, ID.efectivo, ID.nequi],
      );
      await db.query(`update public.visitas set estado = 'cobrada', total = 35000, cobrada_en = now() where id = $1`, [v]);
    });
  });

  it("una venta no nace cobrada: se registra abierta y el cobro pasa por la verificación", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.visitas (negocio_id, fecha, barbero_id, estado, total, cobrada_en)
         values ($1, current_date, $2, 'cobrada', 50000, now())`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.message).toMatch(/abierta/);
    });
  });

  it("no se cobra una venta vacía", async () => {
    await comoAdministrador(db, async () => {
      const v = await valor<string>(
        db,
        `insert into public.visitas (negocio_id, fecha, barbero_id) values ($1, current_date, $2) returning id`,
        [ID.negocio, ID.barberoA],
      );
      const e = await error(db, `update public.visitas set estado = 'cobrada', cobrada_en = now() where id = $1`, [v]);
      expect(e.message).toMatch(/sin servicios ni productos/);
    });
  });

  it("la comisión por porcentaje tiene que estar bien calculada", async () => {
    await comoAdministrador(db, async () => {
      const v = await ventaAbierta();
      const e = await error(
        db,
        `insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo, comision_pct, comision_monto)
         values ($1, $2, 'servicio', $3, 'Barba', $4, 20000, 'porcentaje', 60, 15000)`,
        [ID.negocio, v, ID.barba, ID.barberoA],
      );
      expect(e.code).toBe("23514");
    });
  });

  it("una venta cobrada no se borra, ni siquiera desde el servidor", async () => {
    await como(db, servidor, async () => {
      const e = await error(db, `delete from public.visitas where id = $1`, [ID.visitaA]);
      expect(e.message).toMatch(/no se borra, se anula con un motivo/);
    });
    await comoAdministrador(db, async () => {
      const e = await error(db, `delete from public.visitas where id = $1`, [ID.visitaA]);
      expect(e.message).toMatch(/no se borra/);
      const e2 = await error(db, `truncate public.visitas cascade`);
      expect(e2.message).toMatch(/no se puede vaciar/);
    });
  });

  it("una venta cobrada no se edita: ni su total, ni sus líneas, ni sus pagos", async () => {
    await comoAdministrador(db, async () => {
      const e1 = await error(db, `update public.visitas set total = 1 where id = $1`, [ID.visitaA]);
      expect(e1.message).toMatch(/solo se puede anular/);
      const e2 = await error(db, `update public.lineas_venta set precio_unitario = 1, comision_tipo = 'ninguna', comision_pct = null, comision_monto = 0 where id = $1`, [ID.lineaA]);
      expect(e2.message).toMatch(/no se modifica/);
      const e3 = await error(db, `delete from public.lineas_venta where id = $1`, [ID.lineaA]);
      expect(e3.message).toMatch(/no se borra/);
      const e4 = await error(db, `delete from public.pagos where visita_id = $1`, [ID.visitaA]);
      expect(e4.message).toMatch(/no se borra/);
      const e5 = await error(
        db,
        `insert into public.lineas_venta (negocio_id, visita_id, tipo, producto_id, descripcion, barbero_id, precio_unitario, comision_tipo, comision_monto)
         values ($1, $2, 'producto', $3, 'Cera mate', $4, 25000, 'monto_fijo', 5000)`,
        [ID.negocio, ID.visitaA, ID.cera, ID.barberoA],
      );
      expect(e5.message).toMatch(/venta abierta/);
    });
  });

  it("anular exige motivo, queda auditado con quién y los valores, y la venta anulada ya no cambia", async () => {
    await comoAdministrador(db, async () => {
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: ID.usuarioDueno, role: "authenticated" }),
      ]);
      const e1 = await error(
        db,
        `update public.visitas set estado = 'anulada', anulada_en = now(), motivo_anulacion = 'x' where id = $1`,
        [ID.visitaA],
      );
      expect(e1.code).toBe("23514");
      await db.query(
        `update public.visitas set estado = 'anulada', anulada_en = now(), anulada_por = $2, motivo_anulacion = 'Se cobró dos veces' where id = $1`,
        [ID.visitaA, ID.usuarioDueno],
      );
      const auditoria = await filas<{ usuario_id: string; rol: string; antes: Record<string, unknown>; despues: Record<string, unknown> }>(
        db,
        `select usuario_id, rol, antes, despues from public.auditoria
          where tabla = 'visitas' and registro_id = $1 and accion = 'update'
          order by id desc limit 1`,
        [ID.visitaA],
      );
      expect(auditoria[0]?.usuario_id).toBe(ID.usuarioDueno);
      expect(auditoria[0]?.rol).toBe("authenticated");
      expect(auditoria[0]?.antes).toMatchObject({ estado: "cobrada", motivo_anulacion: null });
      expect(auditoria[0]?.despues).toMatchObject({ estado: "anulada", motivo_anulacion: "Se cobró dos veces" });
      expect(Object.keys(auditoria[0]?.despues ?? {})).not.toContain("actualizado_en");

      const e2 = await error(db, `update public.visitas set motivo_anulacion = 'Otro motivo distinto' where id = $1`, [ID.visitaA]);
      expect(e2.message).toMatch(/anulada/);
    });
  });

  it("la auditoría no se puede editar ni borrar", async () => {
    await comoAdministrador(db, async () => {
      const e1 = await error(db, `update public.auditoria set rol = 'otro'`);
      expect(e1.message).toMatch(/no se puede modificar/);
      const e2 = await error(db, `delete from public.auditoria`);
      expect(e2.message).toMatch(/no se borran/);
    });
  });

  it("una venta abierta sí se puede descartar con su detalle", async () => {
    await comoAdministrador(db, async () => {
      const v = await ventaAbierta();
      await db.query(`delete from public.visitas where id = $1`, [v]);
      expect(await valor<number>(db, `select count(*)::int from public.lineas_venta where visita_id = $1`, [v])).toBe(0);
    });
  });
});

describe("caja", () => {
  it("solo puede haber una caja abierta", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.caja_sesiones (negocio_id, fecha, base_inicial) values ($1, '2026-12-11', 50000)`,
        [ID.negocio],
      );
      expect(e.code).toBe("23505");
      // Otro negocio sí abre la suya.
      await db.query(`insert into public.caja_sesiones (negocio_id, fecha) values ($1, '2026-12-11')`, [ID.negocioOtro]);
    });
  });

  it("calcula la diferencia al cerrar y una caja cerrada no cambia", async () => {
    await comoAdministrador(db, async () => {
      await db.query(
        `update public.caja_sesiones set estado = 'cerrada', cerrada_en = now(), efectivo_esperado = 110000, efectivo_contado = 108000 where id = $1`,
        [ID.caja],
      );
      expect(await valor(db, `select diferencia from public.caja_sesiones where id = $1`, [ID.caja])).toBe(-2000);
      const e1 = await error(db, `update public.caja_sesiones set efectivo_contado = 110000 where id = $1`, [ID.caja]);
      expect(e1.message).toMatch(/ya está cerrada/);
      const e2 = await error(
        db,
        `insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto) values ($1, $2, 'gasto', 5000, 'Jabón')`,
        [ID.negocio, ID.caja],
      );
      expect(e2.message).toMatch(/cerrada/);
      await db.query(`update public.caja_sesiones set observaciones = 'Faltaron 2.000' where id = $1`, [ID.caja]);
    });
  });

  it("un vale necesita barbero y los movimientos se anulan, no se borran", async () => {
    await comoAdministrador(db, async () => {
      const e1 = await error(
        db,
        `insert into public.caja_movimientos (negocio_id, caja_sesion_id, tipo, monto, concepto) values ($1, $2, 'vale', 5000, 'Vale')`,
        [ID.negocio, ID.caja],
      );
      expect(e1.code).toBe("23514");
      const e2 = await error(db, `delete from public.caja_movimientos where id = $1`, [ID.valeA]);
      expect(e2.message).toMatch(/no se borran/);
      const e3 = await error(db, `update public.caja_movimientos set monto = 1 where id = $1`, [ID.valeA]);
      expect(e3.message).toMatch(/no se modifica/);
      await db.query(
        `update public.caja_movimientos set anulado_en = now(), motivo_anulacion = 'Se registró dos veces' where id = $1`,
        [ID.valeA],
      );
    });
  });
});

describe("liquidaciones", () => {
  it("dos liquidaciones vigentes del mismo barbero no cubren los mismos días", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-12-14', '2026-12-27')`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.code).toBe("23P01");
      await db.query(
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-12-15', '2026-12-28')`,
        [ID.negocio, ID.barberoA],
      );
    });
  });

  it("una liquidación no nace aprobada ni pagada", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta, estado, aprobada_en, pagada_en)
         values ($1, $2, '2026-12-15', '2026-12-28', 'pagada', now(), now())`,
        [ID.negocio, ID.barberoA],
      );
      expect(e.message).toMatch(/borrador/);
    });
  });

  it("lo anterior al corte del barbero no se vuelve a liquidar", async () => {
    await comoAdministrador(db, async () => {
      // Todo lo de A es del 10 de diciembre; su corte queda el 11.
      await db.query(`update public.barberos set liquidar_desde = '2026-12-11' where id = $1`, [ID.barberoA]);
      for (const [tabla, id] of [["lineas_venta", ID.lineaA], ["propinas", ID.propinaA], ["cargos_barbero", ID.cargoValeA]]) {
        const e = await error(db, `update public.${tabla} set liquidacion_id = $2 where id = $1`, [id, ID.liquidacionA]);
        expect(e.message, tabla).toMatch(/del 10\/12\/2026, antes del corte/);
      }
      const e1 = await error(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-11-01', '2026-11-30')`,
        [ID.negocio, ID.barberoA],
      );
      expect(e1.message).toMatch(/no puede empezar antes del 11\/12\/2026/);
      const e2 = await error(db, `update public.liquidaciones set observaciones = 'x' where id = $1`, [ID.liquidacionA]);
      expect(e2.message).toMatch(/antes del 11\/12\/2026/);
      await db.query(
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-12-15', '2026-12-28')`,
        [ID.negocio, ID.barberoA],
      );
      // Con el corte el mismo día, lo de ese día sí se liquida.
      await db.query(`update public.barberos set liquidar_desde = '2026-12-10' where id = $1`, [ID.barberoA]);
      await db.query(`update public.lineas_venta set liquidacion_id = $2 where id = $1`, [ID.lineaA, ID.liquidacionA]);
    });
  });

  it("una línea ya liquidada en una liquidación aprobada no pasa a otra", async () => {
    await comoAdministrador(db, async () => {
      const otra = await valor<string>(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-12-15', '2026-12-28') returning id`,
        [ID.negocio, ID.barberoB],
      );
      const e1 = await error(db, `update public.lineas_venta set liquidacion_id = $2 where id = $1`, [ID.lineaB, otra]);
      expect(e1.message).toMatch(/liquidación aprobada/);
      const e2 = await error(db, `update public.lineas_venta set liquidacion_id = null where id = $1`, [ID.lineaB]);
      expect(e2.message).toMatch(/liquidación aprobada/);
    });
  });

  it("no se liquidan líneas de otro barbero ni ventas sin cobrar", async () => {
    await comoAdministrador(db, async () => {
      const borradorB = await valor<string>(
        db,
        `insert into public.liquidaciones (negocio_id, barbero_id, desde, hasta) values ($1, $2, '2026-12-15', '2026-12-28') returning id`,
        [ID.negocio, ID.barberoB],
      );
      const e1 = await error(db, `update public.lineas_venta set liquidacion_id = $2 where id = $1`, [ID.lineaA, borradorB]);
      expect(e1.message).toMatch(/otro barbero/);
      const e3 = await error(db, `update public.lineas_venta set liquidacion_id = $2 where id = $1`, [ID.lineaA, ID.liquidacionB]);
      expect(e3.message).toMatch(/borrador/);
      const v = await valor<string>(
        db,
        `insert into public.visitas (negocio_id, fecha, barbero_id) values ($1, current_date, $2) returning id`,
        [ID.negocio, ID.barberoA],
      );
      const e2 = await error(
        db,
        `insert into public.lineas_venta (negocio_id, visita_id, tipo, servicio_id, descripcion, barbero_id, precio_unitario, comision_tipo, liquidacion_id)
         values ($1, $2, 'servicio', $3, 'Corte', $4, 35000, 'ninguna', $5)`,
        [ID.negocio, v, ID.corte, ID.barberoA, ID.liquidacionA],
      );
      expect(e2.message).toMatch(/ventas cobradas/);
      await db.query(`update public.lineas_venta set liquidacion_id = $2 where id = $1`, [ID.lineaA, ID.liquidacionA]);
    });
  });

  it("una liquidación aprobada queda congelada; al anularla libera sus líneas", async () => {
    await comoAdministrador(db, async () => {
      const e1 = await error(db, `update public.liquidaciones set total_servicios = 99999 where id = $1`, [ID.liquidacionB]);
      expect(e1.message).toMatch(/no se modifica/);
      const e2 = await error(
        db,
        `insert into public.liquidacion_conceptos (negocio_id, liquidacion_id, tipo, descripcion, monto) values ($1, $2, 'ajuste', 'Ajuste', 1000)`,
        [ID.negocio, ID.liquidacionB],
      );
      expect(e2.message).toMatch(/no cambian/);
      const e3 = await error(db, `delete from public.liquidaciones where id = $1`, [ID.liquidacionB]);
      expect(e3.message).toMatch(/Solo se borra una liquidación en borrador/);
      await db.query(
        `update public.liquidaciones set estado = 'anulada', anulada_en = now(), motivo_anulacion = 'Comisión mal calculada' where id = $1`,
        [ID.liquidacionB],
      );
      expect(await valor(db, `select liquidacion_id from public.lineas_venta where id = $1`, [ID.lineaB])).toBeNull();
    });
  });

  it("los pagos de una liquidación solo se registran cuando está aprobada", async () => {
    await comoAdministrador(db, async () => {
      const e = await error(
        db,
        `insert into public.liquidacion_pagos (negocio_id, liquidacion_id, metodo_pago_id, monto) values ($1, $2, $3, 1000)`,
        [ID.negocio, ID.liquidacionA, ID.efectivo],
      );
      expect(e.message).toMatch(/aprobadas/);
      await db.query(
        `insert into public.liquidacion_pagos (negocio_id, liquidacion_id, metodo_pago_id, monto) values ($1, $2, $3, 12000)`,
        [ID.negocio, ID.liquidacionB, ID.nequi],
      );
    });
  });
});

describe("límite de peticiones", () => {
  it("cuenta las peticiones por ventana y corta al pasar el máximo", async () => {
    await comoAdministrador(db, async () => {
      const resultados: boolean[] = [];
      for (let i = 0; i < 4; i++) {
        resultados.push(await valor<boolean>(db, `select privado.consumir_limite('prueba:ip:abc', 3, 600)`));
      }
      expect(resultados).toEqual([true, true, true, false]);
    });
  });
});
