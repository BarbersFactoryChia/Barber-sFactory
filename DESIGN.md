---
name: Barber's Factory
description: Reserva pública de una barbería de Chía, en forma de tablero de turnos.
colors:
  llanta: "#111111"
  asfalto: "#2A2A2D"
  navaja: "#6D6E72"
  aro: "#BABBBD"
  concreto: "#F1F1F2"
  blanco: "#FFFFFF"
  rojo: "#FF0000"
  rojo-taller: "#C80000"
  aviso-fondo: "#FFF3D6"
  aviso-texto: "#8A5300"
  correcto: "#1F7A4D"
  papel-afiche: "#FBFBFA"
  rojo-afiche-hover: "#E00000"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "64px"
    fontWeight: 800
    lineHeight: 0.86
    letterSpacing: "normal"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "48px"
    fontWeight: 800
    lineHeight: 0.9
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 0.9
  title-ancha:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 0.9
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.33
  cifras:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "18px"
    fontWeight: 700
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  afiche-barberia:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "25.4cqw"
    fontWeight: 800
    lineHeight: 0.8
    letterSpacing: "-0.012em"
  afiche-registro:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "40.5cqw"
    fontWeight: 800
    lineHeight: 0.8
    letterSpacing: "-0.012em"
  afiche-titulo:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "21cqw"
    fontWeight: 800
    lineHeight: 0.82
    letterSpacing: "-0.01em"
  afiche-fila:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1
  afiche-dato:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.05em"
  afiche-pastilla:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
  afiche-entrada:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(38px, 11cqw, 56px)"
    fontWeight: 800
    lineHeight: 1
    fontFeature: "tnum"
  afiche-hora:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  juego-total:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "64px"
    fontWeight: 800
    lineHeight: 0.85
    fontFeature: "tnum"
  codigo-reclamo:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.18em"
rounded:
  marca: "2px"
  control: "10px"
  tarjeta: "14px"
  pastilla: "9999px"
  mando: "12px"
spacing:
  pastillas: "8px"
  margen: "16px"
  bloque: "24px"
  tablero: "72rem"
  pasos: "36rem"
  muro: "1200px"
  entre-pliegos: "34px"
  borde-rasgado: "16px"
components:
  button-primary:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    typography: "{typography.display}"
    rounded: "{rounded.pastilla}"
    padding: "12px 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.asfalto}"
  button-primary-disabled:
    backgroundColor: "{colors.concreto}"
    textColor: "{colors.navaja}"
  button-secondary:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.llanta}"
    rounded: "{rounded.pastilla}"
    padding: "12px 24px"
    height: "48px"
  button-secondary-hover:
    backgroundColor: "{colors.concreto}"
  button-destructive:
    backgroundColor: "{colors.rojo-taller}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.pastilla}"
    padding: "12px 24px"
    height: "48px"
  pill-hour:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.llanta}"
    typography: "{typography.cifras}"
    rounded: "{rounded.pastilla}"
    height: "48px"
  pill-hour-selected:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
  pill-day:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.llanta}"
    rounded: "{rounded.pastilla}"
    width: "56px"
    height: "64px"
  pill-day-selected:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
  input-field:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.llanta}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
  notice:
    backgroundColor: "{colors.aviso-fondo}"
    textColor: "{colors.aviso-texto}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
  alert:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.rojo-taller}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
  ticket:
    backgroundColor: "{colors.blanco}"
    rounded: "{rounded.tarjeta}"
  ticket-band:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    padding: "16px 20px 20px"
  afiche-pastilla-negra:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    typography: "{typography.afiche-pastilla}"
    rounded: "{rounded.pastilla}"
    padding: "0 18px"
    height: "44px"
  afiche-pastilla-negra-hover:
    backgroundColor: "{colors.asfalto}"
  afiche-pastilla-roja:
    backgroundColor: "{colors.rojo}"
    textColor: "{colors.blanco}"
    typography: "{typography.afiche-pastilla}"
    rounded: "{rounded.pastilla}"
    padding: "0 18px"
    height: "44px"
  afiche-pastilla-roja-hover:
    backgroundColor: "{colors.rojo-afiche-hover}"
  pliego-rojo:
    backgroundColor: "{colors.rojo}"
    textColor: "{colors.llanta}"
    padding: "30px 18px 32px"
  pliego-blanco:
    backgroundColor: "{colors.papel-afiche}"
    textColor: "{colors.llanta}"
    padding: "30px 18px 32px"
  pliego-negro:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    padding: "30px 18px 32px"
  cartelera:
    backgroundColor: "{colors.papel-afiche}"
    textColor: "{colors.llanta}"
    padding: "12px 12px 8px"
  hora-cartelera:
    textColor: "{colors.llanta}"
    typography: "{typography.afiche-hora}"
    rounded: "{rounded.pastilla}"
    height: "44px"
  entrada:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    typography: "{typography.afiche-entrada}"
    padding: "16px 18px 32px"
  ficha-pedido:
    backgroundColor: "{colors.papel-afiche}"
    textColor: "{colors.llanta}"
    padding: "14px 16px 12px"
  boton-jugar:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.pastilla}"
    padding: "0 40px"
    height: "60px"
  herramienta:
    backgroundColor: "{colors.papel-afiche}"
    textColor: "{colors.llanta}"
    rounded: "{rounded.mando}"
    height: "64px"
  herramienta-selected:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
  ranking-concurso:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    padding: "16px 16px 12px"
  premio:
    backgroundColor: "{colors.rojo}"
    textColor: "{colors.llanta}"
    padding: "10px 12px"
  corte-del-mes:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.llanta}"
    padding: "12px 14px 14px"
  boton-jugar-mes:
    backgroundColor: "{colors.rojo}"
    textColor: "{colors.blanco}"
    rounded: "{rounded.pastilla}"
    height: "56px"
  vale-corte-del-mes:
    backgroundColor: "{colors.blanco}"
    textColor: "{colors.rojo-taller}"
    padding: "0 16px"
  codigo-reclamo:
    textColor: "{colors.rojo-taller}"
    typography: "{typography.codigo-reclamo}"
    padding: "4px 10px 2px"
  resultado-juego:
    backgroundColor: "{colors.llanta}"
    textColor: "{colors.blanco}"
    typography: "{typography.juego-total}"
    padding: "12px 14px 10px"
