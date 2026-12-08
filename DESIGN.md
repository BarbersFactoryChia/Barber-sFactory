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
rounded:
  marca: "2px"
  control: "10px"
  tarjeta: "14px"
  pastilla: "9999px"
spacing:
  pastillas: "8px"
  margen: "16px"
  bloque: "24px"
  tablero: "72rem"
  pasos: "36rem"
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
