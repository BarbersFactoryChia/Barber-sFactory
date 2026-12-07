# Genera la imagen para compartir (Open Graph) de la reserva: la insignia y «RESERVA TU CITA» sobre
# el gris concreto, en 1200 x 630. El texto va en trazos (Barlow Condensed 700) para no depender de
# la fuente instalada. Lo importante queda en el centro: WhatsApp a veces recorta la imagen en
# cuadrado.
#
#   python generar_og.py <barlow-condensed-latin-700-normal.woff> ../../public/marca/insignia.svg og.svg
#   node rasterizar.mjs og.svg ../../public/marca/compartir.png
import re
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

fuente_ruta, insignia_ruta, destino = sys.argv[1], sys.argv[2], sys.argv[3]

ANCHO, ALTO = 1200, 630
CONCRETO, LLANTA = "#F1F1F2", "#111111"


def texto_a_trazo(texto, tamano, x, y_base):
    f = TTFont(fuente_ruta)
    esc = tamano / f["head"].unitsPerEm
    cmap, gs, hmtx = f.getBestCmap(), f.getGlyphSet(), f["hmtx"]
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    cursor = 0
    for ch in texto:
        nombre = cmap.get(ord(ch))
        if nombre is None:
            raise SystemExit(f"La fuente no tiene el carácter {ch!r}")
        gs[nombre].draw(TransformPen(pen, (esc, 0, 0, -esc, x + cursor * esc, y_base)))
        cursor += hmtx[nombre][0]
    return pen.getCommands(), cursor * esc


insignia = open(insignia_ruta, encoding="utf-8").read()
vista = re.search(r'viewBox="([^"]+)"', insignia).group(1)
interior = re.sub(r"<title>.*?</title>", "", insignia[insignia.index(">") + 1 : insignia.rindex("</svg>")], flags=re.S)
_, _, vb_ancho, vb_alto = (float(v) for v in vista.split())

alto_insignia = 440
ancho_insignia = alto_insignia * vb_ancho / vb_alto
x_insignia = (ANCHO - ancho_insignia) / 2
y_insignia = 36

tamano = 68
_, ancho_texto = texto_a_trazo("RESERVA TU CITA", tamano, 0, 0)
texto_d, _ = texto_a_trazo("RESERVA TU CITA", tamano, (ANCHO - ancho_texto) / 2, 580)

contenido = (
    f'<rect width="{ANCHO}" height="{ALTO}" fill="{CONCRETO}"/>'
    f'<svg x="{x_insignia:.1f}" y="{y_insignia}" width="{ancho_insignia:.1f}" height="{alto_insignia}" viewBox="{vista}">{interior}</svg>'
    f'<path fill="{LLANTA}" d="{texto_d}"/>'
)
open(destino, "w", encoding="utf-8").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ANCHO} {ALTO}" width="{ANCHO}" height="{ALTO}">{contenido}</svg>\n'
)
print("ok", destino)
