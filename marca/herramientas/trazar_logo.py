# Vectoriza la insignia de Barber's Factory a partir del JPEG de WhatsApp.
# Clasifica cada pixel al color de marca más cercano, limpia el ruido del JPEG y traza cada color con potrace.
# Capas: base blanca (dentro de la llanta) + negro + rojo + gris aro + gris navaja. Los huecos entre los
# tacos de la llanta quedan transparentes.
import sys, math
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
import potrace

ruta, salida = sys.argv[1], sys.argv[2]
ESCALA = 2
im = Image.open(ruta).convert("RGB")
W, H = im.size
im2 = im.resize((W * ESCALA, H * ESCALA), Image.LANCZOS)
a = np.asarray(im2).astype(np.int32)

paleta = {
    "blanco": (255, 255, 255),
    "negro": (17, 17, 17),
    "rojo": (255, 0, 0),
    "aro": (186, 187, 189),
    "navaja": (109, 110, 114),
}
nombres = list(paleta)
cols = np.array([paleta[n] for n in nombres], dtype=np.int32)
d = ((a[:, :, None, :] - cols[None, None, :, :]) ** 2).sum(-1)
etiquetas = d.argmin(-1).astype(np.uint8)
# filtro de moda para limpiar bordes del JPEG
et = Image.fromarray(etiquetas * 40)
et = et.filter(ImageFilter.ModeFilter(5))
etiquetas = (np.asarray(et) // 40).astype(np.uint8)

idx = {n: i for i, n in enumerate(nombres)}
rojo = etiquetas == idx["rojo"]
no_blanco = etiquetas != idx["blanco"]
fy, fx = np.nonzero(no_blanco)
cx, cy = (fx.min() + fx.max()) / 2, (fy.min() + fy.max()) / 2
print(f"bbox x {fx.min()/ESCALA:.0f}-{fx.max()/ESCALA:.0f} y {fy.min()/ESCALA:.0f}-{fy.max()/ESCALA:.0f}")
ys, xs = np.nonzero(rojo)
r = np.hypot(xs - cx, ys - cy)
r_rojo = np.percentile(r, 99.5)
# radio interior de la llanta: perfil radial de negro; tras el anillo rojo hay un borde negro fino,
# luego un aro blanco (fracción de negro ~0) y luego los tacos de la llanta.
negro = etiquetas == idx["negro"]
rr = np.hypot(xx_ := (np.mgrid[0:etiquetas.shape[0], 0:etiquetas.shape[1]][1] - cx), np.mgrid[0:etiquetas.shape[0], 0:etiquetas.shape[1]][0] - cy).astype(int)
tot = np.bincount(rr.ravel())
neg = np.bincount(rr.ravel(), weights=negro.ravel())
frac = neg / np.maximum(tot, 1)
r0 = int(r_rojo)
k = r0
while k < len(frac) and frac[k] > 0.05: k += 1      # sale del borde negro fino
while k < len(frac) and frac[k] <= 0.05: k += 1     # cruza el aro blanco
r_llanta_int = float(k)
print(f"centro=({cx/ESCALA:.1f},{cy/ESCALA:.1f}) r_rojo={r_rojo/ESCALA:.1f} r_llanta_int={r_llanta_int/ESCALA:.1f}")

# fuera del círculo de la llanta solo cuenta el negro (tacos); el blanco exterior es transparente
yy, xx = np.mgrid[0:etiquetas.shape[0], 0:etiquetas.shape[1]]
dentro = np.hypot(xx - cx, yy - cy) <= r_llanta_int + 1.5 * ESCALA

def trazar(mascara, turd):
    bm = potrace.Bitmap(~mascara)  # potracer traza la región False
    plist = bm.trace(turdsize=turd, alphamax=1.0, opticurve=True, opttolerance=0.2)
    partes = []
    f = lambda p: f"{p.x / ESCALA:.2f} {p.y / ESCALA:.2f}"
    for curva in plist:
        partes.append("M" + f(curva.start_point))
        for s in curva.segments:
            if s.is_corner:
                partes.append("L" + f(s.c) + "L" + f(s.end_point))
            else:
                partes.append("C" + f(s.c1) + " " + f(s.c2) + " " + f(s.end_point))
        partes.append("Z")
    return "".join(partes)

capas = []
for nombre, color, turd in [("negro", "#111111", 30), ("rojo", "#FF0000", 30), ("aro", "#BABBBD", 20), ("navaja", "#6D6E72", 12)]:
    m = etiquetas == idx[nombre]
    if nombre != "negro":
        m = m & dentro
    m = ndimage.binary_opening(m, iterations=1) if nombre in ("aro", "navaja") else m
    dpath = trazar(m, turd)
    capas.append((nombre, color, dpath))
    print(nombre, "longitud path", len(dpath))

r_base = r_llanta_int / ESCALA + 1.0
vb = f"0 0 {W} {H}"
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="Barber\'s Factory">',
       f'<title>Barber\'s Factory</title>',
       f'<circle cx="{cx/ESCALA:.2f}" cy="{cy/ESCALA:.2f}" r="{r_base:.2f}" fill="#FFFFFF"/>']
for nombre, color, dpath in capas:
    svg.append(f'<path fill="{color}" fill-rule="evenodd" d="{dpath}"/>')
svg.append("</svg>")
open(salida, "w", encoding="utf-8").write("\n".join(svg))
print("ok", salida)
