/**
 * Portada pública y concurso «Modo barbero»: horario del local, ranking del corte del mes (el mejor
 * puntaje de cada apodo, sin los ocultos), ganador del mes pasado, una sola entrada por partida,
 * límite por IP y la gestión del dueño desde el panel. Datos ficticios; cada prueba corre en una
 * transacción que se deshace.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { como, crearBaseDePrueba, error, ID, valor, type Sesion } from "./base-de-prueba";

let db: PGlite;
beforeAll(async () => {
  db = await crearBaseDePrueba();
});
afterAll(async () => {
  await db?.close();
});

const servidor: Sesion = { rol: "service_role" };
const dueno: Sesion = { rol: "authenticated", usuarioId: ID.usuarioDueno };
const barbero: Sesion = { rol: "authenticated", usuarioId: ID.usuarioBarberoA };

const hash = (n: number) => n.toString(16).padStart(64, "0");
const IP = hash(0xc1);

type Portada = {
  ok: true;
  hoy: string;
  mes: string;
  horario: { dia: number; abre: string; cierra: string }[];
  ranking: { apodo: string; puntaje: number; estrellas: number }[];
  ganador: { mes: string; apodo: string; puntaje: number } | null;
};
type PanelPuntaje = { id: string; apodo: string; puntaje: number; codigo: string; oculto: boolean };
type Panel = { mes: string; puntajes: PanelPuntaje[]; anterior: { mes: string; puntajes: PanelPuntaje[] } };
type Registro = { ok: true; posicion: number } | { ok: false; error: string };

const rpc = <T = Record<string, unknown>>(funcion: string, p: Record<string, unknown> = {}) =>
  valor<T>(db, `select public.${funcion}($1::jsonb) as r`, [JSON.stringify({ negocioId: ID.negocio, ...p })]);

let partida = 1;
const registrar = (apodo: string, puntaje: number, extra: Record<string, unknown> = {}) =>
  rpc<Registro>("concurso_registrar", {
    ipHash: IP,
    partidaHash: hash(0x1000 + partida++),
    apodo,
    puntaje,
    estrellas: puntaje >= 800 ? 3 : puntaje >= 550 ? 2 : 1,
    pedido: "mes-12",
    codigo: "K7M2QP",
    ...extra,
  });

describe("portada", () => {
  it("arma el horario por día con la primera entrada y la última salida", async () => {
    await como(db, servidor, async () => {
      await db.query(`delete from public.horarios_barbero`);
      await db.query(
        `insert into public.horarios_barbero (negocio_id, barbero_id, dia_semana, hora_inicio, hora_fin) values
           ($1, $2, 2, '09:00', '13:00'), ($1, $2, 2, '14:00', '19:00'), ($1, $3, 2, '10:00', '20:30')`,
        [ID.negocio, ID.barberoA, ID.barberoB],
      );
      const r = await rpc<Portada>("sitio_portada");
      expect(r.ok).toBe(true);
      expect(r.horario).toEqual([{ dia: 2, abre: "09:00", cierra: "20:30" }]);
      expect(r.mes.endsWith("-01")).toBe(true);
      expect(r.ranking).toEqual([]);
      expect(r.ganador).toBeNull();
    });
  });
});

/** Puntaje guardado directo en la tabla (de otro mes, o de antes del corte del mes). */
async function puntajeDirecto(apodo: string, puntaje: number, mes: string, pedido = "mes-11", codigo = "PQR234") {
  await db.query(
    `insert into public.concurso_puntajes (negocio_id, mes, apodo, puntaje, estrellas, pedido, partida_hash, codigo)
     values ($1, $2, $3, $4, 3, $5, $6, $7)`,
    [ID.negocio, mes, apodo, puntaje, pedido, hash(0x9000 + partida++), codigo],
  );
}

const mesPasado = async () => (await valor<string>(db, `select (date_trunc('month', now() at time zone 'America/Bogota') - interval '1 month')::date::text as r`));

