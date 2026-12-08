---
version: 1
slug: "components-reserva-flujoreserva-tsx"
primary_target: "components/reserva/FlujoReserva.tsx"
related_targets: ["app/reservar/page.tsx","app/reservar/[barbero]/page.tsx","app/cita/[token]/page.tsx","components/reserva/GestionCita.tsx"]
---

# Reserva pública

Alcance: /reservar, /reservar/[barbero], /cita/[token] y sus componentes (components/reserva/). Modo: Persuade (el cliente decide reservar aquí en vez de escribir por WhatsApp y reserva). El panel de barberos queda fuera.

Público y tarea: clientes de todas las edades, muchos fijos de su barbero, desde el celular (QR del local, links de cada barbero). Reservar en segundos con su barbero; ver, cambiar o cancelar solos.

Prueba y contenido: horas libres reales, precios reales por barbero y temporada. No hay fotos, reseñas ni cifras: no inventarlas.

Restricciones fijadas por el usuario: logo, colores (negro llanta y rojo) y la franja de chevrones se quedan; todo lo demás puede cambiar. Se siente mal si parece plantilla, si es lento, si reservar cuesta más toques que hoy o si deja de sentirse barbería. Campos vacíos, sin placeholders ni textos de ayuda. Firma discreta «Hecho por Innoverse» en el pie.

Momento memorable: el tablero se enciende con las horas de cada barbero, que entran cifra por cifra, de desenfocadas a nítidas.

Pendiente: fotos de los barberos cuando existan (el campo ya existe).

## Direction contract

THESIS: La reserva abre con lo que un chat no puede dar: las horas libres de cada barbero, ahora, en un tablero que se toca. Rechaza el asistente de tarjetas por defecto (lista de servicios, calendario y formulario en cajas blancas iguales).

OWN-WORLD: Concreto claro como suelo, filas regladas con línea negra de 2 px y nada de tarjetas; nombres de barbero en Barlow Condensed 800 a escala de letrero; horas en Atkinson Hyperlegible Mono tabular dentro de pastillas; negro llanta para lo elegido, rojo solo para «libres», el ahora y el avance; la franja de chevrones como firma, que rueda mientras carga.

STORY: El cliente ve en un vistazo quién tiene hora y cuándo, toca la suya, escoge solo entre los servicios que alcanzan a esa hora con ese barbero, deja nombre y celular y sale con la cita, su enlace y el WhatsApp de su barbero. Entiende que aquí no hay que esperar respuesta.

FIRST VIEWPORT: Encabezado blanco con logo y dirección sobre la franja de chevrones; fecha y hora actual en mono pequeña; «HORAS / LIBRES» a 64 px con LIBRES en rojo; tira de días en pastillas; luego una fila por barbero (iniciales en disco negro, nombre a 34–40 px, tres horas en pastillas y una cuarta para ver todas); barra inferior blanca con la hora elegida y «Elegir servicio» en pastilla negra.

FORM: El tablero de turnos, 1.º de mi lista ordenada. seed:dcb0781a9ba4b915. Interacción firma: las cifras de cada hora entran de desenfocadas y bajas a nítidas, escalonadas por fila; al tocar una hora la pastilla se llena de negro y la barra inferior recibe la selección con el mismo enfoque.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
