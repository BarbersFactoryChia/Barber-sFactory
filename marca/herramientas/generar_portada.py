"""Recursos gráficos de la portada (public/portada/): bordes rasgados, textura del muro y semitonos.

Uso:
  python generar_portada.py bordes <carpeta de salida>
  python generar_portada.py semitono <imagen.png> <salida.png> [paso_px] [color #RRGGBB]

- bordes: borde superior e inferior rasgado de un pliego de papel pegado, como SVG que se estira
  a lo ancho (máscara CSS). Siempre salen iguales: el azar tiene semilla fija.
- semitono: convierte una imagen (la insignia rasterizada o una foto real que mande el negocio) en
  puntos de tinta de un solo color sobre fondo transparente, como un afiche impreso. Los puntos más
  grandes van donde la imagen es más oscura. Antes de usar una foto, recórtala al encuadre deseado.

Requisitos: Python 3.12 con pillow.
"""

import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps


def borde(semilla: int, ancho: int = 1200, alto: int = 22, abajo: bool = False) -> str:
    azar = random.Random(semilla)
    puntos = []
    x = 0.0
    while x < ancho:
        # Rasgado irregular: dientes cortos y de vez en cuando una mordida más honda.
        hondo = azar.random() < 0.12
        y = azar.uniform(9, alto - 1) if hondo else azar.uniform(1, 8)
        puntos.append((x, y))
        x += azar.uniform(5, 18)
    puntos.append((ancho, azar.uniform(1, 8)))
    if abajo:
        # El pliego va por encima del rasgado: se rellena desde arriba hasta el borde.
        d = f"M0,0 L{ancho},0 " + " ".join(f"L{px:.1f},{alto - py:.1f}" for px, py in reversed(puntos)) + " Z"
    else:
        d = f"M0,{alto} " + " ".join(f"L{px:.1f},{py:.1f}" for px, py in puntos) + f" L{ancho},{alto} Z"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ancho} {alto}" '
        f'preserveAspectRatio="none"><path d="{d}"/></svg>\n'
    )


def bordes(carpeta: Path) -> None:
    carpeta.mkdir(parents=True, exist_ok=True)
    for i, semilla in enumerate((7, 23, 41), start=1):
        (carpeta / f"rasgado-arriba-{i}.svg").write_text(borde(semilla), encoding="utf-8")
        (carpeta / f"rasgado-abajo-{i}.svg").write_text(borde(semilla + 100, abajo=True), encoding="utf-8")
    print(f"bordes en {carpeta}")


def semitono(entrada: Path, salida: Path, paso: int = 9, color: str = "#111111") -> None:
    imagen = Image.open(entrada).convert("RGBA")
    fondo = Image.new("RGBA", imagen.size, (255, 255, 255, 255))
    gris = ImageOps.grayscale(Image.alpha_composite(fondo, imagen))
    escala = 4  # se dibuja grande y se reduce: círculos con borde suave
    ancho, alto = gris.size
    lienzo = Image.new("L", (ancho * escala, alto * escala), 0)
    dibujo = ImageDraw.Draw(lienzo)
    pixeles = gris.load()
    radio_max = paso * 0.62
    for fila, y in enumerate(range(0, alto, paso)):
        desfase = paso / 2 if fila % 2 else 0  # trama a tresbolillo, como la de imprenta
        x = desfase
        while x < ancho:
            muestras = [
                pixeles[min(ancho - 1, int(x) + dx), min(alto - 1, y + dy)]
                for dx in range(0, paso, 2)
                for dy in range(0, paso, 2)
            ]
            oscuridad = 1 - sum(muestras) / len(muestras) / 255
            r = radio_max * (oscuridad ** 0.8)
            if r > 0.6:
                cx, cy = (x + paso / 2) * escala, (y + paso / 2) * escala
                dibujo.ellipse((cx - r * escala, cy - r * escala, cx + r * escala, cy + r * escala), fill=255)
            x += paso
    mascara = lienzo.resize((ancho, alto), Image.LANCZOS)
    rgb = tuple(int(color.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))
    tinta = Image.new("RGBA", (ancho, alto), rgb + (0,))
    tinta.putalpha(mascara)
    tinta.save(salida, optimize=True)
    print(f"semitono en {salida}: {ancho} x {alto}")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "bordes":
        bordes(Path(sys.argv[2]))
    elif len(sys.argv) >= 4 and sys.argv[1] == "semitono":
        semitono(
            Path(sys.argv[2]),
            Path(sys.argv[3]),
            int(sys.argv[4]) if len(sys.argv) > 4 else 9,
            sys.argv[5] if len(sys.argv) > 5 else "#111111",
        )
    else:
        print(__doc__)
        sys.exit(1)
