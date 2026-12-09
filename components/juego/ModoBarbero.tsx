"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent, type PointerEvent } from "react";
import { marca } from "@/config/brand";
import { Grabadora } from "@/lib/juego/jugada";
import {
  avance,
  GUARDAS,
  LIENZO,
  LISTO,
  nuevaCabeza,
  punta,
  puntuar,
  requisitos,
  type Clave,
  type Corte,
  type Desglose,
  type Guarda,
  type Herramienta,
  type Pedido,
  type Punto,
} from "@/lib/juego/modelo";
import { guardarPartida, type Progreso } from "@/lib/juego/progreso";
import { entrarAlRanking } from "@/lib/portada/acciones";
import type { ErrorConcurso } from "@/lib/portada/tipos";
import { dibujarEscena, dibujarReferencia, imagenParaCompartir, moverPelitos, soltarPelitos, type Animo, type Pelito } from "./dibujo";
import s from "./juego.module.css";
import { useSonido } from "./sonido";

type Props = {
  pedido: Pedido;
  /** El corte del día es para practicar; el del mes es el que entra al ranking. */
  modo: "dia" | "mes";
  /** Fecha de hoy en Colombia, «YYYY-MM-DD» (para la racha del corte del día). */
  hoy: string;
  /** Ficha firmada de la partida del mes (null si no se pudo pedir: se juega igual, sin ranking). */
  partida: string | null;
  onOtraVez: () => void;
  /** Del corte del día al corte del mes. */
  onCorteDelMes?: () => void;
};

const HERRAMIENTAS: { id: Herramienta; nombre: string }[] = [
  { id: "maquina", nombre: "Máquina" },
  { id: "tijera", nombre: "Tijera" },
  { id: "navaja", nombre: "Navaja" },
  { id: "cera", nombre: "Cera" },
];

const NOMBRE_PARTE: Record<Clave, string> = { lados: "Lados", arriba: "Arriba", linea: "Línea", cera: "Cera", barba: "Barba" };

const MENSAJES: Record<ErrorConcurso, string> = {
  datos_invalidos: "Ese apodo no sirve: usa de 2 a 16 letras o números.",
  apodo_no_permitido: "Ese apodo no se puede usar. Prueba con otro.",
  partida_invalida: "No pudimos comprobar esta partida. Juega otra vez para entrar al ranking.",
  partida_vencida: "Pasó mucho tiempo desde que jugaste. Juega otra vez para entrar al ranking.",
  corte_cambiado: "Ya cambió el corte del mes. Juega el nuevo para entrar al ranking.",
  partida_usada: "Esta partida ya está en el ranking.",
  demasiados_intentos: "Muchos intentos seguidos. Espera un rato y vuelve a jugar.",
  sin_conexion: "No hay conexión. Intenta otra vez en un momento.",
};

function IconoHerramienta({ h }: { h: Herramienta }) {
  const comun = { width: 30, height: 30, viewBox: "0 0 30 30", fill: "none", stroke: "currentColor", strokeWidth: 2.2, "aria-hidden": true } as const;
  if (h === "maquina")
    return (
      <svg {...comun}>
        <rect x="9" y="8" width="12" height="19" rx="4" />
        <path d="M8 8h14M9 4v4M12 4v4M15 4v4M18 4v4M21 4v4" strokeLinecap="round" />
      </svg>
    );
  if (h === "tijera")
    return (
      <svg {...comun}>
        <circle cx="8" cy="22" r="4" />
        <circle cx="22" cy="22" r="4" />
        <path d="M11 19 22 4M19 19 8 4" strokeLinecap="round" />
      </svg>
    );
  if (h === "navaja")
    return (
      <svg {...comun}>
        <path d="M4 18 21 9l5 2-18 10z" strokeLinejoin="round" />
        <path d="M8 21l-3 5" strokeLinecap="round" strokeWidth="3.2" />
      </svg>
    );
  return (
    <svg {...comun}>
      <ellipse cx="15" cy="12" rx="10" ry="4" />
      <path d="M5 12v8c0 2.2 4.5 4 10 4s10-1.8 10-4v-8" />
    </svg>
  );
}

