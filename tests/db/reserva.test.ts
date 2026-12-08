/**
 * Reserva pública: horas libres, creación de la cita sin dobles reservas, límites, reconocimiento
 * silencioso del cliente y el enlace de un solo uso para cancelar o mover.
 *
 * Las fechas son relativas a hoy (en Colombia): las reglas de antelación y de días máximos dependen
 * del reloj real de la base. Cada prueba corre en una transacción que se deshace.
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

const servidor: Sesion = { rol: "service_role" };

/** Hash ficticio de 256 bits en hexadecimal. */
const hash = (n: number) => n.toString(16).padStart(64, "0");
const IP = hash(0xa1);
const TEL_HASH = hash(0xb1);

/** Teléfonos ficticios: el prefijo 399 no está asignado a operadores móviles. */
const telefono = (n: number) => `39900001${String(n).padStart(2, "0")}`;

const POLITICA = { version: "prueba-2", texto: "Texto de prueba de la política, versión 2." };

type Hora = { inicio: string; hora: string; precio: number; duracionMin: number };
type Disponibilidad = { ok: true; fecha: string; dias: { fecha: string; libre: boolean }[]; horas: Hora[] };
type Resumen = {
  inicio: string;
  fin: string;
  duracionMin: number;
  estado: string;
  barbero: { slug: string; nombre: string };
  servicios: { id: string; nombre: string; precio: number; duracionMin: number }[];
  total: number;
  cambiosHasta: string;
  puedeCambiar: boolean;
};
type Fallo = { ok: false; error: string; [k: string]: unknown };
/** Respuesta de hora_no_disponible: el error y las horas que siguen libres. */
type HoraTomada = Fallo & Omit<Disponibilidad, "ok">;

async function rpc<T = Record<string, unknown>>(funcion: string, p: Record<string, unknown>): Promise<T> {
  return valor<T>(db, `select public.${funcion}($1::jsonb) as r`, [JSON.stringify(p)]);
}

/** Fecha de Colombia a `dias` de hoy, como 'YYYY-MM-DD'. */
const fechaDesdeHoy = (dias: number) =>
  valor<string>(db, `select ((now() at time zone 'America/Bogota')::date + $1::int)::text`, [dias]);

