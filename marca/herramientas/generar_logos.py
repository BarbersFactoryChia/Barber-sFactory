# Genera los logos derivados de Barber's Factory: ícono compacto (color y mono) y horizontal (color y mono).
# El texto del horizontal se convierte a trazos con fontTools para que el SVG no dependa de la fuente instalada.
import sys, math
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

fuente_ruta, destino = sys.argv[1], sys.argv[2]

LLANTA, ROJO, ARO, BLANCO = "#111111", "#FF0000", "#BABBBD", "#FFFFFF"

def tacos(cx, cy, r_in, r_out, n=22, hueco_grados=5.5):
    """Tacos de la llanta: trapecios alrededor del círculo, con una muesca en V hacia adentro."""
    d = []
    paso = 360 / n
    for i in range(n):
        a0 = math.radians(i * paso + hueco_grados / 2 - 90)
        a1 = math.radians((i + 1) * paso - hueco_grados / 2 - 90)
        am = (a0 + a1) / 2
        p = lambda r, a: f"{cx + r * math.cos(a):.2f} {cy + r * math.sin(a):.2f}"
        r_mid = r_in + (r_out - r_in) * 0.45
        d.append(f"M{p(r_in, a0)}L{p(r_out, a0)}L{p(r_out, a1)}L{p(r_in, a1)}L{p(r_mid, am)}Z")
    return "".join(d)

def navaja(escala=1.0, dx=0.0, dy=0.0):
    # Hoja recta con punta a la derecha, ligeramente inclinada hacia arriba (como en el logo).
    pts = [(9.0, 29.6), (36.2, 21.4), (40.2, 21.9), (11.4, 32.0)]
    return "M" + "L".join(f"{x * escala + dx:.2f} {y * escala + dy:.2f}" for x, y in pts) + "Z"

def compacto(mono=False, x=0, y=0, s=1.0):
    """Devuelve los elementos SVG del ícono compacto en una caja de 48x48 escalada por s y desplazada a (x, y)."""
    cx, cy = 24 * s + x, 24 * s + y
    t = tacos(cx, cy, 19.2 * s, 23.6 * s)
    if mono:
        return (f'<path fill="currentColor" d="{t}"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{16.4 * s:.2f}" fill="none" stroke="currentColor" stroke-width="{1.6 * s:.2f}"/>'
                f'<circle cx="{cx}" cy="{cy}" r="{11.6 * s:.2f}" fill="none" stroke="currentColor" stroke-width="{2.4 * s:.2f}"/>'
                f'<path fill="currentColor" d="{navaja(s, x, y)}"/>')
    return (f'<path fill="{LLANTA}" d="{t}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{18.1 * s:.2f}" fill="{ROJO}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{17.0 * s:.2f}" fill="{LLANTA}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{13.9 * s:.2f}" fill="none" stroke="{ARO}" stroke-width="{1.1 * s:.2f}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{11.4 * s:.2f}" fill="{ROJO}"/>'
            f'<path fill="{BLANCO}" stroke="{LLANTA}" stroke-width="{0.8 * s:.2f}" stroke-linejoin="round" d="{navaja(s, x, y)}"/>')

def texto_a_trazo(texto, tamano, x, y_base):
    f = TTFont(fuente_ruta)
    upm = f["head"].unitsPerEm
    cmap = f.getBestCmap()
    gs = f.getGlyphSet()
    hmtx = f["hmtx"]
    esc = tamano / upm
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    cursor = 0
    for ch in texto:
        nombre = cmap.get(ord(ch))
        if nombre is None:
            raise SystemExit(f"La fuente no tiene el carácter {ch!r}")
        tp = TransformPen(pen, (esc, 0, 0, -esc, x + cursor * esc, y_base))
        gs[nombre].draw(tp)
        cursor += hmtx[nombre][0]
    return pen.getCommands(), cursor * esc

def svg(contenido, ancho, alto, titulo, mono=False):
    color = ' style="color:#111111"' if mono else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ancho:.1f} {alto:.1f}" role="img" aria-label="{titulo}"{color}>'
            f'<title>{titulo}</title>{contenido}</svg>\n')

# Ícono compacto
open(f"{destino}/compacto.svg", "w", encoding="utf-8").write(svg(compacto(False), 48, 48, "Barber’s Factory"))
open(f"{destino}/compacto-mono.svg", "w", encoding="utf-8").write(svg(compacto(True), 48, 48, "Barber’s Factory", mono=True))

# Horizontal: ícono de 48 + nombre en Barlow Condensed 700 + ciudad
nombre_d, ancho_nombre = texto_a_trazo("BARBER’S FACTORY", 30, 58, 30.5)
ciudad_d, ancho_ciudad = texto_a_trazo("CHÍA · FABRICAMOS TU ESTILO", 10.5, 58.4, 44)
ancho = 58 + max(ancho_nombre, ancho_ciudad) + 2
for mono in (False, True):
    color_txt = "currentColor" if mono else LLANTA
    color_sub = "currentColor" if mono else "#6D6E72"
    contenido = (compacto(mono) + f'<path fill="{color_txt}" d="{nombre_d}"/>' + f'<path fill="{color_sub}" d="{ciudad_d}"/>')
    nombre_arch = "horizontal-mono.svg" if mono else "horizontal.svg"
    open(f"{destino}/{nombre_arch}", "w", encoding="utf-8").write(svg(contenido, ancho, 48, "Barber’s Factory", mono=mono))
print("ok, ancho horizontal", round(ancho, 1))
