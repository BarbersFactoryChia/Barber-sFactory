# Cómo se generaron los logos

Los archivos de `public/marca/` salen de `marca/original/logo-whatsapp.jpeg` (la imagen que envió el negocio).
Si llega el archivo original del diseñador (AI, PDF, SVG o PNG grande), reemplaza a `insignia.svg` y estos scripts dejan de ser necesarios.

Requisitos: Python 3.12 con `pillow numpy scipy potracer fonttools brotli`.

1. Insignia (vectorización por color): `python trazar_logo.py ../original/logo-whatsapp.jpeg ../../public/marca/insignia.svg`
2. Ícono compacto y horizontal (dibujados a partir del logo; el texto en Barlow Condensed 700 convertido a trazos):
   `python generar_logos.py <ruta a barlow-condensed-latin-700-normal.woff> ../../public/marca`
   La fuente se obtiene del paquete npm `@fontsource/barlow-condensed`.
