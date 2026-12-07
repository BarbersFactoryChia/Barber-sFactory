/**
 * Funciones del panel: quién puede qué (dueño, barbero, otro barbero, contraseña temporal,
 * visitante), la agenda, las acciones sobre citas, bloqueos, horarios, clientes del mostrador y el
 * cobro de la visita con su comisión, inventario, propina, pagos, caja y vale.
 *
 * Cada prueba corre en una transacción que se deshace. Las fechas de agendar son relativas a hoy en
 * Colombia.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearBaseDePrueba, error, filas, ID, valor } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

type Quien = string | null; // id del usuario; null = visitante sin sesión

async function ser(quien: Quien) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: quien, role: quien ? "authenticated" : "anon" }),
  ]);
  await db.exec(`set local role ${quien ? "authenticated" : "anon"}`);
}

/** Prepara datos como administrador, luego actúa como `quien`; al final todo se deshace. */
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
const B = ID.usuarioBarberoB;

const fechaDesdeHoy = (dias: number) =>
  valor<string>(db, `select ((now() at time zone 'America/Bogota')::date + $1::int)::text`, [dias]);

/** Horario de 9:00 a 12:00 todos los días para A y B, sin las citas de ejemplo. */
async function conHorario() {
  await db.query(`update public.citas set estado = 'cancelada', cancelada_en = now(), cancelada_por = 'negocio'`);
  await db.query(
    `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
     select $1, b, d, '09:00', '12:00' from unnest($2::uuid[]) b cross join generate_series(0, 6) d`,
    [ID.negocio, [ID.barberoA, ID.barberoB]],
  );
}

type Cita = {
  id: string;
  barberoId: string;
  inicio: string;
  estado: string;
  servicios: { id: string; nombre: string; precio: number }[];
  cliente: { id: string; nombre: string; telefonoFinal: string; whatsapp: string | null } | null;
  venta: { numero: number; total: number } | null;
};
type Agenda = { fecha: string; barberos: { id: string; nombre: string; citas: Cita[]; horario: unknown[] }[] };

describe("quién soy", () => {
  it("dice los roles de cada usuario y avisa de la contraseña temporal", async () => {
    await con(DUENO, async () => {
      expect(await valor(db, "select public.panel_yo()")).toMatchObject({ dueno: true, barbero: null, usuario: "dueno" });
    });
    await con(A, async () => {
      expect(await valor(db, "select public.panel_yo()")).toMatchObject({
        dueno: false,
        barbero: { id: ID.barberoA },
        debeCambiarContrasena: false,
      });
    });
    await con(ID.usuarioTemporal, async () => {
      expect(await valor(db, "select public.panel_yo()")).toMatchObject({ debeCambiarContrasena: true });
    });
    await con(ID.usuarioInactivo, async () => {
      expect(await valor(db, "select public.panel_yo()")).toBeNull();
    });
  });

  it("nadie sin sesión llama las funciones del panel, y el servidor registra el equipo", async () => {
    await con(null, async () => {
      for (const f of ["panel_agenda", "panel_cobrar", "panel_clientes_buscar"]) {
        expect((await falla(f)).code, f).toBe("42501");
      }
      expect((await error(db, "select public.panel_yo()")).code).toBe("42501");
    });
    await con(DUENO, async () => {
      expect((await falla("equipo_registrar")).code).toBe("42501");
    });
  });

  it("con la contraseña temporal no se ve ni se cambia nada", async () => {
    await con(ID.usuarioTemporal, async () => {
      expect((await falla("panel_agenda")).code).toBe("42501");
      expect((await falla("panel_clientes_buscar", { q: "cliente" })).code).toBe("42501");
    });
  });
});

