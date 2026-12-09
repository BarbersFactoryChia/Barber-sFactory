import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Logo } from "@/components/marca/Logo";
import { marca } from "@/config/brand";
import { formatearPesos, type Pesos } from "@/lib/dinero";
import { antelacion, diasQueAbre, horaPartida, minutos, precioEntrada, semana } from "@/lib/portada/formato";
import type { Portada as DatosPortada } from "@/lib/portada/tipos";
import { etiquetaDia, textoCuandoCorto } from "@/lib/reserva/mensajes";
import type { BarberoTablero, Catalogo, Tablero } from "@/lib/reserva/tipos";
import { Concurso } from "./Concurso";
import { HoraSello } from "./HoraSello";
import s from "./portada.module.css";

type Props = {
  catalogo: Catalogo | null;
  tablero: Tablero | null;
  portada: DatosPortada | null;
  /** Fecha de hoy en Colombia (AAAA-MM-DD), aunque la base no responda. */
  hoy: string;
};

const MAPA = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  `${marca.nombre}, ${marca.direccion}, ${marca.ciudad}`,
)}`;
// Tres horas y el «+N» caben en una sola fila desde un celular de 360 px.
const HORAS_POR_FILA = 3;
const FILAS_EN_CARTELERA = 5;

type Pliego = {
  color: "rojo" | "blanco" | "negro";
  giro: number;
  borde?: 1 | 2 | 3;
  alCargar?: boolean;
  className?: string;
  id?: string;
  etiqueta?: string;
  children: ReactNode;
};

/** Un pliego pegado al muro: papel de color, algo torcido, con el borde rasgado. */
function Afiche({ color, giro, borde = 1, alCargar = false, className, id, etiqueta, children }: Pliego) {
  return (
    <section
      id={id}
      aria-labelledby={etiqueta}
      className={`${s.pegado} ${alCargar ? s.alCargar : s.alVer} ${className ?? ""}`}
      style={{ "--giro": `${giro}deg` } as CSSProperties}
    >
      <div className={`${s.pliego} ${s[color]} ${borde === 2 ? s.borde2 : borde === 3 ? s.borde3 : ""}`}>{children}</div>
    </section>
  );
}

function Cruz() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <path d="M11 3v16M3 11h16" stroke="currentColor" strokeWidth="3" strokeLinecap="square" />
    </svg>
  );
}

function enlaceHora(slug: string, inicio: string): string {
  return `/reservar?${new URLSearchParams({ barbero: slug, hora: inicio })}`;
}

/** Una fila de la cartelera: el barbero y sus primeras horas libres ese día. */
function FilaCartelera({ b, hoy }: { b: BarberoTablero; hoy: string }) {
  const horas = b.horas.slice(0, HORAS_POR_FILA);
  return (
    <li className={s.fila}>
      <Link href={`/reservar/${b.slug}`} className={s.filaNombre}>
        {b.nombre}
      </Link>
      {horas.length > 0 ? (
        <ul className={s.horas}>
          {horas.map((h) => {
            const { cifra, sufijo } = horaPartida(h.hora);
            return (
              <li key={h.inicio}>
                <HoraSello href={enlaceHora(b.slug, h.inicio)} etiqueta={`Reservar con ${b.nombre} a las ${cifra} ${sufijo}`}>
                  {cifra}
                  <small>{sufijo.replace(/[ .]/g, "")}</small>
                </HoraSello>
              </li>
            );
          })}
          {b.horas.length > HORAS_POR_FILA && (
            <li>
              <Link href={`/reservar/${b.slug}`} className={s.otras} aria-label={`Ver todas las horas de ${b.nombre}`}>
                +{b.horas.length - HORAS_POR_FILA}
              </Link>
            </li>
          )}
        </ul>
      ) : (
        <div className={s.agotado}>
          <span className={s.tachon}>Agotado</span>
          {b.proxima && (
            <Link href={enlaceHora(b.slug, b.proxima)} className={s.proxima}>
              Próxima: {textoCuandoCorto(b.proxima, hoy).replace(" · ", ", ")}
            </Link>
          )}
        </div>
      )}
    </li>
  );
}

function fotoBarbero(publicId: string | null): string | null {
  const nube = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (!publicId || !nube) return null;
  return `https://res.cloudinary.com/${nube}/image/upload/c_fill,g_face,w_240,h_300,f_auto,q_auto/${publicId}`;
}

