"use client";

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { pedidoDelDia, pedidoDelMes } from "@/lib/juego/cortes";
import { requisitos } from "@/lib/juego/modelo";
import { progresoGuardado } from "@/lib/juego/progreso";
import { empezar } from "@/lib/portada/acciones";
import type { Ganador, PuestoRanking } from "@/lib/portada/tipos";
import c from "./concurso.module.css";

// El juego (canvas, dibujo y sonido) solo se descarga cuando alguien toca Jugar.
const cargarJuego = () => import("@/components/juego/ModoBarbero");
const ModoBarbero = lazy(cargarJuego);

// El maniquí del juego a mitad de corte, en semitono (marca/herramientas/generar_portada.py).
const MANIQUI = "/portada/maniqui-semitono.png";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreDelMes = (fecha: string) => MESES[Number(fecha.slice(5, 7)) - 1] ?? "";

type Modo = "dia" | "mes";
type Props = { hoy: string; mes: string | null; ranking: PuestoRanking[]; ganador: Ganador | null };

// Lo que cada quien lleva en el corte del día vive en su celular: se lee después de montar, así
// la página que arma el servidor es la misma para todos.
const sinSuscripcion = () => () => undefined;
const leerGuardado = () => localStorage.getItem("modo-barbero:v1");
const sinGuardado = () => null;

/** El afiche del concurso: el corte del día para practicar y el corte del mes por un corte gratis. */
export function Concurso({ hoy, mes, ranking, ganador }: Props) {
  const delDia = pedidoDelDia(hoy);
  const delMes = pedidoDelMes(mes ?? hoy);
  const [partida, setPartida] = useState<{ n: number; modo: Modo; ficha: string | null } | null>(null);
  const [preparando, setPreparando] = useState<Modo | null>(null);
  const guardado = useSyncExternalStore(sinSuscripcion, leerGuardado, sinGuardado);
  const llevas = guardado ? progresoGuardado(hoy) : null;
  const nombreMes = nombreDelMes(mes ?? hoy);

  async function jugar(modo: Modo) {
    setPreparando(modo);
    let ficha: string | null = null;
    try {
      // Solo el corte del mes necesita ficha firmada: es el único que entra al ranking.
      if (modo === "mes") [ficha] = await Promise.all([empezar(), cargarJuego()]);
      else await cargarJuego();
    } catch {
      ficha = null;
    }
    setPartida((p) => ({ n: (p?.n ?? 0) + 1, modo, ficha }));
    setPreparando(null);
  }

  return (
    <div className={c.concurso}>
      {/* eslint-disable-next-line @next/next/no-img-element -- plancha estática en semitono */}
      <img src={MANIQUI} alt="" width={520} height={673} className={c.maniquiAncho} decoding="async" />
      <div className={c.columnaJuego}>
        <h2 id="titulo-concurso" className={c.titulo}>
          <span className={c.modo}>Modo</span> <span className={c.barbero}>barbero</span>{" "}
          <span className={c.reto}>Un corte nuevo cada día</span>
        </h2>

        {partida ? (
          <Suspense fallback={<p className={c.cargando}>Preparando la silla…</p>}>
            <ModoBarbero
              key={partida.n}
              pedido={partida.modo === "mes" ? delMes : delDia}
              modo={partida.modo}
              hoy={hoy}
              partida={partida.ficha}
              onOtraVez={() => void jugar(partida.modo)}
              onCorteDelMes={partida.modo === "dia" ? () => void jugar("mes") : undefined}
            />
          </Suspense>
        ) : (
          <div className={c.previa}>
            <div className={c.pedido}>
              <p className={c.pedidoTitulo}>
                {delDia.nombre} <span>corte n.º {delDia.numero} de 100</span>
              </p>
              <ul>
                {requisitos(delDia).map((r) => (
                  <li key={r.clave}>{r.texto}</li>
                ))}
              </ul>
              {llevas && (llevas.racha > 0 || llevas.coleccion > 0) && (
                <p className={c.llevas}>
                  {llevas.racha > 1 && <>{llevas.racha} días seguidos · </>}
                  {llevas.coleccion} de 100 cortes con tres estrellas
                </p>
              )}
            </div>
            <div className={c.arranque}>
              <button
                type="button"
                className={c.jugar}
                onClick={() => void jugar("dia")}
                onPointerEnter={() => void cargarJuego()}
                onFocus={() => void cargarJuego()}
                disabled={preparando !== null}
              >
                {preparando === "dia" ? "Preparando…" : "Jugar"}
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element -- plancha estática en semitono */}
              <img src={MANIQUI} alt="" width={520} height={673} className={c.maniquiAngosto} decoding="async" />
            </div>
          </div>
        )}
      </div>

      <div className={c.tabla}>
        <h3 className={c.tablaTitulo}>
          Ranking <span>de {nombreMes}</span>
        </h3>
        <div className={c.premio}>
          <p className={c.premioNombre}>
            Corte gratis <span>al mejor de {nombreMes}</span>
          </p>
          <p>Gana el mejor puntaje del corte del mes. Se reclama en la barbería con el código que te da el juego.</p>
        </div>
        <div className={c.corteMes}>
          <p className={c.corteMesTitulo}>
            {delMes.nombre} <span>el corte del mes · 90 segundos</span>
          </p>
          <ul>
            {requisitos(delMes).map((r) => (
              <li key={r.clave}>{r.texto}</li>
            ))}
          </ul>
          <button
            type="button"
            className={c.jugarMes}
            onClick={() => void jugar("mes")}
            onPointerEnter={() => void cargarJuego()}
            onFocus={() => void cargarJuego()}
            disabled={preparando !== null || partida?.modo === "mes"}
          >
            {preparando === "mes" ? "Preparando…" : partida?.modo === "mes" ? "Jugando" : "Jugar por el corte gratis"}
          </button>
        </div>
        {ranking.length > 0 ? (
          <ol className={c.puestos}>
            {ranking.map((r, i) => (
              <li key={`${r.apodo}-${i}`}>
                <span className={c.apodo}>{r.apodo}</span>
                <span className={c.puntos}>{r.puntaje}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={c.vacio}>Nadie ha jugado el corte de {nombreMes}. El primero que juegue queda arriba.</p>
        )}
        {ganador && (
          <p className={c.ganador}>
            Ganó {nombreDelMes(ganador.mes)}: <strong>{ganador.apodo}</strong> con {ganador.puntaje}
          </p>
        )}
      </div>
    </div>
  );
}