describe("concurso", () => {
  it("el ranking muestra el mejor puntaje de cada apodo, del mejor al peor", async () => {
    await como(db, servidor, async () => {
      expect(await registrar("Tigre", 610)).toMatchObject({ ok: true, posicion: 1 });
      expect(await registrar("Navajita", 820)).toMatchObject({ ok: true, posicion: 1 });
      expect(await registrar("tigre", 700)).toMatchObject({ ok: true, posicion: 2 });
      expect(await registrar("Tigre", 300)).toMatchObject({ ok: true, posicion: 2 });
      const r = await rpc<Portada>("sitio_portada");
      expect(r.ranking.map((x) => [x.apodo.toLowerCase(), x.puntaje])).toEqual([
        ["navajita", 820],
        ["tigre", 700],
      ]);
    });
  });

  it("cada partida cuenta una sola vez", async () => {
    await como(db, servidor, async () => {
      const p = { partidaHash: hash(0xabc) };
      expect(await registrar("Uno", 500, p)).toMatchObject({ ok: true });
      expect(await registrar("Dos", 900, p)).toEqual({ ok: false, error: "partida_usada" });
    });
  });

  it("rechaza puntajes, apodos o pedidos fuera de forma", async () => {
    await como(db, servidor, async () => {
      expect(await registrar("X", 500)).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await registrar("Apodo", 1001)).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await registrar("Apodo", 500, { pedido: "<script>" })).toEqual({ ok: false, error: "datos_invalidos" });
      // Solo entra el corte del mes: los cortes del día son para practicar.
      expect(await registrar("Apodo", 500, { pedido: "dia-37" })).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await registrar("Apodo", 500, { ipHash: "no-es-hash" })).toEqual({ ok: false, error: "datos_invalidos" });
      // El código de reclamo lo pone el servidor; sin él, o con letras que se confunden, no entra.
      expect(await registrar("Apodo", 500, { codigo: null })).toEqual({ ok: false, error: "datos_invalidos" });
      expect(await registrar("Apodo", 500, { codigo: "K7M2Q0" })).toEqual({ ok: false, error: "datos_invalidos" });
    });
  });

  it("limita los intentos por IP", async () => {
    await como(db, servidor, async () => {
      for (let i = 0; i < 12; i++) expect(await registrar(`Jugador${i}`, 100 + i)).toMatchObject({ ok: true });
      expect(await registrar("Otro", 100)).toEqual({ ok: false, error: "demasiados_intentos" });
    });
  });

  it("los puntajes de antes del corte del mes no cuentan en el ranking", async () => {
    await como(db, servidor, async () => {
      const mes = await valor<string>(db, `select date_trunc('month', now() at time zone 'America/Bogota')::date::text as r`);
      await puntajeDirecto("Viejito", 999, mes, "fade-alto");
      expect(await registrar("Nuevo", 400)).toMatchObject({ ok: true, posicion: 1 });
      expect((await rpc<Portada>("sitio_portada")).ranking.map((x) => x.apodo)).toEqual(["Nuevo"]);
    });
  });

  it("la portada muestra al ganador del mes pasado, sin su código", async () => {
    await como(db, servidor, async () => {
      const pasado = await mesPasado();
      await puntajeDirecto("Campeon", 960, pasado);
      await puntajeDirecto("Segundo", 900, pasado);
      const r = await rpc<Portada>("sitio_portada");
      expect(r.ganador).toEqual({ mes: pasado, apodo: "Campeon", puntaje: 960 });
      expect(r.ranking).toEqual([]);
      expect(JSON.stringify(r)).not.toContain("PQR234");
    });
  });

  it("nadie lee la tabla de puntajes directamente", async () => {
    for (const s of [{ rol: "anon" } as Sesion, dueno]) {
      const e = await como(db, s, () => error(db, `select * from public.concurso_puntajes`));
      expect(e.code).toBe("42501");
    }
  });
});

describe("concurso en el panel", () => {
  it("el dueño ve los códigos de reclamo y oculta un apodo del ranking", async () => {
    await db.exec("begin");
    try {
      await db.exec("set local role service_role");
      await registrar("Malapalabra", 990);
      await registrar("Cortico", 640);
      await db.exec("reset role");

      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: ID.usuarioDueno, role: "authenticated" }),
      ]);
      await db.exec("set local role authenticated");
      const panel = await rpc<Panel>("panel_concurso");
      const malo = panel.puntajes.find((x) => x.apodo === "Malapalabra");
      expect(malo).toBeDefined();
      // El dueño ve el código de reclamo de cada puntaje; el público, no (sitio_portada no lo trae).
      expect(malo!.codigo).toBe("K7M2QP");
      await rpc("panel_concurso_ocultar", { id: malo!.id, oculto: true });

      await db.exec("reset role");
      await db.exec("set local role service_role");
      const r = await rpc<Portada>("sitio_portada");
      expect(r.ranking.map((x) => x.apodo)).toEqual(["Cortico"]);
      expect(JSON.stringify(r)).not.toContain("K7M2QP");
    } finally {
      await db.exec("rollback");
    }
  });

  it("al cerrar el mes, el dueño sigue viendo a los tres primeros del mes pasado con su código", async () => {
    await db.exec("begin");
    try {
      await db.exec("set local role service_role");
      const pasado = await mesPasado();
      await puntajeDirecto("Campeon", 960, pasado, "mes-11", "GANA23");
      await puntajeDirecto("campeon", 700, pasado);
      await puntajeDirecto("Segundo", 900, pasado);
      await puntajeDirecto("Tercero", 800, pasado);
      await puntajeDirecto("Cuarto", 700, pasado);
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: ID.usuarioDueno, role: "authenticated" }),
      ]);
      await db.exec("set local role authenticated");
      const panel = await rpc<Panel>("panel_concurso");
      expect(panel.anterior.mes).toBe(pasado);
      expect(panel.anterior.puntajes.map((x) => [x.apodo, x.puntaje])).toEqual([
        ["Campeon", 960],
        ["Segundo", 900],
        ["Tercero", 800],
      ]);
      expect(panel.anterior.puntajes[0]!.codigo).toBe("GANA23");
    } finally {
      await db.exec("rollback");
    }
  });

  it("un barbero no gestiona el concurso", async () => {
    await como(db, barbero, async () => {
      expect((await error(db, `select public.panel_concurso('{}'::jsonb)`)).code).toBe("42501");
    });
  });

  it("el premio ya no se configura: siempre es un corte gratis", async () => {
    await como(db, servidor, async () => {
      expect(await valor<number>(db, `select count(*)::int as r from pg_proc where proname = 'panel_concurso_config'`)).toBe(0);
    });
  });
});