export function Portada({ catalogo, tablero, portada, hoy }: Props) {
  const entrada = catalogo ? precioEntrada(catalogo.servicios) : null;
  const abre = portada ? diasQueAbre(portada.horario) : "";
  const dia = tablero ? etiquetaDia(tablero.fecha, hoy) : null;
  const filas = tablero?.barberos ?? [];
  const reglas = catalogo?.reglas;
  // Próxima hora libre de cada barbero, para la nómina.
  const proximaDe = (slug: string): string | null => {
    const b = tablero?.barberos.find((x) => x.slug === slug);
    return b?.horas[0]?.inicio ?? b?.proxima ?? null;
  };

  return (
    <div className={s.muro}>
      <header className={s.barra}>
        <Link href="/" className={s.marca} aria-label={`${marca.nombre}, inicio`}>
          <Logo variante="compacto" alto={32} decorativo />
          <b>{marca.nombre}</b>
        </Link>
        <Link href="/reservar" className={s.pastillaNegra}>
          Reservar
        </Link>
      </header>

      <main className={s.collage}>
        {/* 1. El afiche principal: dónde, qué y las horas de hoy. */}
        <Afiche color="rojo" giro={-1.1} alCargar className={s.ancho} etiqueta="titulo-portada">
          <div className={s.hero}>
            <p className={s.heroDatos}>
              <a href={MAPA} target="_blank" rel="noopener">
                {marca.direccion} · {marca.ciudad.split(",")[0]}
              </a>
              {abre && <span>{abre}</span>}
            </p>
            <h1 id="titulo-portada" className={s.h1}>
              <span className={s.h1Barberia}>Barbería</span> <span className={s.h1En}>en</span>{" "}
              <span className={s.h1Chia}>Chía</span>
            </h1>
            {/* eslint-disable-next-line @next/next/no-img-element -- recorte estático en semitono */}
            <img src="/portada/insignia-semitono.png" alt="" width={640} height={629} className={s.semitono} decoding="async" />

            <div className={s.cartelera}>
              <div className={s.carteleraTitulo}>
                <h2>{dia ? (dia.nombre === "Hoy" || dia.nombre === "Mañana" ? dia.nombre : `${dia.nombre} ${dia.numero}`) : "Hoy"}</h2>
                {filas.some((b) => b.horas.length > 0) && <p>Toca una hora y es tuya</p>}
              </div>
              {filas.length > 0 ? (
                <ul className={s.filas}>
                  {filas.slice(0, FILAS_EN_CARTELERA).map((b) => (
                    <FilaCartelera key={b.slug} b={b} hoy={hoy} />
                  ))}
                </ul>
              ) : (
                <p className={s.sinHoras}>
                  <Link href="/reservar" className={s.proxima}>
                    Ver las horas libres
                  </Link>
                </p>
              )}
              {filas.length > FILAS_EN_CARTELERA && (
                <p className={s.sinHoras}>
                  <Link href="/reservar" className={s.proxima}>
                    Ver los {filas.length} barberos
                  </Link>
                </p>
              )}
            </div>

            <div className={s.entrada}>
              {entrada !== null ? (
                <p>
                  {entrada.etiqueta}
                  <strong>{formatearPesos(entrada.desde)}</strong>
                </p>
              ) : (
                <p>
                  Reserva
                  <strong>en línea</strong>
                </p>
              )}
              <Link href="/reservar" className={s.pastillaRoja}>
                Reservar
              </Link>
            </div>
          </div>
        </Afiche>

        {/* 2. Lista de precios. */}
        {catalogo && catalogo.servicios.length > 0 && (
          <Afiche color="blanco" giro={0.8} borde={2} className={s.izquierda} id="precios" etiqueta="titulo-precios">
            <h2 id="titulo-precios" className={s.titulo} style={{ fontSize: "21cqw" }}>
              Precios <span>y servicios</span>
            </h2>
            <ul className={s.lista}>
              {catalogo.servicios.map((sv) => (
                <li key={sv.id} className={s.servicio}>
                  <span className={s.servicioNombre}>{sv.nombre}</span>
                  <span className={s.servicioPrecio}>
                    {sv.precio.desde !== sv.precio.hasta && <small>desde</small>}
                    {formatearPesos(sv.precio.desde as Pesos)}
                  </span>
                  <p className={s.servicioNota}>
                    {minutos(sv.minutos.desde, sv.minutos.hasta)}
                    {sv.descripcion ? ` · ${sv.descripcion}` : ""}
                  </p>
                </li>
              ))}
            </ul>
            <div className={s.pieAfiche}>
              <p>El precio puede cambiar según el barbero y la temporada; al reservar ves el exacto.</p>
              <Link href="/reservar" className={s.pastillaNegra}>
                Reservar
              </Link>
            </div>
          </Afiche>
        )}

        {/* 3. La nómina: los barberos. */}
        {catalogo && catalogo.barberos.length > 0 && (
          <Afiche color="negro" giro={-0.9} borde={3} className={s.derecha} id="barberos" etiqueta="titulo-nomina">
            <h2 id="titulo-nomina" className={s.titulo} style={{ fontSize: "21cqw" }}>
              La nómina <span>Escoge tu barbero</span>
            </h2>
            <ol className={s.jugadores}>
              {catalogo.barberos.map((b) => {
                const proxima = proximaDe(b.slug);
                const foto = fotoBarbero(b.fotoPublicId);
                return (
                  <li key={b.slug} className={s.jugador}>
                    <Link href={`/reservar/${b.slug}`} className={s.jugadorNombre}>
                      {b.nombre}
                    </Link>
                    <p className={s.jugadorDato}>
                      {proxima ? (
                        <>
                          Próxima hora:{" "}
                          <Link href={enlaceHora(b.slug, proxima)}>
                            {textoCuandoCorto(proxima, hoy).replace(" · ", ", ")}
                          </Link>
                        </>
                      ) : (
                        <Link href={`/reservar/${b.slug}`}>Ver sus horas</Link>
                      )}
                    </p>
                    {foto && (
                      // eslint-disable-next-line @next/next/no-img-element -- foto del barbero desde Cloudinary
                      <img src={foto} alt="" width={120} height={150} className={s.foto} loading="lazy" decoding="async" />
                    )}
                  </li>
                );
              })}
            </ol>
          </Afiche>
        )}

        {/* 4. El concurso «Modo barbero». */}
        <Afiche color="rojo" giro={0.6} borde={2} className={s.ancho} id="concurso" etiqueta="titulo-concurso">
          <Concurso hoy={hoy} ranking={portada?.ranking ?? []} ganador={portada?.ganador ?? null} mes={portada?.mes ?? null} />
        </Afiche>

        {/* 5. Cómo llegar y horario. */}
        <Afiche color="blanco" giro={-0.7} borde={3} className={s.izquierdaAngosta} id="llegar" etiqueta="titulo-llegar">
          <h2 id="titulo-llegar" className={s.titulo} style={{ fontSize: "17cqw" }}>
            Cómo llegar
          </h2>
          <p className={s.direccion}>
            {marca.direccion}
            <span>{marca.ciudad}</span>
          </p>
          <a href={MAPA} target="_blank" rel="noopener" className={s.pastillaNegra}>
            Abrir en el mapa
          </a>
          {portada && portada.horario.length > 0 && (
            <table className={s.tablaHorario}>
              <caption className={s.oculto}>Horario de atención</caption>
              <tbody>
                {semana(portada.horario).map((d) => (
                  <tr key={d.dia} className={d.horas ? undefined : s.cerrado}>
                    <th scope="row">{d.dia}</th>
                    <td>{d.horas ?? "Cerrado"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Afiche>

        {/* 6. Preguntas, con las reglas reales de la reserva. */}
        <Afiche color="blanco" giro={0.9} className={s.derechaAncha} id="preguntas" etiqueta="titulo-preguntas">
          <h2 id="titulo-preguntas" className={s.titulo} style={{ fontSize: "15cqw", marginBottom: "14px" }}>
            Preguntas
          </h2>
          <details className={s.pregunta}>
            <summary>
              ¿Cómo reservo?
              <Cruz />
            </summary>
            <p>
              Toca una hora libre arriba o entra a Reservar: escoges barbero y hora, luego el servicio, y dejas tu nombre y
              celular. Al terminar te queda la cita con el WhatsApp de tu barbero.
            </p>
          </details>
          {reglas && (
            <details className={s.pregunta}>
              <summary>
                ¿Con cuánto tiempo?
                <Cruz />
              </summary>
              <p>
                Puedes reservar hasta {reglas.diasMax} {reglas.diasMax === 1 ? "día" : "días"} adelante, y como mínimo{" "}
                {antelacion(reglas.antelacionMin)} antes de la hora.
              </p>
            </details>
          )}
          <details className={s.pregunta}>
            <summary>
              ¿Cómo cancelo o cambio?
              <Cruz />
            </summary>
            <p>
              Con el enlace que te damos al reservar
              {reglas ? `, hasta ${antelacion(reglas.limiteCambiosMin)} antes de la cita` : ""}. Si no lo tienes a mano,
              escríbele a tu barbero por WhatsApp y él la cancela.
            </p>
          </details>
          <details className={s.pregunta}>
            <summary>
              ¿Cómo pago?
              <Cruz />
            </summary>
            <p>En el local, en efectivo o con el QR de Bold.</p>
          </details>
        </Afiche>
      </main>

      <footer className={s.pie}>
        <span>
          {marca.nombre} · {marca.direccion}, {marca.ciudad}
        </span>
        <span style={{ display: "inline-flex", gap: "20px", flexWrap: "wrap" }}>
          <Link href="/politica-de-datos">Política de datos</Link>
          <a href="https://innoverse.com.co" target="_blank" rel="noopener">
            Hecho por <b>Innoverse</b>
          </a>
        </span>
      </footer>
    </div>
  );
}
