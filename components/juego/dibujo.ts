/**
 * Dibujo del juego en un canvas 2D, sin librerías: el maniquí de práctica con su capa, el pelo,
 * los pelitos que caen al cortar y la imagen para compartir. Todo en coordenadas del modelo
 * (300 x 400); quien llama fija la escala.
 */
import {
  ALTURA_DEGRADADO,
  avance,
  CANDADO,
  CARA,
  CENTRO,
  contornoArriba,
  CRESTA,
  direccion,
  LIENZO,
  LISTO,
  RADIO,
  cabezaTerminada,
  type Avance,
  type Estado,
  type Herramienta,
  type Pedido,
  type Punto,
} from "@/lib/juego/modelo";

const TINTA = "#111111";
const ROJO = "#FF0000";
const PAPEL = "#FBFBFA";
const MANIQUI = "#D7D7DA";
const MANIQUI_SOMBRA = "#BABBBD";

export type Pelito = { x: number; y: number; vx: number; vy: number; giro: number; vg: number; largo: number; quieto: boolean };

/** Borde superior de la capa en x (los pelitos se quedan ahí). */
export function techoCapa(x: number): number {
  const dx = Math.abs(x - CENTRO.x);
  return dx < 34 ? 318 : 318 + (dx - 34) * 0.32;
}

/** Suelta pelitos donde se cortó: caen con su peso y se quedan sobre la capa. */
export function soltarPelitos(pelitos: Pelito[], donde: Punto, largo: number, azar: () => number): void {
  const n = largo > 6 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    pelitos.push({
      x: donde.x + (azar() - 0.5) * 4,
      y: donde.y,
      vx: (azar() - 0.5) * 1.6,
      vy: -0.4 - azar() * 0.8,
      giro: azar() * Math.PI,
      vg: (azar() - 0.5) * 0.3,
      largo: Math.max(2, Math.min(9, largo * (0.4 + azar() * 0.5))),
      quieto: false,
    });
  }
  // Tope para que un celular modesto no cargue miles de trazos.
  if (pelitos.length > 420) pelitos.splice(0, pelitos.length - 420);
}

export function moverPelitos(pelitos: Pelito[]): void {
  for (const p of pelitos) {
    if (p.quieto) continue;
    p.vy += 0.22;
    p.vx *= 0.985;
    p.x += p.vx;
    p.y += p.vy;
    p.giro += p.vg;
    if (p.y >= techoCapa(p.x) && Math.abs(p.x - CENTRO.x) < 150) {
      p.y = techoCapa(p.x) + Math.random() * 18;
      p.quieto = true;
    } else if (p.y > LIENZO.alto + 10) {
      p.quieto = true;
    }
  }
}

function capa(ctx: CanvasRenderingContext2D) {
  // Cuello del maniquí.
  ctx.fillStyle = MANIQUI_SOMBRA;
  ctx.fillRect(CENTRO.x - 26, 262, 52, 70);
  // Capa negra con cuello blanco.
  ctx.beginPath();
  ctx.moveTo(CENTRO.x - 40, 318);
  ctx.quadraticCurveTo(CENTRO.x - 128, 330, CENTRO.x - 150, 400);
  ctx.lineTo(CENTRO.x + 150, 400);
  ctx.quadraticCurveTo(CENTRO.x + 128, 330, CENTRO.x + 40, 318);
  ctx.closePath();
  ctx.fillStyle = TINTA;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(CENTRO.x - 42, 318);
  ctx.quadraticCurveTo(CENTRO.x, 334, CENTRO.x + 42, 318);
  ctx.lineWidth = 5;
  ctx.strokeStyle = PAPEL;
  ctx.stroke();
  // Franja roja de la marca.
  ctx.beginPath();
  ctx.moveTo(CENTRO.x - 112, 372);
  ctx.quadraticCurveTo(CENTRO.x, 352, CENTRO.x + 112, 372);
  ctx.lineWidth = 6;
  ctx.strokeStyle = ROJO;
  ctx.stroke();
}

/** Cómo reacciona el maniquí al terminar: de 0 a 3 estrellas; null mientras se corta. */
export type Animo = 0 | 1 | 2 | 3 | null;