describe("agenda", () => {
  it("el dueño ve a todos los barberos activos; el barbero, solo su agenda", async () => {
    await con(DUENO, async () => {
      const a = await rpc<Agenda>("panel_agenda", { fecha: "2026-12-10" });
      expect(a.barberos.map((b) => b.nombre)).toEqual(["Barbero A", "Barbero B", "Barbero C"]);
      expect(a.barberos[0]!.citas.map((c) => c.id)).toEqual([ID.citaA]);
    });
    await con(A, async () => {
      const a = await rpc<Agenda>("panel_agenda", { fecha: "2026-12-10" });
      expect(a.barberos.map((b) => b.id)).toEqual([ID.barberoA]);
      const cita = a.barberos[0]!.citas[0]!;
      expect(cita.servicios.map((s) => s.nombre)).toEqual(["Corte"]);
      // Del celular solo los últimos 4 dígitos, y el enlace de WhatsApp para recordarle la cita.
      expect(cita.cliente).toMatchObject({ nombre: "Cliente Uno Prueba", telefonoFinal: "0001", whatsapp: "573990000001" });
      expect(JSON.stringify(a)).not.toContain(ID.citaB);
    });
  });

  it("las citas canceladas no ocupan la agenda", async () => {
    await con(
      A,
      async () => {
        const a = await rpc<Agenda>("panel_agenda", { fecha: "2026-12-10" });
        expect(a.barberos[0]!.citas).toEqual([]);
      },
      () => db.query(`update public.citas set estado = 'cancelada', cancelada_en = now(), cancelada_por = 'cliente' where id = $1`, [ID.citaA]),
    );
  });
});

describe("acciones sobre una cita", () => {
  it("un barbero no toca las citas de otro", async () => {
    await con(B, async () => {
      expect((await falla("panel_cita_accion", { citaId: ID.citaA, accion: "cancelar" })).code).toBe("42501");
      expect((await falla("panel_cobro_preparar", { citaId: ID.citaA })).code).toBe("42501");
      expect((await falla("panel_cita_mover", { citaId: ID.citaA, inicio: "2026-12-11T10:00:00-05:00" })).code).toBe("42501");
    });
  });

  it("iniciar, deshacer, no llegó y cancelar con motivo", async () => {
    await con(A, async () => {
      const accion = (accion: string, extra: Record<string, unknown> = {}) =>
        rpc<{ cita: Cita }>("panel_cita_accion", { citaId: ID.citaA, accion, ...extra });
      expect((await accion("iniciar")).cita.estado).toBe("en_curso");
      expect((await accion("deshacer")).cita.estado).toBe("reservada");
      expect((await accion("no_llego")).cita.estado).toBe("no_llego");
      expect((await falla("panel_cita_accion", { citaId: ID.citaA, accion: "iniciar" })).message).toMatch(/reservada/);
      await accion("deshacer");
      expect((await accion("cancelar", { motivo: "Avisó que no puede" })).cita.estado).toBe("cancelada");
    });
    const r = await con(DUENO, async () => {
      await rpc("panel_cita_accion", { citaId: ID.citaA, accion: "cancelar", motivo: "Cierre" });
      return filas<{ cancelada_por: string; motivo_cancelacion: string }>(
        db,
        "select cancelada_por, motivo_cancelacion from public.citas where id = $1",
        [ID.citaA],
      );
    });
    expect(r[0]).toEqual({ cancelada_por: "negocio", motivo_cancelacion: "Cierre" });
  });
});

