"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { configurarCrecer, marcarCampana } from "@/app/panel/acciones";
import { mensajeCumpleanos, mensajeNoVuelve } from "@/lib/panel/campanas";
import { diaYMes, fechaCorta, haceDias } from "@/lib/panel/formato";
import type { PantallaConcurso, PantallaCrecer } from "@/lib/panel/tipos";
import { enlaceWhatsapp } from "@/lib/telefono";
import { Aviso } from "./Aviso";
import { ConcursoJuego } from "./ConcursoJuego";
import { botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";
import { Insignia, Seccion, Titulo, Vacio } from "./Piezas";

/**
 * Campañas a mano: cumpleaños de la semana y clientes que dejaron de venir. Cada botón abre
 * WhatsApp con el mensaje armado para enviarlo uno por uno; nada se envía solo.
 */
export function Crecer({ datos, concurso }: { datos: PantallaCrecer; concurso: PantallaConcurso | null }) {
  const [error, setError] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const [escritos, setEscritos] = useState<Set<string>>(new Set());

  function marcar(clienteId: string, tipo: "cumpleanos" | "no_vuelve") {
    setEscritos((s) => new Set(s).add(`${tipo}-${clienteId}`));
    iniciar(async () => {
      const r = await marcarCampana({ clienteId, tipo });
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Titulo>Crecer</Titulo>
      {error && <Aviso>{error}</Aviso>}

      <Seccion titulo="Cumpleaños de esta semana" id="crecer-cumple">
        {datos.cumpleanos.length === 0 ? (
          <Vacio>Nadie cumple años en los próximos 7 días. Anota el cumpleaños en la ficha de cada cliente para verlo aquí.</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {datos.cumpleanos.map((c) => {
              const escrito = c.enviado || escritos.has(`cumpleanos-${c.id}`);
              const enlace = enlaceWhatsapp(c.telefono, mensajeCumpleanos(c.nombre, c.enDias));
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <Link href={`/panel/clientes/${c.id}`} className="block truncate font-bold underline-offset-2 hover:underline">
                      {c.nombre}
                    </Link>
                    <span className="text-sm text-navaja">
                      {c.enDias === 0 ? "Cumple hoy" : c.enDias === 1 ? "Cumple mañana" : `Cumple el ${diaYMes(c.dia, c.mes)}`} · {c.visitas}{" "}
                      {c.visitas === 1 ? "visita" : "visitas"}
                    </span>
                  </span>
                  {escrito && <Insignia tono="verde">Escrito</Insignia>}
                  {enlace && (
                    <a
                      href={enlace}
                      target="_blank"
                      rel="noopener"
                      onClick={() => !escrito && marcar(c.id, "cumpleanos")}
                      className={escrito ? botonSecundario : botonPrincipal}
                    >
                      {escrito ? "Escribir otra vez" : "Felicitar por WhatsApp"}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {datos.cumpleanosSinAutorizar > 0 && (
          <p className="text-sm text-navaja">
            {datos.cumpleanosSinAutorizar} {datos.cumpleanosSinAutorizar === 1 ? "cliente más cumple" : "clientes más cumplen"} esta semana sin autorización de datos o
            sin celular válido: no se incluyen.
          </p>
        )}
      </Seccion>

      <Seccion titulo="Clientes que no vuelven" id="crecer-no-vuelven">
        <p className="text-sm text-navaja">
          Vinieron dos veces o más y llevan más de {datos.config.diasSinVolver} días sin volver.
        </p>
        {datos.noVuelven.length === 0 ? (
          <Vacio>No hay clientes frecuentes perdidos. Buena señal.</Vacio>
        ) : (
          <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {datos.noVuelven.map((c) => {
              const escrito = c.enviado || escritos.has(`no_vuelve-${c.id}`);
              const enlace = enlaceWhatsapp(c.telefono, mensajeNoVuelve(c.nombre));
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <Link href={`/panel/clientes/${c.id}`} className="block truncate font-bold underline-offset-2 hover:underline">
                      {c.nombre}
                    </Link>
                    <span className="text-sm text-navaja">
                      {c.visitas} visitas · última {haceDias(c.diasSinVenir)} ({fechaCorta(c.ultimaVisita)})
                      {c.frecuenciaDias && <> · venía cada {c.frecuenciaDias} días</>}
                    </span>
                  </span>
                  {escrito && <Insignia tono="verde">Escrito este mes</Insignia>}
                  {enlace && (
                    <a
                      href={enlace}
                      target="_blank"
                      rel="noopener"
                      onClick={() => !escrito && marcar(c.id, "no_vuelve")}
                      className={escrito ? botonSecundario : botonPrincipal}
                    >
                      {escrito ? "Escribir otra vez" : "Escribir por WhatsApp"}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {datos.noVuelvenSinAutorizar > 0 && (
          <p className="text-sm text-navaja">
            {datos.noVuelvenSinAutorizar} {datos.noVuelvenSinAutorizar === 1 ? "cliente más" : "clientes más"} sin autorización de datos o sin celular válido: no se
            incluyen.
          </p>
        )}
      </Seccion>

      {datos.config.fidelidadVisitas && datos.fidelidad.length > 0 && (
        <Seccion titulo="Les toca premio" id="crecer-premios">
          <p className="text-sm text-navaja">Completaron la tarjeta de sellos: {datos.config.fidelidadPremio}. Se entrega desde el cobro o la ficha.</p>
          <ul className="flex flex-wrap gap-2">
            {datos.fidelidad.map((c) => (
              <li key={c.id}>
                <Link href={`/panel/clientes/${c.id}`} className="toque inline-flex items-center rounded-full bg-blanco px-4 font-bold ring-1 ring-aro hover:ring-llanta">
                  {c.nombre}
                </Link>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {concurso && <ConcursoJuego datos={concurso} />}

      <Seccion titulo="Ajustes" id="crecer-ajustes">
        <Configuracion config={datos.config} />
      </Seccion>
    </div>
  );
}

function Configuracion({ config }: { config: PantallaCrecer["config"] }) {
  const id = useId();
  const [activa, setActiva] = useState(config.fidelidadVisitas !== null);
  const [visitas, setVisitas] = useState(config.fidelidadVisitas ? String(config.fidelidadVisitas) : "");
  const [premio, setPremio] = useState(config.fidelidadPremio ?? "");
  const [dias, setDias] = useState(String(config.diasSinVolver));
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const nVisitas = Number.parseInt(visitas, 10);
    const nDias = Number.parseInt(dias, 10);
    if (activa && (!Number.isInteger(nVisitas) || nVisitas < 2 || nVisitas > 50)) return setEstado({ ok: false, texto: "Las visitas para el premio van de 2 a 50." });
    if (activa && premio.trim().length < 3) return setEstado({ ok: false, texto: "Escribe el premio." });
    if (!Number.isInteger(nDias) || nDias < 15 || nDias > 365) return setEstado({ ok: false, texto: "Los días sin volver van de 15 a 365." });
    iniciar(async () => {
      const r = await configurarCrecer({ visitas: activa ? nVisitas : null, premio: activa ? premio.trim() : null, diasSinVolver: nDias });
      setEstado(r.ok ? { ok: true, texto: "Guardado." } : { ok: false, texto: r.error });
    });
  }

  return (
    <form onSubmit={guardar} className="space-y-4 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
      <label className="toque flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} className="size-5 accent-llanta" />
        <span className="font-bold">Tarjeta de sellos: premiar a los clientes que vuelven</span>
      </label>
      {activa && (
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <div>
            <label htmlFor={`${id}-visitas`} className={etiqueta}>
              Cada cuántas visitas
            </label>
            <input
              id={`${id}-visitas`}
              inputMode="numeric"
              value={visitas}
              onChange={(e) => setVisitas(e.target.value.replace(/\D/g, "").slice(0, 2))}
              className={`${campo} cifras`}
            />
          </div>
          <div>
            <label htmlFor={`${id}-premio`} className={etiqueta}>
              Premio
            </label>
            <input id={`${id}-premio`} value={premio} onChange={(e) => setPremio(e.target.value)} maxLength={120} className={campo} />
          </div>
        </div>
      )}
      {activa && config.fidelidadDesde && <p className="text-sm text-navaja">Cuenta las visitas desde el {fechaCorta(config.fidelidadDesde)}.</p>}
      <div className="max-w-60">
        <label htmlFor={`${id}-dias`} className={etiqueta}>
          Días para «no vuelve»
        </label>
        <input
          id={`${id}-dias`}
          inputMode="numeric"
          value={dias}
          onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 3))}
          className={`${campo} cifras`}
        />
      </div>
      {estado && <Aviso tipo={estado.ok ? "correcto" : "error"}>{estado.texto}</Aviso>}
      <button type="submit" disabled={pendiente} className={botonSecundario}>
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
