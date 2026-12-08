"use client";

import { lazy, Suspense, useState } from "react";
import { pedidoDelDia, requisitos } from "@/lib/juego/modelo";
import { empezar } from "@/lib/portada/acciones";
import type { PuestoRanking } from "@/lib/portada/tipos";
import c from "./concurso.module.css";

// El juego (canvas, dibujo y sonido) solo se descarga cuando alguien toca Jugar.
const cargarJuego = () => import("@/components/juego/ModoBarbero");
const ModoBarbero = lazy(cargarJuego);

// El maniquí del juego a mitad de corte, en semitono (marca/herramientas/generar_portada.py).
const MANIQUI = "/portada/maniqui-semitono.png";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

type Props = { hoy: string; premio: string | null; ranking: PuestoRanking[]; mes: string | null };

/** El afiche del concurso: el reto del día, el juego y el ranking del mes. */
export function Concurso({ hoy, premio, ranking, mes }: Props) {
  const pedido = pedidoDelDia(hoy);
  const [partida, setPartida] = useState<{ n: number; ficha: string | null } | null>(null);
  const [preparando, setPreparando] = useState(false);
  const nombreMes = MESES[Number((mes ?? hoy).slice(5, 7)) - 1] ?? "";

  async function jugar() {
    setPreparando(true);
    let ficha: string | null = null;
    try {
      [ficha] = await Promise.all([empezar(), cargarJuego()]);
    } catch {
      ficha = null;
    }
    setPartida((p) => ({ n: (p?.n ?? 0) + 1, ficha }));
    setPreparando(false);
  }

  return (
    <div className={c.concurso}>
      {/* eslint-disable-next-line @next/next/no-img-element -- plancha estática en semitono */}
      <img src={MANIQUI} alt="" width={520} height={673} className={c.maniquiAncho} decoding="async" />
      <div className={c.columnaJuego}>
        <h2 id="titulo-concurso" className={c.titulo}>
          <span className={c.modo}>Modo</span> <span className={c.barbero}>barbero</span>{" "}
          <span className={c.reto}>Reto de 60 segundos</span>
        </h2>

        {partida ? (
          <Suspense fallback={<p className={c.cargando}>Preparando la silla…</p>}>
            <ModoBarbero key={partida.n} pedido={pedido} partida={partida.ficha} onOtraVez={jugar} />
          </Suspense>
        ) : (
          <div className={c.previa}>
            <div className={c.pedido}>
              <p className={c.pedidoTitulo}>
                {pedido.nombre} <span>el pedido de hoy</span>
              </p>
              <ul>
                {requisitos(pedido).map((r) => (
                  <li key={r.clave}>{r.texto}</li>
                ))}
              </ul>
            </div>
            <div className={c.arranque}>
              <button
                type="button"
                className={c.jugar}
                onClick={jugar}
                onPointerEnter={() => void cargarJuego()}
                onFocus={() => void cargarJuego()}
                disabled={preparando}
              >
                {preparando ? "Preparando…" : "Jugar"}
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
        {premio && (
          <div className={c.premio}>
            <p className={c.premioNombre}>
              {premio} <span>premio de {nombreMes}</span>
            </p>
            <p>Lo gana el primero del ranking al cerrar el mes, con su código de reclamo.</p>
          </div>
        )}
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
          <p className={c.vacio}>Nadie ha jugado este mes. El primero que juegue queda arriba.</p>
        )}
      </div>
    </div>
  );
}
