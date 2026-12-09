---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: ["components/portada/Portada.tsx","components/juego/ModoBarbero.tsx"]
---

# Portada pública (landing)

Alcance: la ruta "/" (app/page.tsx) y sus componentes (components/portada/), más el juego «Modo barbero» (components/juego/). Modo: Persuade. Quien busca «barbería en Chía» en Google debe entender en segundos qué es, ver que hay horas libres hoy y reservar aquí, no por chat. La reserva (/reservar) y el panel quedan fuera, salvo el enlace directo a una hora.

Público: Chía, 15 a 35 años sobre todo (tendencia, calle, fútbol, música urbana) y también todas las edades; casi siempre desde el celular.

Prueba y contenido: horas libres reales de hoy por barbero, servicios y precios reales (por temporada), reglas reales de la reserva, ranking real del juego. Sin fotos todavía: las trae el dueño esta semana; mientras tanto el semitono muestra la insignia, nunca una foto inventada. Sin reseñas ni cifras inventadas. El juego trae 100 cortes del día para practicar (cambian solos cada día) y un corte del mes, más trabajado, que es el único que cuenta para el ranking; el premio es siempre un corte gratis para el primero al cerrar el mes.

Restricciones: logo, negro llanta y rojo; Barlow Condensed como tipo de madera; campos vacíos sin placeholders; firma «Hecho por Innoverse»; celular común fluido; juego sin librerías y cargado solo al tocar Jugar; Workers Free (3 MiB, 10 ms).

Momento memorable: el afiche rojo pegado en el muro con la cartelera de HOY; tocas una hora, le cae un sello y ya estás reservando.

Pendiente: fotos reales (barberos, local, cortes) para los recortes en semitono; dominio propio.

## Direction contract

THESIS: La barbería se anuncia como se anuncia un baile en Chía: un afiche pegado en el muro cuya cartelera son las horas libres de hoy, y se reserva tocándolo. Rechaza la página estándar de barbería (foto oscura a sangre, título centrado, rejilla de tarjetas de servicios, galería y mapa).

OWN-WORLD: Muro de concreto gris (#BABBBD a #6D6E72) con grano fino; pliegos de papel rojo puro, blanco y negro llanta pegados con borde rasgado, cada uno algo torcido; tinta negra #111111 y blanca; Barlow Condensed 800 en mayúsculas a escala de tipo de madera, en escalones enteros de tamaño; cifras en Atkinson Mono; fotos e insignia como recortes en semitono de puntos; el estado es una marca hecha a mano: sello rojo en la hora tocada, AGOTADO cruzado en la fila sin horas, nunca un color de estado.

STORY: El visitante ve que es una barbería en Chía, que hoy hay horas con nombre de barbero, cuánto cuesta entrar y dónde queda; toca una hora y cae en la reserva con esa hora elegida. Si se queda, ve la lista de precios, los barberos, juega el reto de 60 segundos, se mide en el ranking del mes y reserva «este corte de verdad».

FIRST VIEWPORT: Sobre el muro, arriba: insignia compacta, BARBER'S FACTORY y Reservar en pastilla negra. Ocupando el resto, un afiche rojo girado −1°: dirección y días en tinta negra pequeña; BARBERÍA a ~93 px en negro y EN CHÍA a ~150 px en blanco con sombra de registro corrido; recorte en semitono a la derecha; pliego blanco «HOY» con una fila por barbero y sus horas en pastillas que reservan; franja negra al pie con ENTRADA DESDE $precio real y Reservar en pastilla roja. Asoma el borde del siguiente pliego.

FORM: El afiche pegado, 1.º de la mano sorteada. seed:afe02bce7d8086c2. Interacción firma: los pliegos se pegan al muro con peso al entrar en pantalla (bajan girando y se asientan, sin desvanecerse); tocar una hora le estampa un sello rojo antes de abrir la reserva. El juego vive en su propio afiche de concurso.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