function Marca({ hecho }: { hecho: boolean }) {
  return (
    <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true" className={s.marca}>
      {hecho ? (
        <path d="M3 12.5 9.5 19 23 3" fill="none" stroke="#FF0000" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <rect x="4" y="4" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" />
      )}
    </svg>
  );
}

function Estrellas({ n }: { n: number }) {
  return (
    <span className={s.estrellas} role="img" aria-label={`${n} de 3 estrellas`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 40 40" className={i < n ? s.estrellaLlena : s.estrellaVacia} style={{ animationDelay: `${120 + i * 140}ms` }}>
          <path d="M20 3l4.9 10.6 11.6 1.3-8.6 7.9 2.4 11.4L20 28.4 9.7 34.2l2.4-11.4-8.6-7.9 11.6-1.3z" />
        </svg>
      ))}
    </span>
  );
}

/** Cómo lo quiere el cliente: la cabeza terminada, en pequeño junto al pedido. */
function Referencia({ pedido }: { pedido: Pedido }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = canvas.width;
    dibujarReferencia(canvas, pedido);
  }, [pedido]);
  return (
    <figure className={s.referencia}>
      <canvas ref={lienzo} aria-hidden="true" />
      <figcaption>Así lo quiere</figcaption>
    </figure>
  );
}

/** Bocina; tachada cuando el sonido está apagado. */
function IconoSonido({ activo }: { activo: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {activo ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="m16 9 6 6m0-6-6 6" />}
    </svg>
  );
}