describe("agendar, mover y bloquear", () => {
  it("ofrece horas libres, agenda una cita y no deja dos a la misma hora", async () => {
    const manana = await fechaDesdeHoy(1);
    await con(
      A,
      async () => {
        const h = await rpc<{ horas: { inicio: string; hora: string; precio: number }[] }>("panel_horas", {
          servicios: [ID.corte],
          fecha: manana,
        });
        expect(h.horas[0]).toMatchObject({ hora: "09:00", precio: 35000 });
        const inicio = h.horas[0]!.inicio;
        const r = await rpc<{ cita: Cita }>("panel_cita_crear", {
          clienteId: ID.clienteUno,
          servicios: [ID.corte],
          inicio,
        });
        expect(r.cita).toMatchObject({ barberoId: ID.barberoA, estado: "reservada" });
        expect(
          (await falla("panel_cita_crear", { clienteId: ID.clienteDos, servicios: [ID.barba], inicio })).message,
        ).toMatch(/ya no está libre/);
        // Un barbero no agenda en la agenda de otro.
        expect(
          (await falla("panel_cita_crear", { barberoId: ID.barberoB, clienteId: ID.clienteDos, servicios: [ID.barba], inicio }))
            .code,
        ).toBe("42501");
      },
      conHorario,
    );
  });

  it("mueve una cita a otra hora y el dueño la pasa a otro barbero", async () => {
    const manana = await fechaDesdeHoy(1);
    await con(
      DUENO,
      async () => {
        const h = await rpc<{ horas: { inicio: string }[] }>("panel_horas", {
          barberoId: ID.barberoA,
          servicios: [ID.corte],
          fecha: manana,
        });
        const { cita } = await rpc<{ cita: Cita }>("panel_cita_crear", {
          barberoId: ID.barberoA,
          clienteId: ID.clienteUno,
          servicios: [ID.corte],
          inicio: h.horas[0]!.inicio,
        });
        const otra = h.horas[4]!.inicio;
        const movida = await rpc<{ cita: Cita }>("panel_cita_mover", { citaId: cita.id, inicio: otra, barberoId: ID.barberoB });
        expect(movida.cita).toMatchObject({ barberoId: ID.barberoB });
        expect(new Date(movida.cita.inicio).getTime()).toBe(new Date(otra).getTime());
      },
      conHorario,
    );
  });

  it("no bloquea encima de una cita y solo el dueño cierra todo el negocio", async () => {
    const manana = await fechaDesdeHoy(1);
    await con(
      A,
      async () => {
        const h = await rpc<{ horas: { inicio: string }[] }>("panel_horas", { servicios: [ID.corte], fecha: manana });
        await rpc("panel_cita_crear", { clienteId: ID.clienteUno, servicios: [ID.corte], inicio: h.horas[0]!.inicio });
        const bloqueo = (inicio: string, fin: string, extra: Record<string, unknown> = {}) => ({
          barberoId: ID.barberoA,
          inicio: `${manana}T${inicio}:00-05:00`,
          fin: `${manana}T${fin}:00-05:00`,
          motivo: "Almuerzo",
          ...extra,
        });
        expect((await falla("panel_bloqueo_crear", bloqueo("09:00", "10:00"))).message).toMatch(/Hay 1 cita en ese tramo/);
        const r = await rpc<{ id: string }>("panel_bloqueo_crear", bloqueo("11:00", "12:00"));
        const libres = await rpc<{ horas: { hora: string }[] }>("panel_horas", { servicios: [ID.barba], fecha: manana });
        expect(libres.horas.map((x) => x.hora)).not.toContain("11:00");
        expect((await falla("panel_bloqueo_crear", bloqueo("10:00", "10:30", { barberoId: null }))).code).toBe("42501");
        await rpc("panel_bloqueo_quitar", { bloqueoId: r.id });
      },
      conHorario,
    );
  });

  it("el dueño guarda el horario y los turnos no se cruzan", async () => {
    await con(DUENO, async () => {
      await rpc("panel_horario_guardar", {
        barberoId: ID.barberoSinAcceso,
        aceptaReservas: true,
        franjas: [
          { dia: 1, inicio: "09:00", fin: "13:00" },
          { dia: 1, inicio: "14:00", fin: "19:00" },
        ],
      });
      const h = await rpc<{ barberos: { id: string; franjas: unknown[] }[] }>("panel_horarios");
      expect(h.barberos.find((b) => b.id === ID.barberoSinAcceso)!.franjas).toHaveLength(2);
      expect(
        (
          await falla("panel_horario_guardar", {
            barberoId: ID.barberoSinAcceso,
            aceptaReservas: true,
            franjas: [
              { dia: 2, inicio: "09:00", fin: "13:00" },
              { dia: 2, inicio: "12:00", fin: "19:00" },
            ],
          })
        ).message,
      ).toMatch(/se cruzan/);
    });
    await con(A, async () => {
      expect((await falla("panel_horarios")).code).toBe("42501");
    });
  });
});

