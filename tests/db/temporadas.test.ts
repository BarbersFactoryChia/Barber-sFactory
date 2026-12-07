/**
 * Temporadas: entre dos fechas algunos servicios cambian de precio, dejan de ofrecerse o se ofrecen
 * solo entonces. Fuera de toda temporada rige el catálogo de siempre.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { como, comoAdministrador, crearBaseDePrueba, error, filas, ID, valor, type Sesion } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

const dueno: Sesion = { rol: "authenticated", usuarioId: ID.usuarioDueno };
const barberoA = { rol: "authenticated" as const, usuarioId: ID.usuarioBarberoA };
const duenoOtro = { rol: "authenticated" as const, usuarioId: ID.usuarioDuenoOtro };

type Resultado = { precio: number; duracion_min: number; ofrecido: boolean };
const enFecha = async (servicio: string, barbero: string | null, fecha: string) =>
  (await filas<Resultado>(db, `select * from privado.servicio_en_fecha($1, $2, $3)`, [servicio, barbero, fecha]))[0];

/** Diciembre: el corte sube, la barba no se ofrece y aparece un corte navideño. */
async function prepararDiciembre(): Promise<{ temporada: string; navideno: string }> {
  const navideno = await valor<string>(
    db,
    `insert into public.servicios (negocio_id, nombre, duracion_min, precio, solo_en_temporada)
     values ($1, 'Corte navideño', 50, 50000, true) returning id`,
    [ID.negocio],
  );
  const temporada = await valor<string>(
    db,
    `insert into public.temporadas (negocio_id, nombre, desde, hasta)
     values ($1, 'Diciembre', '2026-12-01', '2026-12-31') returning id`,
    [ID.negocio],
  );
  await db.query(
    `insert into public.temporada_servicios (negocio_id, temporada_id, servicio_id, precio, disponible) values
       ($1, $2, $3, 45000, true), ($1, $2, $4, null, false), ($1, $2, $5, null, true)`,
    [ID.negocio, temporada, ID.corte, ID.barba, navideno],
  );
  return { temporada, navideno };
}

describe("precio y oferta de un servicio en una fecha", () => {
  it("fuera de temporada rige el catálogo; el precio del barbero manda sobre el general", async () => {
    await como(db, dueno, async () => {
      await db.query(
        `insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, precio) values ($1, $2, $3, 40000)`,
        [ID.negocio, ID.barberoA, ID.corte],
      );
      expect(await enFecha(ID.corte, ID.barberoB, "2027-01-05")).toEqual({ precio: 35000, duracion_min: 40, ofrecido: true });
      expect(await enFecha(ID.corte, ID.barberoA, "2027-01-05")).toEqual({ precio: 40000, duracion_min: 40, ofrecido: true });
      expect(await enFecha(ID.corte, null, "2027-01-05")).toMatchObject({ precio: 35000 });
    });
  });

  it("en temporada cambia el precio, se retira un servicio y aparece uno de temporada", async () => {
    await como(db, dueno, async () => {
      const { navideno } = await prepararDiciembre();
      await db.query(
        `insert into public.barbero_servicios (negocio_id, barbero_id, servicio_id, precio) values ($1, $2, $3, 40000)`,
        [ID.negocio, ID.barberoA, ID.corte],
      );
      // El precio de la temporada manda también sobre el del barbero.
      expect(await enFecha(ID.corte, ID.barberoA, "2026-12-10")).toMatchObject({ precio: 45000, ofrecido: true });
      expect(await enFecha(ID.barba, ID.barberoA, "2026-12-10")).toMatchObject({ precio: 20000, ofrecido: false });
      expect(await enFecha(navideno, ID.barberoA, "2026-12-31")).toMatchObject({ precio: 50000, ofrecido: true });
      // Al terminar la temporada todo vuelve a ser como siempre.
      expect(await enFecha(ID.corte, ID.barberoA, "2027-01-01")).toMatchObject({ precio: 40000, ofrecido: true });
      expect(await enFecha(ID.barba, ID.barberoA, "2027-01-01")).toMatchObject({ ofrecido: true });
      expect(await enFecha(navideno, ID.barberoA, "2027-01-01")).toMatchObject({ ofrecido: false });
    });
  });

  it("un servicio desactivado no se ofrece ni en temporada", async () => {
    await como(db, dueno, async () => {
      await prepararDiciembre();
      await db.query(`update public.servicios set activo = false where id = $1`, [ID.corte]);
      expect(await enFecha(ID.corte, null, "2026-12-10")).toMatchObject({ ofrecido: false });
    });
  });
});

describe("reglas de las temporadas", () => {
  it("dos temporadas del negocio no se cruzan", async () => {
    await como(db, dueno, async () => {
      await prepararDiciembre();
      const e = await error(
        db,
        `insert into public.temporadas (negocio_id, nombre, desde, hasta) values ($1, 'Fin de año', '2026-12-20', '2027-01-10')`,
        [ID.negocio],
      );
      expect(e.code).toBe("23P01");
      await db.query(
        `insert into public.temporadas (negocio_id, nombre, desde, hasta) values ($1, 'Enero', '2027-01-01', '2027-01-10')`,
        [ID.negocio],
      );
    });
  });

  it("el dueño la gestiona y queda en la auditoría", async () => {
    await como(db, dueno, async () => {
      const { temporada } = await prepararDiciembre();
      await db.query(`update public.temporada_servicios set precio = 48000 where temporada_id = $1 and servicio_id = $2`, [temporada, ID.corte]);
      expect(await enFecha(ID.corte, null, "2026-12-10")).toMatchObject({ precio: 48000 });
      const cambios = await filas(
        db,
        `select tabla, accion, usuario_id from public.auditoria where tabla in ('temporadas', 'temporada_servicios')`,
      );
      expect(cambios).toContainEqual({ tabla: "temporadas", accion: "insert", usuario_id: ID.usuarioDueno });
      expect(cambios).toContainEqual({ tabla: "temporada_servicios", accion: "update", usuario_id: ID.usuarioDueno });
    });
  });

  it("un barbero la ve pero no la cambia; otro negocio no la ve", async () => {
    await comoAdministrador(db, async () => {
      const { temporada } = await prepararDiciembre();
      const pasarA = async (sesion: Sesion & { usuarioId: string }) => {
        await db.exec("reset role");
        await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: sesion.usuarioId, role: sesion.rol })]);
        await db.exec(`set local role ${sesion.rol}`);
      };

      await pasarA(barberoA);
      expect(await valor(db, `select count(*)::int from public.temporadas`)).toBe(1);
      expect(await valor(db, `select count(*)::int from public.temporada_servicios`)).toBe(3);
      expect(await enFecha(ID.corte, ID.barberoA, "2026-12-10")).toMatchObject({ precio: 45000 });
      expect(await filas(db, `update public.temporadas set nombre = 'Otra' where id = $1 returning id`, [temporada])).toEqual([]);
      const e = await error(
        db,
        `insert into public.temporadas (negocio_id, nombre, desde, hasta) values ($1, 'Enero', '2027-01-01', '2027-01-10')`,
        [ID.negocio],
      );
      expect(e.code).toBe("42501");

      await pasarA(duenoOtro);
      expect(await valor(db, `select count(*)::int from public.temporadas`)).toBe(0);
      expect(await valor(db, `select count(*)::int from public.temporada_servicios`)).toBe(0);
    });
  });
});