---

# Design System: Barber's Factory

## Overview

**Creative North Star: "El tablero de turnos"**

La reserva pública es un tablero de taller pegado a la pared: suelo de concreto claro, filas regladas con línea negra de 2 px, un nombre de barbero por fila a escala de letrero y sus horas libres en pastillas que se tocan. No hay tarjetas apiladas ni asistente de cajas blancas; la información se ordena por reglas horizontales y por tamaño de letra, no por contenedores. El mundo sale del logo: el negro de la llanta, el rojo puro del disco, el gris de los aros y la franja de chevrones que funciona como firma y como indicador de carga.

La densidad es de mostrador: todo se toca con el pulgar (área mínima de 48 px), las cifras se alinean en columnas tabulares y cada pantalla dice una sola cosa en grande. El tono es directo y de oficio, sin adornos: lo elegido se llena de negro, lo libre se dice en rojo, y lo demás es gris navaja.

El sistema documentado aquí cubre la reserva pública (/reservar, /reservar/[barbero], /cita/[token]). El panel de barberos (app/panel) todavía no está rediseñado: queda pendiente y no forma parte de este mundo hasta que se rehaga con él.

**Key Characteristics:**
- Filas regladas en negro (2 px) en lugar de tarjetas.
- Barlow Condensed 800 en mayúsculas a escala de letrero para nombres, títulos y botones.
- Cifras en Atkinson Hyperlegible Mono tabular, solo para horas, dinero, fechas y teléfonos.
- Todo lo que se toca es pastilla (radio completo), con 48 px mínimos.
- Negro llanta para lo elegido; rojo puro solo para «libres», el ahora y el avance.
- La franja de chevrones como firma: separa el encabezado, corta la ficha de la cita y rueda mientras carga.

## Colors

Una paleta de taller sacada del logo: negro y grises de llanta sobre concreto claro, con un rojo puro que aparece poco y siempre con significado.

### Primary
- **Negro Llanta** (llanta): texto principal, reglas del tablero, botón principal, pastilla elegida, banda de la ficha de la cita, foco de teclado. Es el color de «esto es lo tuyo».
- **Rojo Disco** (rojo): el rojo puro del logo. Solo para la palabra «libres» del título, el punto del «ahora» y el paso actual de la barra de pasos. Nunca para texto pequeño sobre blanco.

### Secondary
- **Rojo Taller** (rojo-taller): el rojo legible (6,1:1 sobre blanco). Errores de campo, alertas, el marco de la confirmación de cancelar y el botón destructivo «Cancelar cita». También el cursor de los campos.

### Neutral
- **Asfalto** (asfalto): superficie oscura secundaria; estado hover del botón principal.
- **Gris Navaja** (navaja): texto secundario (5,1:1 sobre blanco): detalles de fila, la línea del ahora, sufijos am/pm, días sin horas, el pie.
- **Gris Aro** (aro): bordes y piezas no textuales: el contorno de las pastillas libres, el aro alrededor del disco de iniciales, pasos pendientes, divisores finos, el borde de la barra inferior.
- **Concreto** (concreto): el suelo de toda la página; también hover de los botones blancos y fondo de los botones deshabilitados.
- **Blanco** (blanco): encabezado, barra inferior, pastillas, campos y la ficha de la cita.

### Estados
- **Aviso** (aviso-fondo con aviso-texto): avisos reales que no son error, como «la hora que elegiste ya la tomaron».
- **Correcto** (correcto): verde de confirmación definido en la marca; la reserva pública todavía no lo usa.