describe("clientes en el mostrador", () => {
  it("busca por nombre o celular y del celular solo da los últimos 4 dígitos", async () => {
    await con(A, async () => {
      type R = { clientes: { id: string; nombre: string; telefonoFinal: string | null }[] };
      const porNombre = await rpc<R>("panel_clientes_buscar", { q: "uno prueba" });
      expect(porNombre.clientes[0]).toEqual(expect.objectContaining({ id: ID.clienteUno, telefonoFinal: "0001" }));
      const porTelefono = await rpc<R>("panel_clientes_buscar", { q: "399 000 0001" });
      expect(porTelefono.clientes.map((c) => c.id).sort()).toEqual([ID.clienteUno, ID.clienteDos].sort());
      expect(JSON.stringify(porTelefono)).not.toContain("3990000001");
      const otroNegocio = await rpc<R>("panel_clientes_buscar", { q: "otro prueba" });
      expect(otroNegocio.clientes.map((c) => c.id)).not.toContain(ID.clienteOtro);
      expect((await rpc<R>("panel_clientes_buscar", { q: "u" })).clientes).toEqual([]);
    });
  });

  it("crea un cliente en dos campos y valida el celular", async () => {
    await con(B, async () => {
      expect((await falla("panel_cliente_crear", { nombre: "Cliente Nuevo Prueba", telefono: "123" })).message).toMatch(
        /10 dígitos/,
      );
      const r = await rpc<{ cliente: { id: string; telefonoFinal: string } }>("panel_cliente_crear", {
        nombre: "  Cliente   Nuevo Prueba ",
        telefono: "+57 399 000 0099",
      });
      expect(r.cliente.telefonoFinal).toBe("0099");
      const sinCelular = await rpc<{ cliente: { telefonoFinal: string | null } }>("panel_cliente_crear", {
        nombre: "Cliente Sin Celular",
      });
      expect(sinCelular.cliente.telefonoFinal).toBeNull();
    });
  });

  it("registra la autorización de datos dada en el mostrador", async () => {
    await con(A, async () => {
      await rpc("panel_autorizacion", {
        clienteId: ID.clienteDos,
        decision: "otorgada",
        politica: { version: "1", texto: "Texto de prueba de la política de tratamiento de datos." },
      });
      const c = await rpc<{ cliente: { autorizacion: string } }>("panel_cobro_preparar", { clienteId: ID.clienteDos });
      expect(c.cliente.autorizacion).toBe("otorgada");
    });
  });
});

type Cobro = { venta: { id: string; numero: number; total: number; propina: number; pagado: number } };