function cabeza(ctx: CanvasRenderingContext2D, animo: Animo) {
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TINTA;
  // Orejas.
  for (const lado of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(CENTRO.x + lado * 74, 214, 11, 19, 0, 0, Math.PI * 2);
    ctx.fillStyle = MANIQUI;
    ctx.fill();
    ctx.stroke();
  }
  // Cráneo y cara.
  ctx.beginPath();
  ctx.arc(CENTRO.x, CENTRO.y, RADIO - 1, Math.PI * 0.95, Math.PI * 2.05);
  ctx.ellipse(CENTRO.x, 206, 71, 90, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = MANIQUI;
  ctx.fill();
  ctx.stroke();
  // Rasgos de maniquí: ojos cerrados, nariz y boca en una línea. Al terminar, reacciona al corte.
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  for (const lado of [-1, 1]) {
    ctx.beginPath();
    if (animo === 3) ctx.arc(CENTRO.x + lado * 27, 216, 10, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(CENTRO.x + lado * 27, 210, 10, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(CENTRO.x + 2, 222);
  ctx.quadraticCurveTo(CENTRO.x + 9, 244, CENTRO.x - 3, 248);
  ctx.stroke();
  ctx.beginPath();
  if (animo === 3) {
    // Sonrisa abierta.
    ctx.moveTo(CENTRO.x - 19, 264);
    ctx.quadraticCurveTo(CENTRO.x, 290, CENTRO.x + 19, 264);
    ctx.closePath();
    ctx.fillStyle = TINTA;
    ctx.fill();
  } else {
    const curva = animo === 0 ? -6 : animo === 1 ? 0 : animo === 2 ? 9 : 5;
    ctx.moveTo(CENTRO.x - 15, 268);
    ctx.quadraticCurveTo(CENTRO.x, 268 + curva, CENTRO.x + 15, 268);
  }
  ctx.stroke();
}

function pelo(ctx: CanvasRenderingContext2D, e: Estado) {
  ctx.lineCap = "round";
  // Primero la sombra de lo rapado (el fade), después el pelo largo encima.
  for (const m of e.mechones) {
    if (m.largo >= 6) continue;
    ctx.beginPath();
    ctx.moveTo(m.raiz.x, m.raiz.y);
    ctx.lineTo(m.raiz.x + m.dir.x * (m.largo + 1.5), m.raiz.y + m.dir.y * (m.largo + 1.5));
    ctx.lineWidth = m.zona === "barba" ? 3 : 3.6;
    ctx.strokeStyle = `rgba(17,17,17,${0.18 + m.largo * 0.09})`;
    ctx.stroke();
  }
  for (const m of e.mechones) {
    if (m.largo < 6) continue;
    const d = direccion(m);
    const fin = { x: m.raiz.x + d.x * m.largo, y: m.raiz.y + d.y * m.largo };
    const curva = m.giro * m.largo * 0.35;
    const control = { x: (m.raiz.x + fin.x) / 2 - d.y * curva, y: (m.raiz.y + fin.y) / 2 + d.x * curva };
    ctx.beginPath();
    ctx.moveTo(m.raiz.x, m.raiz.y);
    ctx.quadraticCurveTo(control.x, control.y, fin.x, fin.y);
    ctx.lineWidth = m.zona === "barba" ? 4.6 : 6.4;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
    if (m.cera > 0.25) {
      ctx.beginPath();
      ctx.moveTo(m.raiz.x + d.x * m.largo * 0.45, m.raiz.y + d.y * m.largo * 0.45);
      ctx.lineTo(m.raiz.x + d.x * m.largo * 0.8, m.raiz.y + d.y * m.largo * 0.8);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = `rgba(251,251,250,${Math.min(0.75, m.cera * 0.75)})`;
      ctx.stroke();
    }
  }
}

function lineas(ctx: CanvasRenderingContext2D, e: Estado) {
  ctx.lineCap = "round";
  for (const guia of e.lineas) for (let i = 1; i < guia.length; i++) {
    const a = guia[i - 1]!;
    const b = guia[i]!;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    const hecho = a.hecho && b.hecho;
    ctx.setLineDash(hecho ? [] : [3, 4]);
    ctx.lineWidth = hecho ? 3 : 2;
    ctx.strokeStyle = hecho ? PAPEL : ROJO;
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** Traza en rojo punteado, con un filo blanco debajo para que se lea sobre el pelo negro. */
function punteado(ctx: CanvasRenderingContext2D, puntos: readonly Punto[]) {
  if (puntos.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(puntos[0]!.x, puntos[0]!.y);
  for (const p of puntos.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = PAPEL;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ROJO;
  ctx.stroke();
  ctx.setLineDash([]);
}

function rotulo(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number) {
  ctx.font = "700 11px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = PAPEL;
  ctx.strokeText(texto, x, y);
  ctx.fillStyle = ROJO;
  ctx.fillText(texto, x, y);
}

const enOvalo = (t: number, dx: number, dy: number): Punto => ({
  x: CARA.x + Math.cos((t * Math.PI) / 180) * (CARA.rx - dx),
  y: CARA.y + Math.sin((t * Math.PI) / 180) * (CARA.ry - dy),
});

/**
 * Las guías de lo que falta: por dónde pasar la tijera arriba, dónde cambia la guarda del
 * degradado, dónde termina la cresta y por dónde va la navaja en la barba. Cada guía se borra
 * cuando su parte ya quedó como la pide el cliente.
 */
function guias(ctx: CanvasRenderingContext2D, e: Estado, a: Avance) {
  const p = e.pedido;
  if (a.arriba < LISTO) punteado(ctx, contornoArriba(e));
  if (a.lados < LISTO && p.lados.tipo === "degradado") {
    const y = ALTURA_DEGRADADO[p.lados.altura];
    const dx = Math.sqrt(Math.max(0, RADIO * RADIO - (y - CENTRO.y) ** 2));
    for (const lado of [-1, 1]) {
      const x = CENTRO.x + lado * dx;
      punteado(ctx, [
        { x: x + lado * 22, y },
        { x: x - lado * 8, y },
      ]);
      rotulo(ctx, `#${p.lados.arriba}`, x + lado * 32, y - 9);
      rotulo(ctx, `#${p.lados.abajo}`, x + lado * 32, y + 10);
    }
  }
  if (a.lados < LISTO && p.cresta) {
    for (const g of [-90 - CRESTA, -90 + CRESTA]) {
      const r = (g * Math.PI) / 180;
      punteado(ctx, [
        { x: CENTRO.x + Math.cos(r) * (RADIO - 4), y: CENTRO.y + Math.sin(r) * (RADIO - 4) },
        { x: CENTRO.x + Math.cos(r) * (RADIO + 44), y: CENTRO.y + Math.sin(r) * (RADIO + 44) },
      ]);
    }
  }
  if (a.barba < LISTO && p.barba && p.barba.tipo !== "maquina") {
    const tramos: [number, number][] = p.barba.tipo === "candado" ? [[28, CANDADO.desde - 4], [CANDADO.hasta + 4, 152]] : [[28, 152]];
    for (const [t0, t1] of tramos) {
      const puntos: Punto[] = [];
      for (let t = t0; t <= t1; t += 4) puntos.push(enOvalo(t, 3.5, 4));
      punteado(ctx, puntos);
    }
    if (p.barba.tipo === "candado") {
      for (const t of [CANDADO.desde - 2, CANDADO.hasta + 2]) punteado(ctx, [enOvalo(t, -8, -8), enOvalo(t, 14, 16)]);
    }
  }
}

function pelitos(ctx: CanvasRenderingContext2D, lista: readonly Pelito[]) {
  ctx.lineCap = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = TINTA;
  ctx.beginPath();
  for (const p of lista) {
    const dx = Math.cos(p.giro) * p.largo * 0.5;
    const dy = Math.sin(p.giro) * p.largo * 0.5;
    ctx.moveTo(p.x - dx, p.y - dy);
    ctx.lineTo(p.x + dx, p.y + dy);
  }
  ctx.stroke();
}

/** Anillo de la herramienta donde está el dedo o el mouse. */
function puntero(ctx: CanvasRenderingContext2D, p: Punto, h: Herramienta) {
  const radio = h === "maquina" ? 13 : h === "cera" ? 16 : 6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radio, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ROJO;
  ctx.setLineDash(h === "cera" ? [2, 3] : []);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function dibujarEscena(
  ctx: CanvasRenderingContext2D,
  e: Estado,
  extra: { pelitos?: readonly Pelito[]; puntero?: Punto | null; herramienta?: Herramienta; fondo?: boolean; guias?: boolean; animo?: Animo } = {},
): void {
  if (extra.fondo !== false) {
    ctx.fillStyle = PAPEL;
    ctx.fillRect(0, 0, LIENZO.ancho, LIENZO.alto);
  }
  capa(ctx);
  cabeza(ctx, extra.animo ?? null);
  pelo(ctx, e);
  lineas(ctx, e);
  if (extra.guias) guias(ctx, e, avance(e));
  if (extra.pelitos) pelitos(ctx, extra.pelitos);
  if (extra.puntero && extra.herramienta) puntero(ctx, extra.puntero, extra.herramienta);
}

/** Cómo lo quiere el cliente: la cabeza terminada, sin guías, encuadrada en la cabeza (cuadrada). */
export function dibujarReferencia(canvas: HTMLCanvasElement, pedido: Pedido): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const escala = canvas.width / 240;
  ctx.setTransform(escala, 0, 0, escala, -30 * escala, -84 * escala);
  dibujarEscena(ctx, cabezaTerminada(pedido));
}

function estrella(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, llena: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const radio = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * radio, y + Math.sin(a) * radio);
  }
  ctx.closePath();
  if (llena) {
    ctx.fillStyle = TINTA;
    ctx.fill();
  } else {
    ctx.lineWidth = r * 0.12;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
  }
}

/**
 * Imagen para compartir (1080 x 1350): el afiche rojo del concurso con el corte terminado, el
 * pedido, las estrellas y el puntaje.
 */
export async function imagenParaCompartir(
  e: Estado,
  resultado: { total: number; estrellas: number },
  textos: { marca: string; sitio: string; subtitulo: string },
): Promise<Blob | null> {
  const lienzo = document.createElement("canvas");
  lienzo.width = 1080;
  lienzo.height = 1350;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return null;
  const familia = getComputedStyle(document.documentElement).getPropertyValue("--fuente-display").trim() || "sans-serif";
  await Promise.all([document.fonts.load(`800 100px ${familia}`), document.fonts.load(`700 40px ${familia}`)]).catch(() => []);

  ctx.fillStyle = ROJO;
  ctx.fillRect(0, 0, 1080, 1350);

  // Título en tipo de madera, con la segunda tinta corrida.
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 190px ${familia}`;
  for (const [color, dx, dy] of [
    [TINTA, 6, 5],
    [PAPEL, 0, 0],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillText("MODO", 60 + dx, 220 + dy);
    ctx.fillText("BARBERO", 60 + dx, 390 + dy);
  }

  // La insignia en semitono, pegada arriba a la derecha como en el afiche de la página.
  const insignia = await cargarImagen("/portada/insignia-semitono.png");
  if (insignia) {
    ctx.save();
    ctx.translate(905, 190);
    ctx.rotate((8 * Math.PI) / 180);
    ctx.drawImage(insignia, -130, -128, 260, 256);
    ctx.restore();
  }

  // El corte, en un pliego blanco rasgado arriba y abajo, un poco torcido, a la izquierda.
  const escala = 560 / LIENZO.ancho;
  ctx.save();
  ctx.translate(340, 875);
  ctx.rotate((-2.2 * Math.PI) / 180);
  pliegoRasgado(ctx, -280, -370, 560, 740, 11);
  ctx.shadowColor = "rgb(17 17 17 / 0.3)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = PAPEL;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  ctx.translate(-280, -370);
  ctx.scale(escala, escala);
  dibujarEscena(ctx, e, { fondo: false, animo: resultado.estrellas as Animo });
  ctx.restore();

  // A la derecha: el pedido, las estrellas y el puntaje, que es lo que se reta.
  const x = 670;
  ctx.textAlign = "left";
  ctx.fillStyle = TINTA;
  ctx.font = `800 72px ${familia}`;
  // El nombre en una o dos líneas, achicado hasta que quepa en la columna.
  const palabras = e.pedido.nombre.toUpperCase().split(" ");
  let filas: string[] = [];
  let cuerpo = 72;
  for (; cuerpo >= 44; cuerpo -= 8) {
    ctx.font = `800 ${cuerpo}px ${familia}`;
    filas = [];
    for (const p of palabras) {
      const ultima = filas.at(-1);
      if (ultima && ctx.measureText(`${ultima} ${p}`).width <= 370) filas[filas.length - 1] = `${ultima} ${p}`;
      else filas.push(p);
    }
    if (filas.length <= 2) break;
  }
  filas.forEach((f, i) => ctx.fillText(f, x, 590 - (filas.length - 1 - i) * cuerpo * 0.95, 380));
  ctx.fillStyle = PAPEL;
  ctx.font = `800 34px ${familia}`;
  ctx.fillText(textos.subtitulo.toUpperCase(), x + 2, 630, 380);
  for (let i = 0; i < 3; i++) estrella(ctx, x + 40 + i * 100, 740, 40, i < resultado.estrellas);
  const cifra = String(resultado.total);
  let tamano = 240;
  ctx.font = `800 ${tamano}px ${familia}`;
  const ancho = ctx.measureText(cifra).width;
  if (ancho > 350) {
    tamano = Math.floor((tamano * 350) / ancho);
    ctx.font = `800 ${tamano}px ${familia}`;
  }
  for (const [color, dx, dy] of [
    [TINTA, 6, 5],
    [PAPEL, 0, 0],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillText(cifra, x + dx, 1000 + dy);
  }
  ctx.fillStyle = TINTA;
  ctx.font = `700 44px ${familia}`;
  ctx.fillText("PUNTOS", x + 4, 1060);

  ctx.font = `700 38px ${familia}`;
  ctx.fillStyle = TINTA;
  ctx.fillText(`${textos.marca.toUpperCase()} · CHÍA`, 60, 1305);
  ctx.textAlign = "right";
  ctx.fillText(textos.sitio, 1020, 1305);

  grano(ctx, 1080, 1350);

  return new Promise((listo) => lienzo.toBlob((b) => listo(b), "image/png"));
}

async function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Azar con semilla (mulberry32): el rasgado y el grano salen iguales en cada imagen. */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Contorno de un pliego con el borde de arriba y el de abajo rasgados a mano. */
function pliegoRasgado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, semilla: number) {
  const r = azar(semilla);
  ctx.beginPath();
  ctx.moveTo(x, y + 6);
  for (let i = 0; i < w; i += 8 + r() * 12) ctx.lineTo(x + i, y + r() * 11);
  ctx.lineTo(x + w, y + 5);
  ctx.lineTo(x + w, y + h - 5);
  for (let i = w; i > 0; i -= 8 + r() * 12) ctx.lineTo(x + i, y + h - r() * 11);
  ctx.lineTo(x, y + h - 6);
  ctx.closePath();
}

/** Grano de papel impreso sobre toda la imagen, como el de los afiches de la página. */
function grano(ctx: CanvasRenderingContext2D, ancho: number, alto: number) {
  const tesela = document.createElement("canvas");
  tesela.width = 128;
  tesela.height = 128;
  const t = tesela.getContext("2d");
  if (!t) return;
  const datos = t.createImageData(128, 128);
  const r = azar(7);
  for (let i = 0; i < datos.data.length; i += 4) {
    const v = 140 + r() * 115;
    datos.data[i] = v;
    datos.data[i + 1] = v;
    datos.data[i + 2] = v;
    datos.data[i + 3] = 255;
  }
  t.putImageData(datos, 0, 0);
  const patron = ctx.createPattern(tesela, "repeat");
  if (!patron) return;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = patron;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.restore();
}