### Named Rules
**La regla del rojo con permiso.** El rojo puro (#FF0000) solo marca tres cosas: lo libre, el ahora y el avance. Errores y acciones destructivas usan rojo-taller (#C80000). Si un rojo no está diciendo «libre», «ahora» o «aquí vas», está mal puesto.

**La regla de lo elegido en negro.** Seleccionar algo lo llena de negro llanta con texto blanco: pastilla de hora, día, servicio marcado. No hay otro color de selección.

## Typography

**Display Font:** Barlow Condensed 600/700/800 (con Arial Narrow, sans-serif)
**Body Font:** Atkinson Hyperlegible Next (con system-ui, Segoe UI, Roboto, Arial)
**Label/Mono Font:** Atkinson Hyperlegible Mono (con ui-monospace, Cascadia Mono, Consolas), siempre con cifras tabulares

**Character:** Un letrero condensado y pesado para lo que se lee de lejos, y una letra de interfaz hecha para la legibilidad para todo lo demás; clientes de todas las edades leen desde el celular. Las fuentes se sirven desde el mismo dominio (next/font), sin peticiones a Google.

### Hierarchy
- **Display** (800, 64 px en celular y 96 px en pantalla ancha, interlineado 0,86, mayúsculas): solo «HORAS LIBRES», el título del tablero.
- **Headline** (800, 48 px, 0,9, mayúsculas, text-balance): títulos de paso («¿Qué te vas a hacer?», «Tus datos», «Tu cita quedó reservada», «Tu cita»).
- **Title** (800, 34 px en celular y 40 px en ancho, 0,9, mayúsculas): nombre del barbero en su fila. La misma voz a 30 px nombra cada servicio, a 24 px el texto de los botones de pastilla negra y el barbero en el resumen.
- **Body** (400, 16 px; 18 px en campos y en el resumen del paso de servicio): todo el texto de interfaz.
- **Label** (700, 12 px): nombres de día en las pastillas, franjas del día («Mañana», «Tarde»), detalle de cada fila en 12 px regular.
- **Cifras** (700, 16–18 px en pastillas con tracking -0,025em; 48 px en la hora grande de la ficha y del resumen): horas, precios, fechas y celulares.

### Named Rules
**La regla de la mono con oficio.** La monoespaciada solo lleva horas, dinero, fechas y teléfonos (y el enlace de la cita, que se copia). Nunca títulos, etiquetas ni texto corrido.

**La regla de la hora grande.** Una hora destacada se escribe con las cifras grandes y «a. m./p. m.» a 0,42 del tamaño, sin partirse en dos líneas.

**La regla sin antetítulo.** Ningún título lleva una línea pequeña encima (kicker, eyebrow, «paso 2 de 4»). El avance lo dice la barra de pasos; el título habla solo.

## Layout

Una columna con margen lateral de 16 px. El tablero usa un ancho máximo de 72rem; los pasos de servicio, datos y la cita, 36rem, porque son lectura de una sola columna. En celular cada fila del tablero apila disco y nombre arriba y una rejilla de 4 pastillas debajo (3 horas y «+N más»); desde 768 px la fila pasa a dos columnas (16rem para el barbero, el resto para 8 pastillas: 7 horas y «+N más»). Las pastillas van separadas 8 px; las filas tienen 16 px de aire vertical (20 px en ancho). Los bloques de cada paso se separan 24 px.

La barra inferior es fija, blanca, con borde superior gris aro y respeta el área segura del teléfono. En el tablero solo aparece cuando hay una hora elegida; en servicio y datos siempre está, con el resumen arriba y el botón principal debajo (al lado en pantalla ancha). La tira de días se desplaza de lado con anclaje por pastilla y su propia barra delgada en gris aro.

Puntos de corte observados: 768 px (tablero a dos columnas, 8 pastillas), 390 px (cifras de pastilla de 16 a 18 px), por debajo de 360 px se ocultan los sufijos am/pm.

## Elevation & Depth

Plano. No hay sombras en ninguna pieza: la profundidad se dice con reglas negras, contornos de 1,5 px y relleno negro para lo elegido. El único uso de box-shadow es el foco de teclado de dos tonos (contorno de 3 px negro con halo blanco de 2 px, invertido sobre fondos oscuros), que es accesibilidad, no elevación.

### Named Rules
**La regla de la regla, no la caja.** Lo que en otro sitio sería una tarjeta aquí es una fila entre dos reglas de 2 px. La única pieza con contorno de tarjeta es la ficha de la cita, porque es un objeto que el cliente se lleva.

## Shapes

Tres formas y nada más. La pastilla (radio completo) para todo lo que se toca: horas, días, botones, «+N más», «Próxima», el check de servicio. Las esquinas de 10 px (control) para campos, avisos y alertas. Las de 14 px (tarjeta) para la ficha de la cita y la confirmación de cancelar. Los discos de iniciales son círculos de 44 px con aro gris separado 2 px, como la llanta del logo.

La barra de pasos es el mango de la navaja del logo: segmentos de 14 px de alto con esquinas de 2 px y la punta triangular en gris aro. La franja de chevrones (12 px de alto, módulo de 16 px) es la firma: debajo del encabezado, como corte de la ficha de la cita y encima de los botones mientras se guarda.

Los íconos son propios: trazo de 2,25, puntas redondas, del color del texto (atrás, siguiente, marca). No se usan glifos ni librerías de íconos.

## Components

### Buttons
Pastillas confiadas, como las horas.
- **Shape:** pastilla, 48 px mínimos de alto, ancho completo en celular.
- **Primary:** negro llanta, texto en Barlow Condensed 800 de 24 px en mayúsculas, blanco, con flecha de siguiente al final cuando avanza. Hover a asfalto; deshabilitado en concreto con texto navaja.
- **Secondary:** blanco con contorno interior negro de 2 px, texto en negrita de interfaz. Hover a concreto. Para agregar al calendario, guardar en WhatsApp, escribirle al barbero, volver.
- **Destructive:** rojo-taller con la voz del principal; hover a negro. Solo para confirmar una cancelación, dentro de un recuadro con marco rojo-taller de 2 px.
- **Enlace de texto:** negrita subrayada a 4 px con trazo de 2 px.
- **Atrás:** texto en negrita con ícono, sin fondo.

### Chips
- **Pastilla de hora:** blanca con contorno gris aro de 1,5 px; hover cambia el contorno a negro; elegida se llena de negro y el sufijo pasa a gris aro. Cifras mono 700, sufijo am/pm de 11 px en navaja.
- **Pastilla «+N más»:** igual de tamaño, contorno negro de 1,5 px: se distingue como acción, no como hora.
- **Pastilla de día:** 56 × 64 px, nombre del día en 12 px y número en mono de 20 px. Elegida en negro; sin horas, tachada en navaja y sin poder tocarse.

### Cards / Containers
- **Ficha de la cita:** esquinas de 14 px, blanca con contorno gris aro de 1 px. Arriba una banda negra con el día, la hora grande de 48 px y el barbero en Barlow; la franja de chevrones como línea de corte; debajo una lista con servicio, total y dónde, separada por líneas concreto. Tachada entera cuando la cita se canceló.
- **Shadow Strategy:** ninguna (ver Elevation & Depth).

### Inputs / Fields
- **Style:** blancos, esquinas de 10 px, contorno interior gris aro de 1 px, texto de 18 px; el celular en mono. Etiqueta corta en negrita encima. Campos siempre vacíos.
- **Focus:** el foco de dos tonos del sistema; el cursor es rojo-taller.
- **Error:** el contorno pasa a rojo-taller de 2 px y debajo aparece el mensaje en 14 px rojo-taller.
- **Servicios:** filas de selección, no casillas: cada servicio es una fila con línea gris aro debajo, nombre en Barlow 30 px, minutos en mono y precio en mono a la derecha; marcada se llena de negro con un check blanco en círculo. Los que no alcanzan a esa hora quedan en navaja con la razón.

### Navigation
- **Encabezado:** blanco, logo horizontal de 30 px de alto a la izquierda (vuelve a la reserva), dirección en 12 px navaja a la derecha y la franja de chevrones debajo, que rueda mientras se cargan horas o se guarda.
- **Barra de pasos (mango de la navaja):** pasos hechos en negro, el actual en rojo, los pendientes en gris aro, con la punta del mango al final.
- **Pie:** «Política de datos» a la izquierda y la firma «Hecho por **Innoverse**» a la derecha, en 14 px navaja; hover a negro.

### Fila del tablero
La pieza firma. Regla negra de 2 px arriba, disco de iniciales negro con aro gris, nombre del barbero en Barlow 800 mayúsculas, los servicios que hace en 12 px navaja y sus horas en pastillas. Al final, «El primero libre» con el logo compacto como disco, que junta las horas de todos sin repetir. Abierta, la fila agrupa todas las horas por franja del día (sin am/pm, porque la franja ya lo dice). Sin horas ese día, ofrece la pastilla «Próxima» con la fecha y la hora en mono.

### Línea del ahora
Debajo del título, en mono 14 px navaja: «hoy, [fecha]» y, separado por un punto medio, el punto rojo de 8 px con «ahora [hora]», que se actualiza solo.

### Movimiento
Un solo movimiento propio: las cifras de cada hora entran de desenfocadas y bajas a nítidas (650 ms, salida exponencial), escalonadas por fila y columna, y la barra inferior recibe la selección con el mismo enfoque. Aparte, la franja de chevrones rueda mientras carga. Ambos se apagan con movimiento reducido. Las transiciones de color son de 150 ms y el atenuado del tablero al cargar, de 200 ms.

## Do's and Don'ts

### Do:
- **Do** separar contenido con reglas negras de 2 px antes que con cajas.
- **Do** hacer pastilla todo lo que se toca, con 48 px mínimos de alto y ancho.
- **Do** llenar de negro llanta lo elegido y dejar en blanco con contorno gris aro lo disponible.
- **Do** escribir horas, dinero, fechas y teléfonos en Atkinson Hyperlegible Mono con cifras tabulares.
- **Do** mostrar el dinero siempre en pesos enteros, sin decimales.
- **Do** dejar los campos vacíos, con una etiqueta corta encima y mensajes solo para errores o advertencias reales.
- **Do** usar la franja de chevrones como indicador de carga en vez de un spinner.
- **Do** apagar el enfoque de las cifras y la franja que rueda con prefers-reduced-motion.

### Don't:
- **Don't** usar el rojo puro (#FF0000) fuera de «libres», el ahora y el avance; errores y acciones destructivas van en rojo-taller (#C80000).
- **Don't** poner placeholders, valores de ejemplo ni párrafos de ayuda en los formularios.
- **Don't** usar la monoespaciada para títulos, etiquetas o texto corrido.
- **Don't** poner un antetítulo (kicker o eyebrow) encima de los títulos.
- **Don't** añadir sombras de elevación; el sistema es plano.
- **Don't** agregar otros movimientos decorativos además del enfoque de las cifras y la franja que rueda.
- **Don't** mostrar centavos ni decimales en precios.
- **Don't** aplicar este sistema al panel de barberos como si ya estuviera rediseñado; queda pendiente.

## Portada pública (/): «El afiche pegado»

Esta sección registra la portada tal como quedó construida (app/page.tsx, components/portada/, components/juego/). Es una superficie con mundo propio: las secciones de arriba siguen mandando en /reservar, /reservar/[barbero] y /cita/[token]; aquí mandan las reglas de esta sección. Donde la portada usa algo que la reserva prohíbe (rojo puro como papel, sombra de papel sobre el muro), es material del mundo del afiche y no se lleva a la reserva.

**Creative North Star: "El afiche pegado"**

La barbería se anuncia como se anuncia un baile en Chía: pliegos de papel pegados en un muro de concreto, cada uno algo torcido y con el borde rasgado, y el primero trae la cartelera con las horas libres de hoy. Se reserva tocando el afiche. Los tokens de esta superficie llevan el prefijo `afiche-`, `pliego-`, `cartelera`, `entrada`, `premio`, `ranking-concurso`, `corte-del-mes`, `boton-jugar-mes`, `vale-corte-del-mes`, `codigo-reclamo`, `ficha-pedido`, `boton-jugar`, `herramienta` y `resultado-juego` en el frontmatter.

**Key Characteristics:**
- Muro de concreto gris con grano; encima, pliegos rojo puro, blanco papel y negro llanta, rasgados arriba y abajo y girados menos de 1,2°.
- Barlow Condensed 800 en mayúsculas a escala de tipo de madera, medida en unidades del propio afiche (cqw), con una segunda tinta corrida de registro.
- Atkinson Hyperlegible Next para el texto de interfaz y Atkinson Hyperlegible Mono para horas y puntajes.
- Recortes en semitono de puntos, solo de la insignia y del maniquí del juego.
- El estado es una marca hecha a mano: sello rojo «TUYA» en la hora tocada, AGOTADO tachado con un trazo negro, check rojo en el pedido del juego.

### Colores del afiche
- **Muro:** fondo gris aro (aro) con el grano de `/portada/muro.svg` (ruido fractal en tesela de 360 px) sobre un degradado vertical de #C3C4C6 a #A9ABAD. El gris navaja (navaja) es la sombra del muro y la tinta de lo agotado.
- **Pliego rojo** (rojo): el afiche principal y el del concurso. Tinta negra llanta encima y blanco solo en la tipografía de madera con registro corrido y en el texto de las pastillas rojas.
- **Pliego blanco** (papel-afiche): precios, cómo llegar, preguntas, la cartelera HOY y las fichas del juego. Es un blanco papel, no el blanco puro de la interfaz.
- **Pliego negro** (llanta): la nómina de barberos, la franja de entrada, el ranking y la tarjeta del puntaje; tinta blanca, cifras de dorsal y de puesto en rojo puro.
- **Segunda línea del título:** rojo puro sobre papel negro; rojo-taller (#C80000) sobre papel blanco, porque ahí el texto es pequeño.
- **Botón rojo** (rojo con texto blanco; hover a rojo-afiche-hover): solo «Reservar» en la franja de entrada, encima del negro.

**La regla de los tres papeles.** Todo pliego es rojo, blanco papel o negro llanta, con tinta negra o blanca. No hay cuarto papel ni color de estado: lo agotado se dice con un tachón y lo tocado con un sello.

### Tipografía del afiche
- **Madera** (Barlow Condensed 800, mayúsculas): los tamaños se miden en cqw del contenedor `afiche`, así el título crece con el pliego como en un impreso. BARBERÍA a 25,4cqw (13,4cqw desde 760 px de afiche), interlineado 0,8; EN CHÍA a 40,5cqw (21,5cqw), blanca con la segunda tinta. Los títulos de los demás pliegos van de 15 a 21cqw con interlineado 0,82.
- **Segunda tinta corrida:** `text-shadow: 0.022em 0.016em 0 #111111` sobre letra blanca. Solo en tipografía de madera grande sobre papel rojo: EN CHÍA, BARBERO del concurso, el nombre del premio y (en canvas, 6 px y 5 px) la imagen para compartir.
- **Título con segunda línea:** la segunda línea de un título de pliego va debajo, a 0,46 em y en rojo (Precios / y servicios, La nómina / Escoge tu barbero, Ranking / de [mes], el pedido / el pedido de hoy). Nunca encima.
- **Datos del cartel** (Barlow 700, 15 px, tracking 0,05em): la línea de dirección y días del afiche principal, «Corte desde» de la franja, «Toca una hora y es tuya».
- **Interfaz** (Atkinson Hyperlegible Next 400, 15–16 px): notas de servicio, respuestas, premio, ranking vacío.
- **Cifras** (Atkinson Hyperlegible Mono 700, tabulares): horas de la cartelera (16 px; 21 px desde 760 px, sufijo am/pm a 10–12 px), reloj del juego (30 px), puntos del ranking (18 px), desglose del resultado (15 px) y el código de reclamo (24 px, tracking 0,18em). Los precios y el puntaje total, en cambio, van en Barlow 800 con cifras tabulares, porque son letrero.

**La regla de la madera medida en el afiche.** La tipografía de madera se dimensiona en cqw del contenedor `afiche`, no del viewport; los textos de interfaz y las pastillas quedan en px.

### Layout del afiche
- **Collage:** una columna con 34 px entre pliegos en celular; desde 900 px de viewport, rejilla de 12 columnas (máximo 1200 px, separación 44 × 36 px), con pliegos a lo ancho, 7 + 5 columnas y 5 + 7 columnas, y el de la derecha bajado 48 px o 32 px para que no queden alineados.
- **Contenedor:** cada pliego es `container: afiche / inline-size`. A 420 px de afiche la fila de la cartelera pasa a nombre y horas en la misma línea; a 760 px el afiche principal se arma en dos columnas (título a la izquierda, cartelera a la derecha con la insignia metida bajo su esquina, franja de entrada a todo el ancho) y el concurso pone el juego a la izquierda y el ranking a la derecha con el maniquí debajo.
- **Primer pantallazo (celular):** barra con insignia compacta, BARBER'S FACTORY y Reservar; el afiche rojo con dirección y días, BARBERÍA / EN / CHÍA, la insignia en semitono girada 8° a la derecha, la cartelera HOY y la franja de entrada; asoma el borde rasgado del pliego de precios.
- La barra y el pie van pintados directo sobre el muro, sin papel.

### Profundidad del afiche
El único relieve es el del papel sobre el muro. Cada pliego lleva dos sombras suaves en un envoltorio (`drop-shadow(0 2px 2px rgb(17 17 17 / 0.16)) drop-shadow(0 10px 18px rgb(17 17 17 / 0.12))`), porque la máscara del borde rasgado recortaría la del propio pliego. Los papeles pegados encima de un pliego (cartelera, pedido, ranking, lienzo del juego) llevan `0 1px 1px` más `0 6px 14px` (8–18 px en el ranking y el lienzo). El grano del muro se repite sobre cada pliego al 14 % en multiplicar (10 % en trama sobre el negro).

**La regla del papel, no la tarjeta.** La sombra existe porque hay un papel pegado en un muro. Nada que no sea un pliego o un papel pegado sobre él lleva sombra.

### Formas del afiche
- **Borde rasgado:** máscara de 16 px arriba y abajo con tres pares de SVG (`rasgado-arriba-1..3`, `rasgado-abajo-1..3`); los lados quedan rectos. Los pliegos no tienen esquinas redondeadas.
- **Giros:** pliegos entre −1,1° y 0,9°; cartelera 0,7°, pedido −0,8°, ranking 1°, tarjeta del puntaje −1,2°, código −2°, insignia 8°, maniquí 6°, sello −11°.
- **Pastillas:** todo lo que se toca es pastilla (999 px), salvo las herramientas del juego (esquinas de 12 px) y el campo de apodo (10 px). Las horas van con contorno negro de 2 px sobre papel; «+N» con el mismo contorno en guiones.
- **Íconos:** SVG propios de trazo (cruz de las preguntas, que gira 45° al abrir; máquina, tijera, navaja y cera; estrellas; check). Sin glifos.

### Componentes del afiche
- **Barra:** insignia compacta de 32 px y BARBER'S FACTORY en Barlow 800 de 19 px; a la derecha, Reservar en pastilla negra (44 px de alto, Barlow 800 de 18 px).
- **Cartelera «HOY»:** papel blanco girado 0,7° dentro del afiche rojo; título HOY (o el día que muestra) en Barlow 800 de 34–52 px y, a la derecha, «Toca una hora y es tuya» en rojo-taller. Hasta 5 filas, cada una con regla negra de 2 px arriba, el nombre del barbero en Barlow 800 (20 px; 28 px desde 760) que lleva a su reserva y 3 horas en pastilla (44 px de alto; 48 px desde 760) más «+N» (dashed) que abre todas sus horas. Más de 5 barberos: enlace «Ver los N barberos». Cada hora es un enlace real a `/reservar?barbero=…&hora=…`, que funciona también sin JavaScript.
- **Sello en la hora tocada:** al tocar una hora cae encima un sello rojo puro con doble marco y la palabra TUYA en Barlow 800, girado −11°; vibra 12 ms si el teléfono puede y abre la reserva a los 360 ms. Clic con modificador o del medio abre el enlace normal.
- **AGOTADO:** barbero sin horas ese día: la palabra AGOTADO en Barlow 800 de 22 px, gris navaja, cruzada por un trazo negro de 3 px girado −7°; al lado, «Próxima: [día, hora]» en Atkinson 700 subrayado, que lleva a esa hora.
- **Franja de entrada:** banda negra a sangre en el pie del afiche rojo, con «Corte desde» (Barlow 700 15 px, gris aro) sobre el precio real en Barlow 800 de 38–56 px blanco, y Reservar en pastilla roja. Sin catálogo, dice «Reserva en línea».
- **Precios:** pliego blanco; cada servicio entre reglas negras de 2 px, nombre y precio en Barlow 800 de 24–36 px («desde» encima del precio cuando varía), minutos y descripción en Atkinson 15 px.
- **La nómina:** pliego negro; cada barbero con su dorsal en rojo puro (Barlow 800 de 54–84 px), el nombre en Barlow 800 blanco y su próxima hora. Si el barbero tiene foto, va a la derecha en gris con más contraste.
- **Afiche del concurso:** pliego rojo con el título en escalones de madera: MODO negro, BARBERO blanco con segunda tinta y «Un corte nuevo cada día». Debajo, el corte del día en papel blanco (nombre en Barlow 800 y segunda línea «corte n.º N de 100» a media altura en rojo-taller, requisitos entre reglas, y «N días seguidos · N de 100 cortes con tres estrellas» en Barlow mayúscula cuando la persona ya ha jugado) y Jugar en pastilla negra de 60 px con el maniquí en semitono al lado. El ranking es un papel negro girado 1°: «Ranking / de [mes]» con la segunda línea en rojo puro; el bloque del premio en rojo, siempre «Corte gratis / al mejor de [mes]» con una línea que explica cómo se gana y se reclama; debajo, el **corte del mes** en un papel blanco girado −1,4° (nombre en Barlow 800, «el corte del mes · 90 segundos» en rojo-taller, sus requisitos entre reglas) con «Jugar por el corte gratis» en pastilla roja de 56 px; luego los puestos con el número en rojo (40 px el primero, 28 px el resto), el apodo en Barlow 800 de 24 px y los puntos en mono, y al pie «Ganó [mes pasado]: APODO con N».
- **Cabecera del juego:** ficha de papel blanco con el pedido (Barlow 800 de 34 px y la segunda línea en rojo-taller), la bocina (ícono de 24 px en un blanco táctil de 44 px; gris navaja con una equis cuando el sonido está apagado) y el reloj en mono de 30 px (30 y 26 px por debajo de 380 px de ancho), la mecha (barra de 6 px que se acorta, negra con la punta roja) y, en una fila, los requisitos en una columna (que al cumplirse se tachan, reciben un check rojo dibujado que cae como sello y suenan con una campanita) junto a la **foto del pedido**: una foto blanca de 86 px girada 2,5° con el corte terminado y «Así lo quiere» al pie.
- **Guías sobre el maniquí:** trazos rojos discontinuos de 2 px donde va el corte: el contorno de arriba para la tijera, la altura del degradado con «#a / #b» a cada lado, los bordes de la cresta, la línea a navaja y el borde de la barba o del candado. Cada guía se apaga cuando esa parte queda lista; al terminar el maniquí sonríe con tres estrellas y frunce el ceño sin ninguna.
- **Herramientas del juego:** cuatro botones de 64 px con ícono y nombre, contorno negro de 2 px y esquinas de 12 px; el elegido se llena de negro. Guardas #0–#3 en pastilla de 44 px con cifras mono, y Listo en pastilla papel a la derecha.
- **Tarjeta del resultado:** papel negro girado −1,2° y pegado 22 px encima del lienzo: tres estrellas de 44 px (rojas llenas, vacías con trazo navaja), el total en Barlow 800 de 64 px con «puntos» en gris aro y el desglose (Barlow 700 13 px y mono 15 px). Debajo, «Reservar este corte de verdad» en pastilla negra de 58 px, Compartir (pastilla papel) y Otra vez (contorno), En el corte del día, debajo de los puntos, «Récord tuyo en este corte», los días seguidos y «N de 100 cortes con tres estrellas», y el **vale del corte del mes**: papel blanco con borde discontinuo negro de 2 px y esquinas de 6 px, y «Juega el corte del mes por un corte gratis» en Barlow 800 de 20 px rojo-taller. En el corte del mes, el campo de apodo vacío para entrar al ranking.
- **Código de reclamo:** el código en mono de 24 px con tracking 0,18em, rojo-taller, dentro de un doble marco de 3 px girado −2°, como un sello.
- **Imagen para compartir** (canvas, 1080 × 1350): fondo rojo puro; MODO / BARBERO en Barlow 800 de 190 px blanco con la segunda tinta corrida 6 px × 5 px; la insignia en semitono girada 8° arriba a la derecha; el corte terminado en un papel blanco rasgado a mano (semilla fija), girado −2,2° y con sombra, a la izquierda; a la derecha el nombre del corte (72 px negro, baja a 44 px si no cabe en dos líneas; «CORTE N.º N DE 100» o «EL CORTE DEL MES» en blanco), tres estrellas negras, el maniquí con la cara del resultado, el puntaje hasta 240 px con segunda tinta y «PUNTOS»; al pie la marca con «· CHÍA» y el sitio, en Barlow 700 de 38 px. Encima, el mismo grano de papel con azar de semilla (mulberry32), para que cada imagen salga igual.
- **Pie:** sobre el muro, nombre y dirección a la izquierda; «Política de datos» y la firma «Hecho por **Innoverse**» a la derecha, en Atkinson 14 px asfalto.

### Movimiento del afiche
- **Pegar:** el afiche principal baja 22 px girando 2,4° de más y se asienta en su giro (760 ms, `cubic-bezier(0.16, 1, 0.3, 1)`); la cartelera lo sigue con 140 ms de retraso. Los demás pliegos hacen lo mismo atados al scroll (`animation-timeline: view()`, entre 0 % y 65 % de la entrada) donde el navegador lo soporta; donde no, quedan quietos. Nunca se desvanecen: siempre están visibles.
- **Estampar:** el sello TUYA cae de 1,7× desenfocado a su tamaño en 320 ms; las estrellas llenas del resultado se estampan en 380 ms, escalonadas 140 ms.
- **Presión:** pastillas y botones bajan a 0,95–0,96 al tocarse (140–160 ms).
- **Movimiento reducido:** con `prefers-reduced-motion: reduce` no hay pegado ni estampado (los pliegos aparecen ya asentados) y la hora tocada abre la reserva al instante, sin esperar el sello. Tampoco se encogen los botones al tocarlos ni gira la cruz de las preguntas: cambia de + a × sin transición.

### Imágenes y su procedencia
Las dos planchas de semitono llevan su procedencia incrustada en el PNG:
- **insignia-semitono.png** (640 × 629): derivada de la insignia oficial `public/marca/insignia.svg`, rasterizada con `marca/herramientas/rasterizar.mjs`, reducida a 640 px y convertida a semitono de puntos con `marca/herramientas/generar_portada.py semitono` (paso 8, tinta negra sobre transparente); paleta comprimida con sharp. No es imagen generada.
- **maniqui-semitono.png** (520 × 673): el maniquí del juego a mitad de corte, dibujado por `dibujarEscena` de `components/juego/dibujo.ts` (el mismo canvas del juego) en Edge sin ventana a 900 × 1200, recortado a 780 × 1010 y convertido a semitono con el mismo `generar_portada.py semitono` (paso 8, tinta #111111); reducido a 520 px y paleta de 16 colores con sharp. No es imagen generada por IA.

**La regla del semitono honesto.** Solo la insignia y el maniquí van en semitono mientras no lleguen las fotos reales del dueño (barberos, local, cortes). Nunca una foto inventada o generada en su lugar. Toda plancha nueva sale de `generar_portada.py` y lleva su procedencia incrustada.

### Reto declinado
**Tachar en la cartelera las horas ya tomadas: declinado.** Mostrar horas ocupadas exigiría una consulta pública que expone las citas de cada barbero, y las reglas de seguridad del proyecto lo prohíben. Además, un hueco entre horas libres no se distingue de un descanso, así que el tachón diría algo falso. La cartelera solo muestra horas libres; el tachón se reserva para AGOTADO.

### Do's and Don'ts del afiche
- **Do** pegar cada sección nueva como un pliego rojo, blanco papel o negro, con borde rasgado y un giro de menos de 1,2°.
- **Do** medir la tipografía de madera en cqw del contenedor `afiche`.
- **Do** usar la segunda tinta corrida solo en madera blanca grande sobre papel rojo.
- **Do** poner la segunda línea de un título debajo, a 0,46 em y en rojo.
- **Do** decir el estado con marcas hechas a mano (sello, tachón, check) y no con colores.
- **Do** dejar que cada hora de la cartelera sea un enlace real a la reserva con esa hora elegida.
- **Do** apagar pegado y estampado con movimiento reducido.
- **Don't** mostrar horas tomadas ni tachar huecos en la cartelera.
- **Don't** poner fotos inventadas o generadas; hasta que lleguen las reales, solo la insignia y el maniquí en semitono.
- **Don't** hacer que un pliego aparezca desvaneciéndose; se pega, siempre visible.
- **Don't** llevar el rojo como papel, la segunda tinta ni las sombras de papel a /reservar: allá rige el sistema plano de arriba.
- **Don't** poner una línea pequeña de categoría encima de un título de pliego; la única línea sobre el título es la de dirección y días del afiche principal, que es dato, no antetítulo.