describe("cobro de la visita", () => {
  it("prepara el cobro de la cita con el precio del día y la caja", async () => {
    await con(A, async () => {
      const c = await rpc<{
        servicios: { id: string; precio: number }[];
        cita: { servicios: { id: string; precio: number }[] };
        cajaAbierta: boolean;
        barberos: unknown[];
        metodos: { nombre: string }[];
      }>("panel_cobro_preparar", { citaId: ID.citaA });
      expect(c.servicios.find((s) => s.id === ID.corte)!.precio).toBe(35000);
      expect(c.cita.servicios).toEqual([{ id: ID.corte, precio: 35000 }]);
      expect(c.cajaAbierta).toBe(true);
      expect(c.barberos).toEqual([]); // el barbero no elige a otro barbero
      expect(c.metodos.map((m) => m.nombre)).toEqual(["Efectivo", "Nequi"]);
    });
  });

  it("cobra la cita: comisión congelada, propina en efectivo, pagos a la caja y cita completada", async () => {
    await con(A, async () => {
      const r = await rpc<Cobro>("panel_cobrar", {
        citaId: ID.citaA,
        lineas: [{ tipo: "servicio", servicioId: ID.corte, precio: 35000 }],
        propina: { monto: 5000, metodoPagoId: ID.efectivo },
        pagos: [{ metodoPagoId: ID.efectivo, monto: 40000 }],
      });
      expect(r.venta).toMatchObject({ total: 35000, propina: 5000, pagado: 40000 });
      await ser(null);
      await db.exec("reset role");
      const linea = await filas(db, "select comision_tipo, comision_pct::text, comision_monto, precio_catalogo from public.lineas_venta where visita_id = $1", [
        r.venta.id,
      ]);
      expect(linea).toEqual([{ comision_tipo: "porcentaje", comision_pct: "60.00", comision_monto: 21000, precio_catalogo: 35000 }]);
      expect(await valor(db, "select se_liquida from public.propinas where visita_id = $1", [r.venta.id])).toBe(false);
      expect(await valor(db, "select caja_sesion_id from public.pagos where visita_id = $1", [r.venta.id])).toBe(ID.caja);
      expect(await valor(db, "select estado from public.citas where id = $1", [ID.citaA])).toBe("completada");
      await ser(A);
      expect((await falla("panel_cobrar", {
        citaId: ID.citaA,
        lineas: [{ tipo: "servicio", servicioId: ID.corte }],
        pagos: [{ metodoPagoId: ID.efectivo, monto: 35000 }],
      })).message).toMatch(/ya se cobró/);
    });
  });

  it("cliente sin cita con producto: descuenta inventario y pide motivo si cambia el precio", async () => {
    await con(B, async () => {
      const base = {
        clienteId: ID.clienteDos,
        lineas: [
          { tipo: "servicio", servicioId: ID.barba, precio: 15000 },
          { tipo: "producto", productoId: ID.cera, cantidad: 2 },
        ],
        pagos: [{ metodoPagoId: ID.nequi, monto: 65000 }],
      };
      expect((await falla("panel_cobrar", base)).message).toMatch(/motivo del cambio de precio de Barba/);
      const lineas = [{ ...base.lineas[0], motivoPrecio: "Cliente frecuente" }, base.lineas[1]];
      expect((await falla("panel_cobrar", { ...base, lineas, pagos: [{ metodoPagoId: ID.nequi, monto: 60000 }] })).message).toBe(
        "Los pagos suman $ 60.000 y deberían sumar $ 65.000 (venta $ 65.000 más propina $ 0).",
      );
      const r = await rpc<Cobro>("panel_cobrar", { ...base, lineas });
      expect(r.venta.total).toBe(65000);
      await db.exec("reset role");
      const detalle = await filas(
        db,
        `select l.tipo, l.comision_tipo, l.comision_monto, l.motivo_precio, m.cantidad as inventario
           from public.lineas_venta l left join public.movimientos_inventario m on m.linea_venta_id = l.id
          where l.visita_id = $1 order by l.tipo desc`,
        [r.venta.id],
      );
      expect(detalle).toEqual([
        { tipo: "servicio", comision_tipo: "porcentaje", comision_monto: 9000, motivo_precio: "Cliente frecuente", inventario: null },
        { tipo: "producto", comision_tipo: "monto_fijo", comision_monto: 10000, motivo_precio: null, inventario: -2 },
      ]);
    });
  });

  it("pago dividido y vale de la caja", async () => {
    await con(A, async () => {
      const r = await rpc<Cobro>("panel_cobrar", {
        lineas: [{ tipo: "servicio", servicioId: ID.corte }],
        pagos: [
          { metodoPagoId: ID.efectivo, monto: 20000 },
          { metodoPagoId: ID.nequi, monto: 15000 },
        ],
        vale: { monto: 10000 },
      });
      expect(r.venta.total).toBe(35000);
      await db.exec("reset role");
      expect(await valor(db, "select count(*)::int from public.pagos where visita_id = $1", [r.venta.id])).toBe(2);
      expect(
        await filas(db, "select c.tipo, c.monto from public.cargos_barbero c join public.caja_movimientos m on m.id = c.caja_movimiento_id where c.monto = 10000"),
      ).toEqual([{ tipo: "vale", monto: 10000 }]);
    });
  });

  it("sin caja abierta no recibe efectivo, y la caja se abre una sola vez", async () => {
    await con(
      A,
      async () => {
        const cobro = {
          lineas: [{ tipo: "servicio", servicioId: ID.corte }],
          pagos: [{ metodoPagoId: ID.efectivo, monto: 35000 }],
        };
        expect((await falla("panel_cobrar", cobro)).message).toMatch(/caja está cerrada/);
        await rpc("panel_cobrar", { ...cobro, pagos: [{ metodoPagoId: ID.nequi, monto: 35000 }] });
        await rpc("panel_caja_abrir", { base: 50000 });
        expect((await falla("panel_caja_abrir", { base: 50000 })).message).toBe("La caja ya está abierta.");
        await rpc("panel_cobrar", cobro);
      },
      () =>
        db.query(
          `update public.caja_sesiones set estado = 'cerrada', cerrada_en = now(), efectivo_esperado = 0, efectivo_contado = 0 where id = $1`,
          [ID.caja],
        ),
    );
  });

  it("un barbero no cobra a nombre de otro", async () => {
    await con(A, async () => {
      expect(
        (await falla("panel_cobrar", {
          barberoId: ID.barberoB,
          lineas: [{ tipo: "servicio", servicioId: ID.corte }],
          pagos: [{ metodoPagoId: ID.nequi, monto: 35000 }],
        })).code,
      ).toBe("42501");
    });
  });
});

