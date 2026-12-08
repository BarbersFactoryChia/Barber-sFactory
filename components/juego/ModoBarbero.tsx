"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent, type PointerEvent } from "react";
import { marca } from "@/config/brand";
import {
  avance,
  DURACION_S,
  LIENZO,
  LISTO,
  nuevaCabeza,
  pasar,
  punta,
  puntuar,
  requisitos,
  type Desglose,
  type Estado,
  type Guarda,
  type Herramienta,
  type Pedido,
  type Punto,
} from "@/lib/juego/modelo";
import { entrarAlRanking } from "@/lib/portada/acciones";
import type { ErrorConcurso } from "@/lib/portada/tipos";
import { dibujarEscena, imagenParaCompartir, moverPelitos, soltarPelitos, type Pelito } from "./dibujo";
import s from "./juego.module.css";
import { useSonido } from "./sonido";

type Props = {
  pedido: Pedido;
  /** Ficha firmada de la partida (null si no se pudo pedir: se juega igual, sin ranking). */
  partida: string | null;
  onOtraVez: () => void;
};

const HERRAMIENTAS: { id: Herramienta; nombre: string }[] = [
  { id: "maquina", nombre: "Máquina" },
  { id: "tijera", nombre: "Tijera" },
  { id: "navaja", nombre: "Navaja" },
  { id: "cera", nombre: "Cera" },
];