const a = (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`;
const instante = (texto: string) => new Date(texto).getTime();

/**
 * Barberos A y B atienden todos los días de 9:00 a 12:00; el C no tiene horario. Se cancelan las
 * citas de ejemplo para que no estorben.
 */
async function preparar() {
  await db.query(`update public.citas set estado = 'cancelada', cancelada_en = now(), cancelada_por = 'negocio'`);
  await db.query(
    `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin)
     select $1, b, d, '09:00', '12:00' from unnest($2::uuid[]) b cross join generate_series(0, 6) d`,
    [ID.negocio, [ID.barberoA, ID.barberoB]],
  );
}

const horas = (p: Record<string, unknown>) =>
  rpc<Disponibilidad>("reserva_horas", { negocioId: ID.negocio, ipHash: IP, ...p });

let siguiente = 1;
/** Pide una cita con datos válidos; cada llamada usa un token y un hash de IP nuevos. */
function crear(p: Record<string, unknown>) {
  const n = siguiente++;
  return rpc<{ ok: true; cita: Resumen } | Fallo>("reserva_crear", {
    negocioId: ID.negocio,
    ipHash: hash(0x1000 + n),
    telefonoHash: hash(0x2000 + n),
    tokenHash: hash(0x3000 + n),
    servicios: [ID.corte],
    barbero: "barbero-a",
    nombre: "Cliente Reserva Prueba",
    telefono: telefono(1),
    politica: POLITICA,
    ...p,
  });
}

describe("catálogo de la reserva", () => {
  it("muestra los servicios visibles y los barberos que tienen horario, sin los inactivos", async () => {
    await como(db, servidor, async () => {
      await preparar();
      await db.query(`update public.servicios set visible_en_reservas = false where id = $1`, [ID.barba]);
      const c = await rpc<{
        ok: true;
        reglas: { diasMax: number };
        servicios: { id: string; precio: { desde: number; hasta: number }; minutos: { desde: number } }[];
        barberos: { slug: string; noHace: string[] }[];
      }>("reserva_catalogo", { negocioId: ID.negocio });
      expect(c.ok).toBe(true);
      expect(c.reglas.diasMax).toBe(21);
      expect(c.servicios.map((s) => s.id)).toEqual([ID.corte]);
      expect(c.servicios[0]).toMatchObject({ precio: { desde: 35000, hasta: 35000 }, minutos: { desde: 40 } });
      expect(c.barberos.map((b) => b.slug)).toEqual(["barbero-a", "barbero-b"]);
    });
  });

  it("da el precio como rango cuando cambia por barbero y avisa qué servicio no hace cada uno", async () => {
    await como(db, servidor, async () => {
      await preparar();
      await db.query(
        `insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, precio, hace) values
           ($1, $2, $3, 40000, true), ($1, $2, $4, null, false)`,
        [ID.negocio, ID.barberoA, ID.corte, ID.barba],
      );
      const c = await rpc<{
        servicios: { id: string; precio: { desde: number; hasta: number } }[];
        barberos: { slug: string; noHace: string[] }[];
      }>("reserva_catalogo", { negocioId: ID.negocio });
      expect(c.servicios.find((s) => s.id === ID.corte)?.precio).toEqual({ desde: 35000, hasta: 40000 });
      expect(c.barberos.find((b) => b.slug === "barbero-a")?.noHace).toEqual([ID.barba]);
      expect(c.barberos.find((b) => b.slug === "barbero-b")?.noHace).toEqual([]);
    });
  });

  it("un servicio de temporada aparece solo si su temporada cae dentro de los días de reserva", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const navideno = await valor<string>(
        db,
        `insert into public.servicios (negocio_id, nombre, duracion_min, precio, solo_en_temporada)
         values ($1, 'Corte de temporada', 50, 50000, true) returning id`,
        [ID.negocio],
      );
      const ids = async () =>
        (await rpc<{ servicios: { id: string }[] }>("reserva_catalogo", { negocioId: ID.negocio })).servicios.map((s) => s.id);
      expect(await ids()).not.toContain(navideno);

      const desde = await fechaDesdeHoy(5);
      const hasta = await fechaDesdeHoy(8);
      const temporada = await valor<string>(
        db,
        `insert into public.temporadas (negocio_id, nombre, desde, hasta) values ($1, 'Temporada', $2, $3) returning id`,
        [ID.negocio, desde, hasta],
      );
      await db.query(
        `insert into public.temporada_servicios (negocio_id, temporada_id, servicio_id, disponible) values ($1, $2, $3, true)`,
        [ID.negocio, temporada, navideno],
      );
      expect(await ids()).toContain(navideno);
    });
  });
});

describe("horas libres", () => {
  it("salen del horario del barbero cada 15 minutos, solo donde cabe el servicio", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const r = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(r.ok).toBe(true);
      expect(r.fecha).toBe(dia);
      // Corte de 40 min entre 9:00 y 12:00: la última que cabe es 11:15.
      expect(r.horas.map((h) => h.hora)).toEqual([
        "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00", "11:15",
      ]);
      expect(r.horas[0]).toMatchObject({ precio: 35000, duracionMin: 40 });
      expect(instante(r.horas[0]!.inicio)).toBe(instante(a(dia, "09:00")));

      // Corte + barba (60 min): la última es 11:00 y el precio suma.
      const doble = await horas({ servicios: [ID.corte, ID.barba], barbero: "barbero-a", fecha: dia });
      expect(doble.horas.at(-1)).toMatchObject({ hora: "11:00", precio: 55000, duracionMin: 60 });
    });
  });

  it("descuenta las citas (con el margen entre clientes) y los bloqueos del barbero o del negocio", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const r1 = await crear({ inicio: a(dia, "10:00") });
      expect(r1.ok).toBe(true);
      // La cita ocupa 10:00–10:45 (40 min + 5 de margen): una nueva de 40 min no puede empezar
      // entre 9:30 y 10:30.
      let r = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(r.horas.map((h) => h.hora)).toEqual(["09:00", "09:15", "10:45", "11:00", "11:15"]);

      await db.query(`insert into public.bloqueos (negocio_id, barbero_id, inicio, fin) values ($1, $2, $3, $4)`, [
        ID.negocio, ID.barberoA, a(dia, "11:00"), a(dia, "12:00"),
      ]);
      r = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(r.horas.map((h) => h.hora)).toEqual(["09:00", "09:15"]);

      // Un cierre de todo el negocio también cuenta para el barbero B.
      await db.query(`insert into public.bloqueos (negocio_id, inicio, fin) values ($1, $2, $3)`, [
        ID.negocio, a(dia, "09:00"), a(dia, "12:00"),
      ]);
      r = await horas({ servicios: [ID.corte], barbero: "barbero-b", fecha: dia });
      expect(r.horas).toEqual([]);
      expect(r.dias.find((d) => d.fecha === dia)?.libre).toBe(false);
    });
  });

  it("respeta la antelación mínima y el máximo de días", async () => {
    await como(db, servidor, async () => {
      await preparar();
      await db.query(`update public.horarios_barbero set hora_inicio = '00:00', hora_fin = '23:45' where barbero_id = $1`, [
        ID.barberoB,
      ]);
      const hoy = await fechaDesdeHoy(0);
      const r = await horas({ servicios: [ID.barba], barbero: "barbero-b", fecha: hoy });
      const limite = (await valor<Date>(db, `select now() + interval '60 minutes'`)).getTime();
      for (const h of r.horas) expect(instante(h.inicio)).toBeGreaterThanOrEqual(limite);

      expect(r.dias).toHaveLength(21);
      expect(r.dias[0]!.fecha).toBe(hoy);
      expect(r.dias.at(-1)!.fecha).toBe(await fechaDesdeHoy(20));

      // Un día fuera de la ventana no se ofrece: se responde con el primero que tiene horas.
      const lejos = await horas({ servicios: [ID.barba], barbero: "barbero-b", fecha: await fechaDesdeHoy(30) });
      expect(lejos.fecha).toBe(r.dias.find((d) => d.libre)!.fecha);
    });
  });

  it("la temporada cambia el precio y retira servicios ese día; el barbero que no hace un servicio no sale", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(3);
      const temporada = await valor<string>(
        db,
        `insert into public.temporadas (negocio_id, nombre, desde, hasta) values ($1, 'Temporada', $2, $2) returning id`,
        [ID.negocio, dia],
      );
      await db.query(
        `insert into public.temporada_servicios (negocio_id, temporada_id, servicio_id, precio, disponible) values
           ($1, $2, $3, 45000, true), ($1, $2, $4, null, false)`,
        [ID.negocio, temporada, ID.corte, ID.barba],
      );
      const corte = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(corte.horas[0]?.precio).toBe(45000);
      const barba = await horas({ servicios: [ID.barba], barbero: "barbero-a", fecha: dia });
      expect(barba.horas).toEqual([]);
      expect(barba.dias.find((d) => d.fecha === dia)?.libre).toBe(false);
      expect(barba.dias.find((d) => d.fecha !== dia && d.libre)).toBeDefined();

      await db.query(
        `insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, hace) values ($1, $2, $3, false)`,
        [ID.negocio, ID.barberoB, ID.barba],
      );
      const otroDia = await fechaDesdeHoy(4);
      const soloB = await horas({ servicios: [ID.barba], barbero: "barbero-b", fecha: otroDia });
      expect(soloB.horas).toEqual([]);
      expect(soloB.dias.every((d) => !d.libre)).toBe(true);
      const cualquiera = await horas({ servicios: [ID.barba], barbero: null, fecha: otroDia });
      expect(cualquiera.horas.length).toBeGreaterThan(0);
    });
  });

  it("rechaza servicios y barberos que no se pueden reservar", async () => {
    await como(db, servidor, async () => {
      await preparar();
      expect(await horas({ servicios: [ID.corteOtro] })).toEqual({ ok: false, error: "servicio_no_disponible" });
      expect(await horas({ servicios: ["no-es-un-id"] })).toEqual({ ok: false, error: "servicio_no_disponible" });
      expect(await horas({ servicios: [] })).toEqual({ ok: false, error: "servicio_no_disponible" });
      // C no tiene horario; el inactivo y el de otro negocio no existen para esta reserva.
      for (const barbero of ["barbero-c", "ex-barbero", "barbero-x", "no-existe"]) {
        expect(await horas({ servicios: [ID.corte], barbero })).toEqual({ ok: false, error: "barbero_no_disponible" });
      }
      expect(await rpc("reserva_horas", { negocioId: ID.negocio, ipHash: "1.2.3.4", servicios: [ID.corte] })).toEqual({
        ok: false,
        error: "datos_invalidos",
      });
    });
  });
});

describe("crear la cita", () => {
  it("guarda la cita, el cliente nuevo y su autorización con la versión del texto", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const r = await crear({
        servicios: [ID.corte, ID.barba],
        inicio: a(dia, "09:30"),
        telefono: "+57 399 000 0150",
        tokenHash: hash(0xfeed),
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.cita).toMatchObject({
        duracionMin: 60,
        estado: "reservada",
        barbero: { slug: "barbero-a" },
        total: 55000,
        puedeCambiar: true,
      });
      expect(r.cita.servicios.map((s) => s.id)).toEqual([ID.corte, ID.barba]);
      expect(instante(r.cita.inicio)).toBe(instante(a(dia, "09:30")));
      expect(instante(r.cita.fin)).toBe(instante(a(dia, "10:30")));
      expect(instante(r.cita.cambiosHasta)).toBe(instante(a(dia, "07:30")));
      // A quien reserva no se le devuelve ningún dato de clientes.
      expect(JSON.stringify(r)).not.toContain("3990000150");

      const cita = (
        await filas<{ origen: string; margen_min: number; token: string; cliente_id: string }>(
          db,
          `select origen, margen_min, encode(token_gestion_hash, 'hex') as token, cliente_id
             from public.citas where token_gestion_hash = decode($1, 'hex')`,
          [hash(0xfeed)],
        )
      )[0]!;
      expect(cita).toMatchObject({ origen: "web", margen_min: 5, token: hash(0xfeed) });

      const cliente = (
        await filas<{ telefono: string; origen: string; autorizacion_estado: string }>(
          db,
          `select telefono, origen, autorizacion_estado from public.clientes where id = $1`,
          [cita.cliente_id],
        )
      )[0];
      expect(cliente).toEqual({ telefono: "3990000150", origen: "reserva", autorizacion_estado: "otorgada" });

      const consentimiento = await filas<{ decision: string; canal: string; version: string; texto: string }>(
        db,
        `select c.decision, c.canal, p.version, p.texto
           from public.consentimientos c join public.politicas_datos p on p.id = c.politica_id
          where c.cliente_id = $1`,
        [cita.cliente_id],
      );
      expect(consentimiento).toEqual([{ decision: "otorgada", canal: "reserva_web", ...POLITICA }]);
    });
  });

  it("si la hora ya se tomó, responde hora_no_disponible con las horas que siguen libres", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      expect((await crear({ inicio: a(dia, "10:00"), telefono: telefono(2) })).ok).toBe(true);
      const segundo = (await crear({ inicio: a(dia, "10:00"), telefono: telefono(3) })) as HoraTomada;
      expect(segundo.ok).toBe(false);
      expect(segundo.error).toBe("hora_no_disponible");
      expect(segundo.fecha).toBe(dia);
      expect(segundo.horas.map((h) => h.hora)).toEqual(["09:00", "09:15", "10:45", "11:00", "11:15"]);
      // También se rechaza una hora que se cruza sin coincidir (10:15 cae dentro de la primera).
      expect(await crear({ inicio: a(dia, "10:15"), telefono: telefono(4) })).toMatchObject({ error: "hora_no_disponible" });
      expect(
        await valor<number>(db, `select count(*)::int from public.citas where estado = 'reservada' and origen = 'web'`),
      ).toBe(1);
    });
  });

  it("no acepta horas fuera del horario, fuera de la cuadrícula ni dentro de la antelación mínima", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      for (const hora of ["08:45", "11:30", "09:10"]) {
        expect(await crear({ inicio: a(dia, hora) })).toMatchObject({ error: "hora_no_disponible" });
      }
      await db.query(`update public.horarios_barbero set hora_inicio = '00:00', hora_fin = '23:45'`);
      const enMediaHora = await valor<string>(
        db,
        `select to_char(date_trunc('hour', now() at time zone 'America/Bogota') + interval '30 minutes',
                        'YYYY-MM-DD"T"HH24:MI:00-05:00')`,
      );
      expect(await crear({ inicio: enMediaHora, servicios: [ID.barba] })).toMatchObject({ error: "hora_no_disponible" });
      expect(await crear({ inicio: a(await fechaDesdeHoy(25), "10:00") })).toMatchObject({ error: "hora_no_disponible" });
    });
  });

  it("con 'el primero disponible' asigna al barbero con menos citas ese día", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      // A ya tiene una cita ese día; a las 9:00 están libres los dos.
      expect((await crear({ inicio: a(dia, "11:00"), barbero: "barbero-a", telefono: telefono(5) })).ok).toBe(true);
      const r = await crear({ inicio: a(dia, "09:00"), barbero: null, telefono: telefono(6) });
      expect(r).toMatchObject({ ok: true, cita: { barbero: { slug: "barbero-b" } } });
      // Empatados (una cada uno), queda el primero en el orden: A.
      const r2 = await crear({ inicio: a(dia, "10:00"), barbero: null, telefono: telefono(7) });
      expect(r2).toMatchObject({ ok: true, cita: { barbero: { slug: "barbero-a" } } });
    });
  });

  it("reconoce en silencio al cliente con el mismo teléfono y nombre; con otro nombre crea otra ficha y una sugerencia", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      // Cliente Uno de los datos de ejemplo, escrito distinto.
      expect((await crear({ inicio: a(dia, "09:00"), nombre: "  cliente   UNO prueba ", telefono: "399 000 0001" })).ok).toBe(true);
      const citaUno = await valor<string>(
        db,
        `select cliente_id from public.citas where estado = 'reservada' and origen = 'web' order by creado_en desc limit 1`,
      );
      expect(citaUno).toBe(ID.clienteUno);

      expect((await crear({ inicio: a(dia, "10:00"), nombre: "Persona Nueva Prueba", telefono: "3990000001" })).ok).toBe(true);
      const nuevo = await valor<string>(
        db,
        `select id from public.clientes where telefono = '3990000001' and origen = 'reserva'`,
      );
      const sugerencias = await filas<{ motivo: string }>(
        db,
        `select motivo from public.clientes_sugerencias_fusion where $1 in (cliente_a_id, cliente_b_id)`,
        [nuevo],
      );
      // Una sugerencia por cada ficha que ya tenía ese teléfono (Uno y Dos).
      expect(sugerencias).toEqual([{ motivo: "mismo_telefono" }, { motivo: "mismo_telefono" }]);
    });
  });

  it("limita las citas activas por teléfono", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      expect((await crear({ inicio: a(dia, "09:00"), telefono: telefono(8) })).ok).toBe(true);
      expect((await crear({ inicio: a(dia, "10:00"), telefono: telefono(8), nombre: "Otra Persona Prueba" })).ok).toBe(true);
      expect(await crear({ inicio: a(dia, "11:00"), telefono: telefono(8) })).toEqual({
        ok: false,
        error: "limite_citas",
        maximo: 2,
      });
    });
  });

  it("valida teléfono, nombre, hora y autorización", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      for (const tel of ["2990000001", "39900001", "", "+1 399 000 0001"]) {
        expect(await crear({ inicio: a(dia, "09:00"), telefono: tel })).toEqual({
          ok: false, error: "datos_invalidos", campo: "telefono",
        });
      }
      for (const nombre of ["", "A", "1234", "x".repeat(81)]) {
        expect(await crear({ inicio: a(dia, "09:00"), nombre })).toMatchObject({ error: "datos_invalidos", campo: "nombre" });
      }
      for (const inicio of ["mañana", `${dia} 09:00`, `${dia}T09:00`]) {
        expect(await crear({ inicio })).toMatchObject({ error: "datos_invalidos", campo: "inicio" });
      }
      expect(await crear({ inicio: a(dia, "09:00"), politica: null })).toMatchObject({ campo: "autorizacion" });
      expect(await crear({ inicio: a(dia, "09:00"), politica: { version: "3", texto: " " } })).toMatchObject({
        campo: "autorizacion",
      });
      expect(await crear({ inicio: a(dia, "09:00"), tokenHash: "corto" })).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await valor<number>(db, `select count(*)::int from public.citas where origen = 'web' and estado = 'reservada'`)).toBe(0);
    });
  });

  it("una versión de la política no se reescribe con otro texto", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const e = await error(db, `select public.reserva_crear($1::jsonb)`, [
        JSON.stringify({
          negocioId: ID.negocio, ipHash: IP, telefonoHash: TEL_HASH, tokenHash: hash(0xabc),
          servicios: [ID.corte], barbero: "barbero-a", inicio: a(dia, "09:00"),
          nombre: "Cliente Reserva Prueba", telefono: telefono(9),
          politica: { version: "1", texto: "Otro texto." },
        }),
      ]);
      expect(e.message).toMatch(/cambia la versión/);
    });
  });

  it("limita las peticiones por IP y por teléfono", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const base = { inicio: a(dia, "09:00"), ipHash: IP };
      // 10 por hora por IP (teléfono inválido: no llega a reservar).
      for (let i = 0; i < 10; i++) expect(await crear({ ...base, telefono: "123" })).toMatchObject({ campo: "telefono" });
      expect(await crear({ ...base, telefono: "123" })).toEqual({ ok: false, error: "demasiados_intentos" });

      // 5 por hora por teléfono, aunque cambie la IP (nombre inválido: no llega a reservar).
      for (let i = 0; i < 5; i++) {
        expect(await crear({ inicio: a(dia, "09:00"), telefonoHash: TEL_HASH, nombre: "1" })).toMatchObject({ campo: "nombre" });
      }
      expect(await crear({ inicio: a(dia, "09:00"), telefonoHash: TEL_HASH })).toEqual({
        ok: false, error: "demasiados_intentos",
      });

      // 120 consultas de horas cada 10 minutos por IP.
      for (let i = 0; i < 120; i++) await horas({ servicios: [ID.corte], ipHash: hash(0x77) });
      expect(await horas({ servicios: [ID.corte], ipHash: hash(0x77) })).toEqual({ ok: false, error: "demasiados_intentos" });
      // En la tabla de límites solo hay hashes, nunca la IP ni el teléfono.
      const claves = await filas<{ clave: string }>(db, `select clave from public.limites_peticiones`);
      for (const { clave } of claves) expect(clave).toMatch(/^reserva:[a-z:]+[0-9a-f]{64}$/);
    });
  });
});

describe("enlace para cancelar o mover", () => {
  async function reservada(dias: number, hora: string, token: number, extra: Record<string, unknown> = {}) {
    const dia = await fechaDesdeHoy(dias);
    const r = await crear({ inicio: a(dia, hora), tokenHash: hash(token), telefono: telefono(20 + (token % 50)), ...extra });
    expect(r.ok).toBe(true);
    return dia;
  }

  it("consultar muestra la cita sin datos del cliente; un enlace desconocido no muestra nada", async () => {
    await como(db, servidor, async () => {
      await preparar();
      await reservada(2, "09:00", 0x501);
      const r = await rpc<{ ok: true; cita: Resumen }>("reserva_consultar", { tokenHash: hash(0x501) });
      expect(r).toMatchObject({ ok: true, cita: { estado: "reservada", barbero: { slug: "barbero-a" }, total: 35000 } });
      expect(Object.keys(r.cita).sort()).toEqual(
        ["barbero", "cambiosHasta", "duracionMin", "estado", "fin", "inicio", "puedeCambiar", "servicios", "total"],
      );
      expect(await rpc("reserva_consultar", { tokenHash: hash(0x502) })).toEqual({ ok: false, error: "no_encontrada" });
      expect(await rpc("reserva_consultar", { tokenHash: "x" })).toEqual({ ok: false, error: "no_encontrada" });
    });
  });

  it("cancelar libera la hora y el enlace deja de servir", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await reservada(2, "09:00", 0x511);
      const r = await rpc<{ ok: true; cita: Resumen }>("reserva_cancelar", { ipHash: IP, tokenHash: hash(0x511) });
      expect(r).toMatchObject({ ok: true, cita: { estado: "cancelada", puedeCambiar: false } });
      expect(
        await filas(db, `select cancelada_por, token_gestion_hash from public.citas where estado = 'cancelada' and id <> $1 and id <> $2`, [
          ID.citaA, ID.citaB,
        ]),
      ).toEqual([{ cancelada_por: "cliente", token_gestion_hash: null }]);
      expect(await rpc("reserva_cancelar", { ipHash: IP, tokenHash: hash(0x511) })).toEqual({ ok: false, error: "no_encontrada" });
      expect(await rpc("reserva_consultar", { tokenHash: hash(0x511) })).toEqual({ ok: false, error: "no_encontrada" });
      const libre = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(libre.horas[0]?.hora).toBe("09:00");
    });
  });

  it("ni cancelar ni mover dentro del límite antes de la cita", async () => {
    await como(db, servidor, async () => {
      await preparar();
      // Cita creada desde el panel que empieza en 90 minutos (el límite es 120).
      await db.query(
        `insert into public.citas (negocio_id, barbero_id, inicio, duracion_min, origen, token_gestion_hash)
         values ($1, $2, now() + interval '90 minutes', 40, 'panel', decode($3, 'hex'))`,
        [ID.negocio, ID.barberoA, hash(0x521)],
      );
      const consulta = await rpc<{ cita: Resumen }>("reserva_consultar", { tokenHash: hash(0x521) });
      expect(consulta.cita.puedeCambiar).toBe(false);
      expect(await rpc("reserva_cancelar", { ipHash: IP, tokenHash: hash(0x521) })).toMatchObject({
        ok: false, error: "fuera_de_plazo",
      });
      const dia = await fechaDesdeHoy(3);
      expect(
        await rpc("reserva_mover", { ipHash: IP, tokenHash: hash(0x521), nuevoTokenHash: hash(0x522), barbero: null, inicio: a(dia, "09:00") }),
      ).toMatchObject({ ok: false, error: "fuera_de_plazo" });
    });
  });

  it("mover cambia la hora, recalcula el precio y entrega un enlace nuevo", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await reservada(2, "09:00", 0x531);
      // Su propia hora aparece libre al buscar a dónde moverla.
      const propias = await rpc<Disponibilidad>("reserva_horas", {
        ipHash: IP, tokenHash: hash(0x531), barbero: "barbero-a", fecha: dia,
      });
      expect(propias.horas[0]?.hora).toBe("09:00");

      // Se cruza con su propio horario anterior (9:00–9:45): se puede.
      const r = await rpc<{ ok: true; cita: Resumen }>("reserva_mover", {
        ipHash: IP, tokenHash: hash(0x531), nuevoTokenHash: hash(0x532), barbero: "barbero-a", inicio: a(dia, "09:15"),
      });
      expect(r.ok).toBe(true);
      expect(instante(r.cita.inicio)).toBe(instante(a(dia, "09:15")));
      expect(await rpc("reserva_consultar", { tokenHash: hash(0x531) })).toEqual({ ok: false, error: "no_encontrada" });
      expect(await rpc("reserva_consultar", { tokenHash: hash(0x532) })).toMatchObject({ ok: true });

      // A otro barbero con otro precio para ese servicio.
      await db.query(
        `insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, precio) values ($1, $2, $3, 38000)`,
        [ID.negocio, ID.barberoB, ID.corte],
      );
      const otro = await rpc<{ ok: true; cita: Resumen }>("reserva_mover", {
        ipHash: IP, tokenHash: hash(0x532), nuevoTokenHash: hash(0x533), barbero: "barbero-b", inicio: a(dia, "11:00"),
      });
      expect(otro).toMatchObject({ ok: true, cita: { barbero: { slug: "barbero-b" }, total: 38000 } });
      expect(await valor<number>(db, `select count(*)::int from public.citas where origen = 'web' and estado = 'reservada'`)).toBe(1);
    });
  });

  it("no mueve a una hora ocupada y el enlace sigue sirviendo", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await reservada(2, "09:00", 0x541);
      await reservada(2, "10:00", 0x542);
      const r = (await rpc("reserva_mover", {
        ipHash: IP, tokenHash: hash(0x541), nuevoTokenHash: hash(0x543), barbero: "barbero-a", inicio: a(dia, "10:00"),
      })) as HoraTomada;
      expect(r.error).toBe("hora_no_disponible");
      expect(r.horas.map((h) => h.hora)).toContain("09:00");
      expect(await rpc("reserva_consultar", { tokenHash: hash(0x541) })).toMatchObject({ ok: true });
      expect(
        await rpc("reserva_mover", { ipHash: IP, tokenHash: hash(0x541), nuevoTokenHash: hash(0x541), inicio: a(dia, "11:00") }),
      ).toEqual({ ok: false, error: "datos_invalidos" });
    });
  });
});

type Tablero = {
  ok: true;
  fecha: string;
  dias: { fecha: string; libre: boolean }[];
  barberos: {
    slug: string;
    nombre: string;
    horas: { inicio: string; hora: string; hastaMin: number }[];
    proxima: string | null;
    servicios: { id: string; precio: number; duracionMin: number }[];
  }[];
};

const tablero = (p: Record<string, unknown>) =>
  rpc<Tablero>("reserva_tablero", { negocioId: ID.negocio, ipHash: IP, barbero: null, ...p });

describe("tablero de horas libres", () => {
  it("muestra por barbero las horas donde cabe su servicio más corto y cuánto tiempo libre queda", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      const t = await tablero({ fecha: dia });
      expect(t.ok).toBe(true);
      expect(t.fecha).toBe(dia);
      expect(t.dias).toHaveLength(21);
      // El barbero C no tiene horario: no sale.
      expect(t.barberos.map((b) => b.slug)).toEqual(["barbero-a", "barbero-b"]);
      const a1 = t.barberos[0]!;
      // Barba (20 min) es lo más corto: de 9:00 a 11:30 cada 15 minutos.
      expect(a1.horas[0]).toMatchObject({ hora: "09:00", hastaMin: 180 });
      expect(a1.horas.at(-1)).toMatchObject({ hora: "11:30", hastaMin: 30 });
      expect(a1.horas).toHaveLength(11);
      expect(instante(a1.horas[0]!.inicio)).toBe(instante(a(dia, "09:00")));
      expect(a1.servicios).toEqual(
        expect.arrayContaining([
          { id: ID.corte, precio: 35000, duracionMin: 40 },
          { id: ID.barba, precio: 20000, duracionMin: 20 },
        ]),
      );
    });
  });

  it("el tiempo libre se corta en la próxima cita (con margen) y en los bloqueos, igual que las horas por servicio", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      expect((await crear({ inicio: a(dia, "10:00") })).ok).toBe(true);
      // La cita ocupa 10:00–10:45 y deja 5 minutos de margen antes.
      let t = await tablero({ fecha: dia, barbero: "barbero-a" });
      expect(t.barberos.map((b) => b.slug)).toEqual(["barbero-a"]);
      const libres = (x: Tablero) => x.barberos[0]!.horas.map((h) => [h.hora, h.hastaMin]);
      expect(libres(t)).toEqual([
        ["09:00", 55], ["09:15", 40], ["09:30", 25], ["10:45", 75], ["11:00", 60], ["11:15", 45], ["11:30", 30],
      ]);
      // Coincide con las horas por servicio: el corte (40 min) cabe donde hastaMin ≥ 40.
      const corte = await horas({ servicios: [ID.corte], barbero: "barbero-a", fecha: dia });
      expect(corte.horas.map((h) => h.hora)).toEqual(
        t.barberos[0]!.horas.filter((h) => h.hastaMin >= 40).map((h) => h.hora),
      );

      await db.query(`insert into public.bloqueos (negocio_id, barbero_id, inicio, fin) values ($1, $2, $3, $4)`, [
        ID.negocio, ID.barberoA, a(dia, "11:15"), a(dia, "12:00"),
      ]);
      t = await tablero({ fecha: dia, barbero: "barbero-a" });
      expect(libres(t).slice(3)).toEqual([["10:45", 30]]);
    });
  });

  it("si el día no tiene horas, dice la próxima; un día fuera de la ventana responde con el primero libre", async () => {
    await como(db, servidor, async () => {
      await preparar();
      const dia = await fechaDesdeHoy(2);
      await db.query(`insert into public.bloqueos (negocio_id, barbero_id, inicio, fin) values ($1, $2, $3, $4)`, [
        ID.negocio, ID.barberoB, a(dia, "09:00"), a(dia, "12:00"),
      ]);
      const t = await tablero({ fecha: dia });
      const b = t.barberos.find((x) => x.slug === "barbero-b")!;
      expect(b.horas).toEqual([]);
      expect(instante(b.proxima!)).toBe(instante(a(await fechaDesdeHoy(3), "09:00")));

      const lejos = await tablero({ fecha: await fechaDesdeHoy(30) });
      expect(lejos.fecha).toBe(lejos.dias.find((d) => d.libre)!.fecha);
    });
  });

  it("rechaza datos inválidos y barberos que no reciben reservas", async () => {
    await como(db, servidor, async () => {
      await preparar();
      expect(await rpc("reserva_tablero", { negocioId: ID.negocio, ipHash: "x" })).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await tablero({ barbero: "barbero-c" })).toEqual({ ok: false, error: "barbero_no_disponible" });
    });
  });
});