describe("equipo", () => {
  it("solo el dueño ve el equipo", async () => {
    await con(DUENO, async () => {
      const e = await rpc<{ usuarios: { usuario: string }[]; barberosSinUsuario: { id: string }[] }>("panel_equipo");
      expect(e.usuarios.map((u) => u.usuario)).toContain("barbero.a");
      expect(e.barberosSinUsuario.map((b) => b.id)).toEqual([ID.barberoSinAcceso]);
    });
    await con(A, async () => {
      expect((await falla("panel_equipo")).code).toBe("42501");
    });
  });

  it("el servidor registra un usuario nuevo y lo une a un barbero sin usuario", async () => {
    const nuevo = "00000002-0000-4000-8000-000000000099";
    const r = await con(
      null,
      async () => {
        await db.exec("reset role");
        await db.exec("set local role service_role");
        await valor(db, "select public.equipo_registrar($1::jsonb)", [
          JSON.stringify({
            negocioId: ID.negocio,
            usuarioId: nuevo,
            nombre: "Barbero C Prueba",
            usuario: "barbero.c",
            dueno: false,
            barbero: { id: ID.barberoSinAcceso },
          }),
        ]);
        return filas(db, "select u.debe_cambiar_contrasena, b.id as barbero from public.usuarios u join public.barberos b on b.usuario_id = u.id where u.id = $1", [
          nuevo,
        ]);
      },
      () => db.query("insert into auth.users (id) values ($1)", [nuevo]),
    );
    expect(r).toEqual([{ debe_cambiar_contrasena: true, barbero: ID.barberoSinAcceso }]);
  });
});

describe("WhatsApp de cada barbero", () => {
  it("el dueño lo guarda con el horario y el cliente lo ve en su cita", async () => {
    await con(DUENO, async () => {
      await rpc("panel_horario_guardar", { barberoId: ID.barberoA, aceptaReservas: true, whatsapp: "399 000 0002", franjas: [] });
      const h = await rpc<{ barberos: { id: string; whatsapp: string | null }[] }>("panel_horarios");
      expect(h.barberos.find((b) => b.id === ID.barberoA)!.whatsapp).toBe("3990000002");
      expect((await falla("panel_horario_guardar", { barberoId: ID.barberoA, aceptaReservas: true, whatsapp: "12345", franjas: [] })).message).toMatch(
        /10 dígitos/,
      );
      await db.exec("reset role");
      const cita = await valor<{ barbero: { whatsapp: string | null } }>(db, "select privado.reserva_resumen($1)", [ID.citaA]);
      expect(cita.barbero.whatsapp).toBe("573990000002");
      await ser(DUENO);
      await rpc("panel_horario_guardar", { barberoId: ID.barberoA, aceptaReservas: true, whatsapp: "", franjas: [] });
      expect((await rpc<{ barberos: { id: string; whatsapp: string | null }[] }>("panel_horarios")).barberos.find((b) => b.id === ID.barberoA)!.whatsapp).toBeNull();
    });
  });
});