/** «1:00», «0:42». */
const reloj = (segundos: number) => `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function ModoBarbero({ pedido, modo, hoy, partida, onOtraVez, onCorteDelMes }: Props) {
  const router = useRouter();
  const duracion = pedido.duracion;
  const caja = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  // La cabeza se arma una sola vez por partida («Otra vez» monta el juego de nuevo).
  const [inicial] = useState(() => {
    const cabeza = nuevaCabeza(pedido);
    return { cabeza, grabadora: new Grabadora(cabeza), avance: avance(cabeza) };
  });
  const estado = useRef(inicial.cabeza);
  const grabadora = useRef(inicial.grabadora);
  const pelitos = useRef<Pelito[]>([]);
  const puntero = useRef<Punto | null>(null);
  const presionado = useRef(false);
  const trazo = useRef<Herramienta>("maquina");
  const inicio = useRef<number | null>(null);
  const terminado = useRef(false);
  const animo = useRef<Animo>(null);
  const listos = useRef(new Set<Clave>());
  const ultimoVibrar = useRef(0);
  const pintarUnaVez = useRef<() => void>(() => undefined);
  const jugada = useRef<ReturnType<Grabadora["jugada"]> | null>(null);
  const sonido = useSonido();

  const [herramienta, setHerramienta] = useState<Herramienta>("maquina");
  const [guarda, setGuarda] = useState<Guarda>(3);
  const [restante, setRestante] = useState(duracion);
  const [progreso, setProgreso] = useState(inicial.avance);
  const [empezado, setEmpezado] = useState(false);
  const [resultado, setResultado] = useState<Desglose | null>(null);
  const [marcaPersonal, setMarcaPersonal] = useState<Progreso | null>(null);
  const [apodo, setApodo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [entrada, setEntrada] = useState<{ posicion: number | null; codigo: string; puntaje: number } | null>(null);
  const [enviando, iniciar] = useTransition();
  const [compartiendo, setCompartiendo] = useState(false);

  // El bucle de dibujo y los eventos del puntero leen la herramienta sin volver a montarse.
  const herramientaRef = useRef(herramienta);
  const guardaRef = useRef(guarda);
  useEffect(() => {
    herramientaRef.current = herramienta;
    guardaRef.current = guarda;
  }, [herramienta, guarda]);

  const terminar = useCallback(() => {
    if (terminado.current) return;
    terminado.current = true;
    const ms = inicio.current === null ? 0 : performance.now() - inicio.current;
    const segundos = duracion - ms / 1000;
    presionado.current = false;
    sonido.parar();
    jugada.current = grabadora.current.jugada(ms);
    const r = puntuar(estado.current, segundos);
    animo.current = r.estrellas;
    // El reloj se queda en lo que sobró: eso es lo que suma en «Tiempo».
    setRestante(Math.max(0, Math.ceil(segundos)));
    setResultado(r);
    if (modo === "dia") setMarcaPersonal(guardarPartida(hoy, pedido.id, r.total));
  }, [duracion, hoy, modo, pedido.id, sonido]);

  // Bucle de dibujo y reloj. Al terminar pinta la reacción del maniquí y se detiene cuando los
  // pelitos dejan de caer.
  useEffect(() => {
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let cuadro = 0;
    let vivo = true;
    let ultimoAvance = 0;
    const dibujar = () => {
      const escala = canvas.width / LIENZO.ancho;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      dibujarEscena(ctx, estado.current, {
        pelitos: pelitos.current,
        puntero: !terminado.current && presionado.current ? puntero.current : null,
        herramienta: trazo.current,
        guias: !terminado.current,
        animo: animo.current,
      });
    };
    pintarUnaVez.current = dibujar;
    const pintar = (ahora: number) => {
      if (!vivo) return;
      moverPelitos(pelitos.current);
      dibujar();
      if (!terminado.current) {
        if (inicio.current !== null) {
          const quedan = Math.max(0, duracion - (ahora - inicio.current) / 1000);
          setRestante(Math.ceil(quedan));
          if (quedan <= 0) terminar();
        }
        if (ahora - ultimoAvance > 180) {
          ultimoAvance = ahora;
          const a = avance(estado.current);
          // Campanita la primera vez que una parte del pedido queda lista.
          for (const r of requisitos(pedido)) {
            if (a[r.clave] >= LISTO && !listos.current.has(r.clave)) {
              listos.current.add(r.clave);
              if (inicio.current !== null) sonido.campana();
            }
          }
          setProgreso(a);
        }
      } else if (pelitos.current.every((p) => p.quieto)) {
        return;
      }
      cuadro = requestAnimationFrame(pintar);
    };
    cuadro = requestAnimationFrame(pintar);
    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
    };
  }, [duracion, pedido, sonido, terminar]);

  // Resolución del canvas según su tamaño en pantalla y la densidad de píxeles.
  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const ajustar = () => {
      const ancho = canvas.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(((ancho * LIENZO.alto) / LIENZO.ancho) * dpr);
      pintarUnaVez.current();
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);

  useEffect(() => () => sonido.parar(), [sonido]);

  // Al empezar, la ficha, la silla y las herramientas quedan juntas en la pantalla.
  useEffect(() => {
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    caja.current?.scrollIntoView({ block: "start", behavior: quieto ? "auto" : "smooth" });
  }, []);

  function aModelo(e: PointerEvent<HTMLCanvasElement>): Punto {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * LIENZO.ancho, y: ((e.clientY - r.top) / r.height) * LIENZO.alto };
  }

  /** Pelitos que caen, sonido y un toque de vibración por lo que cortó el trazo. */
  function efecto(h: Herramienta, cortes: Corte[]) {
    for (const c of cortes) {
      const m = estado.current.mechones[c.mechon]!;
      soltarPelitos(pelitos.current, punta(m), c.antes - c.despues, Math.random);
    }
    if (cortes.length === 0) return;
    if (h === "tijera") sonido.tijeretazo();
    if (h === "navaja") sonido.navaja();
    const ahora = performance.now();
    if (ahora - ultimoVibrar.current > 90) {
      ultimoVibrar.current = ahora;
      navigator.vibrate?.(6);
    }
  }

  function bajar(e: PointerEvent<HTMLCanvasElement>) {
    if (terminado.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Algunos navegadores no capturan ciertos punteros; el trazo sigue funcionando sin captura.
    }
    if (inicio.current === null) {
      inicio.current = performance.now();
      setEmpezado(true);
    }
    presionado.current = true;
    const p = aModelo(e);
    puntero.current = p;
    // El trazo entero va con la herramienta con que empezó, igual que en la jugada guardada.
    const h = herramientaRef.current;
    trazo.current = h;
    if (h === "maquina") sonido.zumbar(true);
    efecto(h, grabadora.current.bajar(h, guardaRef.current, p, performance.now() - inicio.current));
  }

  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (!presionado.current || terminado.current || inicio.current === null) return;
    const p = aModelo(e);
    puntero.current = p;
    efecto(trazo.current, grabadora.current.mover(p, performance.now() - inicio.current));
  }

  function subir() {
    presionado.current = false;
    grabadora.current.subir();
    sonido.zumbar(false);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!resultado || !partida || !jugada.current) return;
    setError(null);
    const datos = { partida, apodo, jugada: jugada.current };
    iniciar(async () => {
      try {
        const r = await entrarAlRanking(datos);
        if (r.ok) {
          setEntrada({ posicion: r.posicion, codigo: r.codigo, puntaje: r.puntaje });
          router.refresh();
        } else {
          setError(MENSAJES[r.error]);
        }
      } catch {
        setError(MENSAJES.sin_conexion);
      }
    });
  }

  async function compartir() {
    if (!resultado) return;
    setCompartiendo(true);
    try {
      const subtitulo = modo === "mes" ? "El corte del mes" : `Corte n.º ${pedido.numero} de 100`;
      const blob = await imagenParaCompartir(estado.current, resultado, { marca: marca.nombre, sitio: new URL(marca.sitio).host, subtitulo });
      if (!blob) return;
      const archivo = new File([blob], "modo-barbero.png", { type: "image/png" });
      // El enlace va en el texto: varias apps ignoran «url» cuando también se comparte una imagen.
      const cual = modo === "mes" ? "el corte del mes" : `el corte n.º ${pedido.numero}`;
      const texto = `Saqué ${resultado.total} puntos en ${cual} de Modo barbero de ${marca.nombre}. ¿Me ganas? ${marca.sitio}`;
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: "Modo barbero", text: texto }).catch(() => undefined);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "modo-barbero.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } finally {
      setCompartiendo(false);
    }
  }

  const lista = requisitos(pedido);

  return (
    <div className={s.juego} ref={caja}>
      <div className={s.ficha}>
        <div className={s.fichaCabeza}>
          <p className={s.fichaPedido}>
            {pedido.nombre} <span>{modo === "mes" ? "el corte del mes" : `corte n.º ${pedido.numero} de 100`}</span>
          </p>
          <div className={s.relojFila}>
            {!resultado && (
              <button type="button" className={s.sonido} aria-pressed={sonido.activo} aria-label="Sonido" onClick={sonido.alternar}>
                <IconoSonido activo={sonido.activo} />
              </button>
            )}
            <p className={s.reloj} aria-live="off">
              <span className={s.oculto}>Quedan </span>
              {reloj(restante)}
            </p>
          </div>
        </div>
        <div className={s.mecha} aria-hidden="true">
          <span style={{ transform: `scaleX(${restante / duracion})` }} />
        </div>
        <div className={s.pedidoFila}>
          <ul className={s.requisitos}>
            {lista.map((r) => (
              <li key={r.clave} className={progreso[r.clave] >= LISTO ? s.hecho : undefined}>
                <Marca hecho={progreso[r.clave] >= LISTO} />
                {r.texto}
              </li>
            ))}
          </ul>
          <Referencia pedido={pedido} />
        </div>
      </div>

      <div className={s.escena}>
        <canvas
          ref={lienzo}
          className={s.lienzo}
          onPointerDown={bajar}
          onPointerMove={mover}
          onPointerUp={subir}
          onPointerCancel={subir}
          aria-label={`Cabeza de maniquí para cortar: ${lista.map((r) => r.texto).join(", ")}`}
          role="img"
        />
        {!empezado && !resultado && <p className={s.pista}>Toca la cabeza para empezar</p>}
      </div>

      {!resultado ? (
        <div className={s.mando}>
          <div className={s.herramientas} role="radiogroup" aria-label="Herramienta">
            {HERRAMIENTAS.map((h) => (
              <button
                key={h.id}
                type="button"
                role="radio"
                aria-checked={herramienta === h.id}
                className={s.herramienta}
                onClick={() => setHerramienta(h.id)}
              >
                <IconoHerramienta h={h.id} />
                {h.nombre}
              </button>
            ))}
          </div>
          <div className={s.filaMando}>
            {herramienta === "maquina" ? (
              <div className={s.guardas} role="radiogroup" aria-label="Guarda de la máquina">
                {GUARDAS.map((g) => (
                  <button key={g} type="button" role="radio" aria-checked={guarda === g} className={s.guarda} onClick={() => setGuarda(g)}>
                    #{g}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            <button type="button" className={s.listo} onClick={terminar} disabled={!empezado}>
              Listo
            </button>
          </div>
        </div>
      ) : (
        <div className={s.final}>
          <div className={s.resultado} role="group" aria-labelledby="titulo-resultado">
            <Estrellas n={resultado.estrellas} />
            <p id="titulo-resultado" className={s.total}>
              {resultado.total}
              <small>puntos</small>
            </p>
            <dl className={s.desglose}>
              {lista.map(({ clave }) => (
                <div key={clave}>
                  <dt>{NOMBRE_PARTE[clave]}</dt>
                  <dd>{resultado[clave]}</dd>
                </div>
              ))}
              <div>
                <dt>Tiempo</dt>
                <dd>{resultado.tiempo}</dd>
              </div>
            </dl>
            {marcaPersonal && (
              <p className={s.marcaPersonal}>
                {marcaPersonal.record ? (
                  <strong>Récord tuyo en este corte</strong>
                ) : (
                  !marcaPersonal.primera && <>Tu mejor en este corte: {marcaPersonal.mejor}</>
                )}
                {marcaPersonal.racha > 1 && (
                  <>
                    {!marcaPersonal.primera || marcaPersonal.record ? " · " : ""}
                    {marcaPersonal.racha} días seguidos
                  </>
                )}
                {(!marcaPersonal.primera || marcaPersonal.racha > 1) && <br />}
                {marcaPersonal.coleccion} de 100 cortes con tres estrellas
              </p>
            )}
          </div>
          <Link href="/reservar" className={s.reservarCorte}>
            Reservar este corte de verdad
          </Link>
          <div className={s.botones}>
            <button type="button" className={s.botonBlanco} onClick={compartir} disabled={compartiendo}>
              Compartir
            </button>
            <button type="button" className={s.botonBorde} onClick={onOtraVez}>
              Otra vez
            </button>
          </div>
          {modo === "dia" ? (
            onCorteDelMes && (
              <button type="button" className={s.alMes} onClick={onCorteDelMes}>
                Juega el corte del mes por un corte gratis
              </button>
            )
          ) : partida ? (
            entrada ? (
              <div className={s.puesto} role="status">
                <p>
                  {entrada.posicion ? `Quedaste de #${entrada.posicion} este mes` : "Ya estás en el ranking del mes"} con{" "}
                  {plural(entrada.puntaje, "punto", "puntos")}.
                </p>
                <p className={s.reclamo}>
                  Código para reclamar el corte gratis <strong className={s.codigo}>{entrada.codigo}</strong>
                </p>
                <p className={s.captura}>Guárdalo con una captura: sin él no se entrega el corte gratis.</p>
              </div>
            ) : (
              <form className={s.ranking} onSubmit={enviar} noValidate>
                <label htmlFor="apodo-juego">Apodo</label>
                <div className={s.filaRanking}>
                  <input
                    id="apodo-juego"
                    value={apodo}
                    onChange={(e) => setApodo(e.target.value)}
                    maxLength={16}
                    autoComplete="nickname"
                    autoCapitalize="words"
                    enterKeyHint="send"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "error-apodo" : undefined}
                  />
                  <button type="submit" className={s.entrar} disabled={enviando || apodo.trim().length < 2}>
                    {enviando ? "Entrando…" : "Entrar al ranking"}
                  </button>
                </div>
                {error && (
                  <p id="error-apodo" className={s.error} role="alert">
                    {error}
                  </p>
                )}
              </form>
            )
          ) : (
            <p className={s.puesto}>Sin conexión no se puede entrar al ranking; el puntaje igual cuenta para compartir.</p>
          )}
        </div>
      )}
    </div>
  );
}