const MENSAJES: Record<ErrorConcurso, string> = {
  datos_invalidos: "Ese apodo no sirve: usa de 2 a 16 letras o números.",
  apodo_no_permitido: "Ese apodo no se puede usar. Prueba con otro.",
  partida_vencida: "Pasó mucho tiempo desde que jugaste. Juega otra vez para entrar al ranking.",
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

/** «1:00», «0:42». */
const reloj = (segundos: number) => `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;

export default function ModoBarbero({ pedido, partida, onOtraVez }: Props) {
  const router = useRouter();
  const caja = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado>(nuevaCabeza(pedido));
  const pelitos = useRef<Pelito[]>([]);
  const puntero = useRef<Punto | null>(null);
  const presionado = useRef(false);
  const inicio = useRef<number | null>(null);
  const ultimoVibrar = useRef(0);
  const sonido = useSonido();

  const [herramienta, setHerramienta] = useState<Herramienta>("maquina");
  const [guarda, setGuarda] = useState<Guarda>(pedido.guarda === 1 ? 3 : 1);
  const [restante, setRestante] = useState(DURACION_S);
  const [progreso, setProgreso] = useState(() => avance(nuevaCabeza(pedido)));
  const [empezado, setEmpezado] = useState(false);
  const [resultado, setResultado] = useState<Desglose | null>(null);
  const [apodo, setApodo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [entrada, setEntrada] = useState<{ posicion: number | null; codigo: string } | null>(null);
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
    if (resultado) return;
    const segundos = inicio.current === null ? DURACION_S : DURACION_S - (performance.now() - inicio.current) / 1000;
    presionado.current = false;
    sonido.parar();
    // El reloj se queda en lo que sobró: eso es lo que suma en «Tiempo».
    setRestante(Math.max(0, Math.ceil(segundos)));
    setResultado(puntuar(estado.current, segundos));
  }, [resultado, sonido]);

  // Bucle de dibujo y reloj (solo mientras se juega).
  useEffect(() => {
    if (resultado) return;
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let cuadro = 0;
    let vivo = true;
    let ultimoAvance = 0;
    const pintar = (ahora: number) => {
      if (!vivo) return;
      const escala = canvas.width / LIENZO.ancho;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      moverPelitos(pelitos.current);
      dibujarEscena(ctx, estado.current, {
        pelitos: pelitos.current,
        puntero: presionado.current ? puntero.current : null,
        herramienta: herramientaRef.current,
        contorno: true,
      });
      if (inicio.current !== null) {
        const quedan = Math.max(0, DURACION_S - (ahora - inicio.current) / 1000);
        setRestante(Math.ceil(quedan));
        if (quedan <= 0) {
          terminar();
          return;
        }
      }
      if (ahora - ultimoAvance > 180) {
        ultimoAvance = ahora;
        setProgreso(avance(estado.current));
      }
      cuadro = requestAnimationFrame(pintar);
    };
    cuadro = requestAnimationFrame(pintar);
    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
    };
  }, [resultado, terminar]);

  // Resolución del canvas según su tamaño en pantalla y la densidad de píxeles.
  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const ajustar = () => {
      const ancho = canvas.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(((ancho * LIENZO.alto) / LIENZO.ancho) * dpr);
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

  function aplicar(p: Punto) {
    const h = herramientaRef.current;
    const cortes = pasar(estado.current, h, p, guardaRef.current);
    for (const c of cortes) {
      const m = estado.current.mechones[c.mechon]!;
      soltarPelitos(pelitos.current, punta(m), c.antes - c.despues, Math.random);
    }
    if (cortes.length > 0) {
      if (h === "tijera") sonido.tijeretazo();
      if (h === "navaja") sonido.navaja();
      const ahora = performance.now();
      if (ahora - ultimoVibrar.current > 90) {
        ultimoVibrar.current = ahora;
        navigator.vibrate?.(6);
      }
    }
  }

  function bajar(e: PointerEvent<HTMLCanvasElement>) {
    if (resultado) return;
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
    if (herramientaRef.current === "maquina") sonido.zumbar(true);
    aplicar(p);
  }

  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (!presionado.current) return;
    const p = aModelo(e);
    const antes = puntero.current ?? p;
    // Pasos cortos entre un evento y otro para no saltarse mechones en un trazo rápido.
    const pasos = Math.max(1, Math.ceil(Math.hypot(p.x - antes.x, p.y - antes.y) / 3));
    for (let i = 1; i <= pasos; i++) aplicar({ x: antes.x + ((p.x - antes.x) * i) / pasos, y: antes.y + ((p.y - antes.y) * i) / pasos });
    puntero.current = p;
  }

  function subir() {
    presionado.current = false;
    sonido.zumbar(false);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!resultado || !partida) return;
    setError(null);
    iniciar(async () => {
      try {
        const r = await entrarAlRanking({ partida, apodo, puntaje: resultado.total, estrellas: resultado.estrellas, pedido: pedido.id });
        if (r.ok) {
          setEntrada({ posicion: r.posicion, codigo: r.codigo });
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
      const blob = await imagenParaCompartir(estado.current, resultado, { marca: marca.nombre, sitio: new URL(marca.sitio).host });
      if (!blob) return;
      const archivo = new File([blob], "modo-barbero.png", { type: "image/png" });
      // El enlace va en el texto: varias apps ignoran «url» cuando también se comparte una imagen.
      const texto = `Saqué ${resultado.total} puntos en Modo barbero de ${marca.nombre}. ¿Me ganas? ${marca.sitio}`;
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
            {pedido.nombre} <span>el pedido de hoy</span>
          </p>
          <p className={s.reloj} aria-live="off">
            <span className={s.oculto}>Quedan </span>
            {reloj(restante)}
          </p>
        </div>
        <div className={s.mecha} aria-hidden="true">
          <span style={{ transform: `scaleX(${restante / DURACION_S})` }} />
        </div>
        <ul className={s.requisitos}>
          {lista.map((r) => (
            <li key={r.clave} className={progreso[r.clave] >= LISTO ? s.hecho : undefined}>
              <Marca hecho={progreso[r.clave] >= LISTO} />
              {r.texto}
            </li>
          ))}
        </ul>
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
                {([1, 2, 3] as const).map((g) => (
                  <button key={g} type="button" role="radio" aria-checked={guarda === g} className={s.guarda} onClick={() => setGuarda(g)}>
                    #{g}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            <button type="button" className={s.sonido} aria-pressed={sonido.activo} onClick={sonido.alternar}>
              Sonido
            </button>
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
              <div>
                <dt>Lados</dt>
                <dd>{resultado.lados}</dd>
              </div>
              <div>
                <dt>Arriba</dt>
                <dd>{resultado.arriba}</dd>
              </div>
              {pedido.linea && (
                <div>
                  <dt>Línea</dt>
                  <dd>{resultado.linea}</dd>
                </div>
              )}
              {pedido.cera && (
                <div>
                  <dt>Cera</dt>
                  <dd>{resultado.cera}</dd>
                </div>
              )}
              <div>
                <dt>Tiempo</dt>
                <dd>{resultado.tiempo}</dd>
              </div>
            </dl>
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
          {partida ? (
            entrada ? (
              <div className={s.puesto} role="status">
                <p>{entrada.posicion ? `Quedaste de #${entrada.posicion} este mes.` : "Ya estás en el ranking del mes."}</p>
                <p className={s.reclamo}>
                  Código para reclamar el premio <strong className={s.codigo}>{entrada.codigo}</strong>
                </p>
                <p className={s.captura}>Guárdalo con una captura: sin él no se entrega el premio.</p>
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