describe("servicios y precios", () => {
  type Servicios = {
    servicios: { id: string; nombre: string; precio: number; barberos: { barberoId: string; hace: boolean; precio: number | null }[] }[];
    temporadas: { id: string; nombre: string }[];
  };
  const base = { descripcion: "", duracionMin: 30, enReservas: true, soloEnTemporada: false, activo: true };
  const enFecha = (servicio: string, barbero: string | null, fecha: string) =>
    valor<{ precio: string; ofrecido: boolean }>(db, "select to_jsonb(x) from privado.servicio_en_fecha($1, $2, $3::date) x", [servicio, barbero, fecha]);

  it("el dueño crea un servicio con lo que cambia por barbero; el barbero no entra", async () => {
    await con(DUENO, async () => {
      const r = await rpc<{ id: string }>("panel_servicio_guardar", {
        ...base,
        id: null,
        nombre: "Corte  niño",
        precio: 25000,
        barberos: [
          { barberoId: ID.barberoA, hace: false, precio: null, duracionMin: null },
          { barberoId: ID.barberoB, hace: true, precio: 28000, duracionMin: 35 },
          { barberoId: ID.barberoSinAcceso, hace: true, precio: 25000, duracionMin: 30 },
        ],
      });
      const s = (await rpc<Servicios>("panel_servicios")).servicios.find((x) => x.id === r.id)!;
      expect(s).toMatchObject({ nombre: "Corte niño", precio: 25000 });
      // Igual al general no se guarda como excepción.
      expect(s.barberos.map((b) => b.barberoId).sort()).toEqual([ID.barberoA, ID.barberoB].sort());
      await db.exec("reset role");
      const hoy = await fechaDesdeHoy(0);
      expect(await enFecha(r.id, ID.barberoA, hoy)).toMatchObject({ ofrecido: false });
      expect(Number((await enFecha(r.id, ID.barberoB, hoy)).precio)).toBe(28000);
      expect(Number((await enFecha(r.id, ID.barberoSinAcceso, hoy)).precio)).toBe(25000);
      await ser(DUENO);
      expect((await falla("panel_servicio_guardar", { ...base, id: null, nombre: "corte niño", precio: 1, barberos: [] })).message).toMatch(
        /ya hay un servicio/i,
      );
      expect((await falla("panel_servicio_guardar", { ...base, id: null, nombre: "Otro", precio: 1, duracionMin: 7, barberos: [] })).message).toMatch(
        /de 5 en 5/,
      );
      expect((await falla("panel_servicio_guardar", { ...base, id: null, nombre: "Otro", precio: 10.5, barberos: [] })).message).toMatch(
        /sin decimales/,
      );
    });
    await con(A, async () => {
      expect((await falla("panel_servicios")).code).toBe("42501");
      expect((await falla("panel_servicio_guardar", { ...base, id: ID.corte, nombre: "Corte", precio: 1, barberos: [] })).code).toBe("42501");
    });
  });

  it("cambia el precio general de un servicio existente", async () => {
    await con(DUENO, async () => {
      await rpc("panel_servicio_guardar", { ...base, id: ID.corte, nombre: "Corte", precio: 38000, duracionMin: 40, barberos: [] });
      expect((await rpc<Servicios>("panel_servicios")).servicios.find((x) => x.id === ID.corte)!.precio).toBe(38000);
    });
  });

  it("una temporada cambia precios y lo que se ofrece, sin cruzarse con otra", async () => {
    await con(DUENO, async () => {
      const t = await rpc<{ id: string }>("panel_temporada_guardar", {
        id: null,
        nombre: "Diciembre",
        desde: "2030-12-01",
        hasta: "2030-12-31",
        servicios: [
          { servicioId: ID.corte, disponible: true, precio: 40000 },
          { servicioId: ID.barba, disponible: false, precio: null },
        ],
      });
      await db.exec("reset role");
      expect(Number((await enFecha(ID.corte, null, "2030-12-15")).precio)).toBe(40000);
      expect(await enFecha(ID.barba, null, "2030-12-15")).toMatchObject({ ofrecido: false });
      expect(Number((await enFecha(ID.corte, null, "2031-01-02")).precio)).toBe(35000);
      await ser(DUENO);
      expect(
        (await falla("panel_temporada_guardar", { id: null, nombre: "Fin de año", desde: "2030-12-24", hasta: "2031-01-06", servicios: [] })).message,
      ).toMatch(/se cruzan/);
      expect(
        (await falla("panel_temporada_guardar", { id: null, nombre: "Al revés", desde: "2031-02-10", hasta: "2031-02-01", servicios: [] })).message,
      ).toMatch(/posterior/);
      await rpc("panel_temporada_borrar", { id: t.id });
      expect((await rpc<Servicios>("panel_servicios")).temporadas).toEqual([]);
    });
  });
});
