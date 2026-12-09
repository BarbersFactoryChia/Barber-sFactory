# Barber's Factory

Sistema de gestión de Barber's Factory (Cra. 9 #19A-17, Chía): página principal con el juego
«Modo barbero», reservas en línea, agenda, cobro, caja diaria, liquidaciones de barberos,
inventario, reportes y clientes.

- Página principal (la que encuentra Google): https://reservas.barbersfactory.workers.dev
- Reservas de los clientes: https://reservas.barbersfactory.workers.dev/reservar (a esta apuntan
  los códigos QR)
- Panel del dueño y los barberos: https://reservas.barbersfactory.workers.dev/entrar

La primera parte de este documento es para el dueño y no necesita saber programación. La parte
técnica empieza en [Para programadores](#para-programadores).

# Guía para el dueño

## Entrar

1. Abre la dirección del panel y escribe tu usuario y tu contraseña (no se usa correo).
2. Cada barbero entra con su propio usuario. El dueño los crea en **Equipo → Nuevo usuario** y les
   da una contraseña temporal; la primera vez, el sistema les pide cambiarla.
3. Para salir, toca tu inicial (arriba a la derecha) → **Salir**. Hazlo siempre en un teléfono
   prestado: al salir se borra también la agenda guardada en ese teléfono.

### Instalar el panel en el celular

- **Android (Chrome):** con el panel abierto, menú ⋮ → **Instalar aplicación** (o **Agregar a la
  pantalla principal**).
- **iPhone (Safari):** botón Compartir → **Agregar a inicio**.

Queda un ícono de Barber's Factory que abre el panel a pantalla completa. Si se va el internet, la
agenda que ya se había cargado se sigue viendo, con un aviso amarillo de «Sin conexión». Para cobrar
o hacer cambios hace falta internet.

## La agenda

- **Agenda** muestra el día con una columna por barbero. Las flechas cambian de día; **Todos** o el
  nombre de un barbero filtran.
- **Agendar** crea una cita a nombre de un cliente (los clientes también reservan solos desde la
  página de reservas). **Bloquear** cierra un rato o un día completo de un barbero (almuerzo,
  diligencia, vacaciones).
- Al tocar una cita: **Iniciar** cuando el cliente se sienta en la silla, **No llegó** si no vino,
  **Mover** para cambiarla de hora, **Cancelar la cita** si la cancelan, y **Cobrar** al terminar.
- Los horarios de cada barbero se cambian en **Horarios**.

## Cobrar

1. Toca **Atender ahora** (siempre está arriba) o **Cobrar** desde una cita.
2. Elige el barbero y busca al cliente por nombre o celular; si es nuevo, **Nuevo**.
3. Si el cliente no ha dado su autorización de datos, pregúntale y marca **Autoriza** o **No
   autoriza**. Sin autorización no se le escribe por WhatsApp para campañas.
4. Toca los servicios, y en **Productos y bebidas** lo que se lleve.
5. Escoge la propina (si hay) y el medio de pago: **Efectivo** o **QR Bold**. Si paga con los dos,
   toca **Dividir pago** y escribe cuánto va por cada uno.
6. **Cobrar**. La venta queda guardada con su número y la comisión del barbero.

Si el cliente tiene la tarjeta de sellos activa, al cobrar aparece cuántas visitas lleva y, cuando
le toca el premio, un aviso con **Entregar premio**.

Una venta cobrada no se borra: si hubo un error, en **Ventas** se abre la venta y se toca **Anular
venta**, escribiendo el motivo. Queda registrado quién la anuló y por qué.

## La caja del día

1. **Abrir caja** al empezar el día, con la **Base** (el efectivo con que arranca el cajón).
2. Durante el día, desde **Caja**:
   - **Registrar gasto**: lo que se paga en efectivo (aseo, insumos, domicilios).
   - **Dar vale**: efectivo que se le adelanta a un barbero; se le descuenta en su liquidación.
   - **Entrada de dinero**: efectivo que entra y no es una venta.
   - **Retiro**: efectivo que el dueño saca del cajón.
3. Arriba se ve siempre el **efectivo que debe haber** en el cajón.
4. **Cerrar caja** al final: cuenta el efectivo (el total o billete por billete) y el sistema dice
   si **cuadra**, si **sobra** o si **falta**. Un faltante se puede cargar a un barbero; en ese caso
   se le descuenta en la próxima liquidación. Escribe en **Observaciones** lo que haga falta
   explicar.

Las propinas en efectivo salen del cajón para el barbero el mismo día; por eso no suman al efectivo
que debe haber. El dueño ve el historial de cajas cerradas en la misma pantalla.

## Liquidar a un barbero

1. En **Liquidaciones**, cada barbero muestra lo que tiene pendiente: comisiones, vales y cargos.
2. **Agregar cargo** registra arriendos, faltantes u otros descuentos. Los productos que un barbero
   se lleva del inventario y los faltantes de caja se cargan solos.
3. **Preparar liquidación** en la tarjeta del barbero: revisa el periodo (desde el día siguiente a
   su última liquidación), las ventas incluidas, los cargos (puedes dejar alguno por fuera) y el
   arriendo. Con **Agregar ajuste** se suma o descuenta algo puntual.
4. **Guardar borrador**. El borrador se puede descartar.
5. **Aprobar liquidación**: desde ese momento los valores quedan fijos.
6. **Pagar**: en efectivo sale de la caja abierta; también se puede pagar por QR Bold. Si el neto da
   negativo, el barbero queda debiendo y ese saldo pasa a su próxima liquidación.
7. **Imprimir** saca una hoja limpia con los conceptos y espacio para las dos firmas.

Una liquidación aprobada sin pagos se puede **Anular** con motivo; con pagos registrados, no.

## Clientes

- **Clientes** busca por nombre o celular. La ficha muestra visitas, gasto, servicios y barberos de
  siempre, próximas citas, notas y la autorización de datos. **Editar** cambia nombre, celular,
  cumpleaños y notas.
- **Clientes repetidos**: cuando dos fichas parecen la misma persona, el sistema lo avisa. Compara las
  dos y toca **Quedarse con esta ficha** para unirlas, o **No son la misma persona**.

## Inventario

- **Nuevo producto** con su precio de venta, su costo y el mínimo para pedir.
- **Mover** registra una entrada (compra), un conteo, un producto que **se lleva un barbero** (se le
  carga en la liquidación), el uso del local o una devolución.
- Arriba se ve el valor del inventario al costo y cuántos productos están por pedir.

## Reportes

Ventas del periodo (este mes, mes pasado, últimos 7 o 30 días, este año, o fechas a mano):
vendido, lo que queda al negocio después de comisiones y costo de productos, comparación con el
periodo anterior, ventas por día, por barbero, por medio de pago, por servicio, por día de la semana
y por hora, clientes nuevos y recurrentes, y los últimos 12 meses. Cada gráfico tiene **Ver en
tabla**.

## Crecer: clientes que vuelvan

- **Cumpleaños de esta semana** y **Clientes que no vuelven** (los que vinieron dos veces o más y
  llevan un tiempo sin volver). El botón de WhatsApp abre el chat con un mensaje ya escrito; tú lo
  revisas y lo envías. Solo aparecen clientes con autorización de datos y celular válido.
- **Tarjeta de sellos**: en **Ajustes** de la misma pantalla se activa, se dice cada cuántas visitas y
  cuál es el premio.
- No hay mensajes automáticos: cada mensaje lo envía una persona.

## La página principal y el concurso del juego

La página principal muestra las horas libres de hoy (al tocar una, se abre la reserva con esa hora
ya elegida), los precios, los barberos, cómo llegar y el horario. Todo sale de la base: si cambias
un precio o un horario en el panel, la página cambia sola.

**Modo barbero** es un juego en el que el cliente corta a un maniquí con máquina (guardas #0 a #3),
tijera, navaja y cera, siguiendo lo que pide la ficha. Saca de una a tres estrellas y puede compartir
la imagen de su corte.

- **El corte del día** (60 segundos) es para practicar: hay 100 cortes distintos y cada día sale
  otro solo, sin que nadie tenga que cambiar nada. No entra al ranking; el celular de cada quien
  recuerda su mejor puntaje, los días seguidos que lleva jugando y cuántos de los 100 cortes ha
  sacado con tres estrellas.
- **El corte del mes** (90 segundos) es más trabajado y es el único que cuenta para el ranking. Cambia
  solo el primer día de cada mes.
- **El premio es siempre un corte gratis** para el primero del ranking al cerrar el mes. No hay que
  configurarlo.
- Para entrar al ranking se pide solo un apodo (nunca el celular). El servidor repite el corte trazo
  por trazo y calcula el puntaje él mismo: no se puede mandar un puntaje inventado.
- En **Crecer → Concurso del juego** ves los puntajes del mes, cada uno con su **código de reclamo**,
  puedes **ocultar** un apodo que no deba salir en público y, arriba, los tres primeros del mes
  pasado con sus códigos para entregar el corte gratis.
- Como el apodo es público, el corte gratis se entrega solo a quien muestre el código de ese
  puntaje: el juego se lo da al entrar al ranking y le pide guardarlo con una captura.
- Las fotos reales del local y de los barberos se agregan cuando estén listas; la página no usa
  fotos inventadas.

## Servicios, precios y temporadas

En **Servicios** se cambian precios y duración. Una **temporada** (por ejemplo, diciembre)
tiene sus propios precios y puede ofrecer o quitar servicios solo durante esas fechas. En **Equipo**
se crean y desactivan usuarios del panel y se da una contraseña temporal nueva a quien la olvide.
En **Horarios** va el horario semanal de cada barbero, si recibe reservas en línea y su WhatsApp.

## Cuidados

- La base de datos está en el plan gratuito de Supabase. Ese plan **no guarda copias de seguridad
  que se puedan descargar** y **pausa el proyecto si pasa una semana sin uso**. Para que no se
  pause, el sistema la «despierta» solo todos los días a las 7:00 a. m. Si aun así se pausara, se
  reactiva entrando a supabase.com.
- Conviene que un abogado revise el texto de la política de datos (/politica-de-datos) antes de
  pedir autorizaciones a todos los clientes.
- Los datos de los clientes (nombres, celulares, cumpleaños) no se comparten ni se copian fuera del
  sistema.

# Para programadores

## Requisitos

- Node.js 20.9 o superior.
- Un proyecto de [Supabase](https://supabase.com) (base de datos, usuarios y políticas de acceso).
- Una cuenta de Cloudinary para las fotos de los barberos.

## Puesta en marcha

1. Instala las dependencias:

   ```powershell
   npm install
   ```

2. Copia `.env.example` como `.env.local` y llena los valores. Las claves secretas nunca llevan el
   prefijo `NEXT_PUBLIC_`.

3. Aplica las migraciones de `supabase/migrations/` en orden. Con la CLI de Supabase (no necesita
   Docker para esto):

   ```powershell
   npx supabase link --project-ref <id-del-proyecto>
   ```

   ```powershell
   npx supabase db push
   ```

   O pega cada archivo, en orden de nombre, en el editor SQL del panel de Supabase.

4. Arranca:

   ```powershell
   npm run dev
   ```

   Para producción: `npm run build` y luego `npm start`.

## Comandos

| Comando                | Qué hace                                                              |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo en http://localhost:3000                       |
| `npm run dev:demo`     | Igual, pero con una base en memoria y datos ficticios (sin Supabase)  |
| `npm test`             | Pruebas (incluye las de base de datos, sin Docker)                    |
| `npm run verificar`    | Lint, tipos y pruebas                                                 |
| `npm run cf:build`     | Compila para Cloudflare Workers (lo mismo que hace el despliegue)     |
| `npm run db:pendientes`| Lista las migraciones que faltan en Supabase, sin aplicarlas          |
| `npm run db:migrar`    | Aplica las migraciones pendientes en Supabase                         |
| `npm run importar`     | Importador del Excel (ver abajo)                                      |
| `npm run crear-dueno`  | Crea el usuario del dueño con una contraseña temporal                 |

## Publicar

El sitio corre gratis en Cloudflare Workers con OpenNext. Cada `git push` a `main` lo compila y lo
publica solo. El orden importa:

1. `npm run verificar` y `npm run cf:build` (el paquete del worker debe quedar por debajo de 3 MiB
   comprimido).
2. `npm run db:pendientes` y, si hay migraciones nuevas, `npm run db:migrar`. Las migraciones van
   antes del código que las usa.
3. `git push` a `main`.

**Despertador de Supabase:** `worker.mjs` envuelve el worker de OpenNext y agrega un Cron Trigger
(`triggers.crons` en `wrangler.jsonc`, todos los días a las 12:00 UTC) que llama `/api/despertar`;
esa ruta hace una consulta mínima a la base para que el plan gratis no pause el proyecto. Se prueba
en local con `npx wrangler dev --test-scheduled` y `curl "http://localhost:8787/__scheduled?cron=0+12+*+*+*"`
después de `npm run cf:build`. Cada ejecución se ve en Cloudflare → Workers → reservas → Observability.

El panel se instala como aplicación (`public/panel.webmanifest`). Su service worker (`public/sw.js`)
solo guarda la agenda ya cargada y los archivos que necesita para verse sin internet; todo lo demás
va siempre a la red, y la página de entrar borra lo guardado al salir.

## La página principal

`app/page.tsx` arma la página con `public.sitio_portada` (horario agregado y ranking del mes),
el catálogo y el tablero de horas de la reserva; lleva datos estructurados `HairSalon` para Google,
y `app/sitemap.ts` y `app/robots.ts` la anuncian. El diseño («El afiche pegado») está en
`components/portada/` y en `DESIGN.md`.

El juego vive en `lib/juego/modelo.ts` (reglas y puntaje, puro y probado) y `components/juego/`
(canvas 2D, sonidos con WebAudio, imagen para compartir). No usa librerías y se descarga solo al
tocar «Jugar». Cada partida recibe una ficha firmada con HMAC (`lib/portada/partida.ts`, válida de
15 s a 20 min y de un solo uso) y `public.concurso_registrar` guarda el puntaje con un límite de 12
intentos por hora y por IP (solo se guarda su huella) y con un código de reclamo de seis letras que
genera el servidor y solo ven el jugador y el dueño. Los apodos pasan por un filtro de groserías
(`lib/portada/apodo.ts`).

Para las fotos reales: `python marca/herramientas/generar_portada.py semitono <foto> <salida.png>`
las convierte en el semitono de puntos del afiche.

## Importar el Excel del negocio

El importador lee `datos/Barberia_Operaciones.xlsx` (los valores calculados, nunca las fórmulas) y lo
carga en la base: catálogo, clientes, ventas, vales pendientes, el corte de liquidación de cada
barbero y el conteo de inventario. Las liquidaciones pasadas no se importan. En la consola solo
muestra conteos y totales; el detalle (filas con problemas, catálogo propuesto, cortes) queda en
`datos/importacion/informe.md`, que tampoco se versiona.

1. Analizar, sin tocar ninguna base:

   ```powershell
   npm run importar
   ```

2. Probar en una base en memoria con todas las migraciones y conciliar los totales (los datos no
   salen del computador):

   ```powershell
   npm run importar -- prueba
   ```

3. Aplicar en Supabase. Necesita `.env.local`; repite la prueba en memoria, solo sigue si cuadra y
   pide escribir `IMPORTAR` para confirmar:

   ```powershell
   npm run importar -- aplicar
   ```

Opciones: `--archivo <ruta>` para otro archivo, `--lote <n>` ventas por llamada (300) y
`--negocio <id>` si la base tiene más de un negocio.

Se puede correr más de una vez: cada registro importado guarda una clave de origen y lo que ya
existe no se duplica ni se modifica (si el dueño ya cambió un precio en el panel, se respeta).
Las funciones de importación (`public.importar_*`) solo las puede ejecutar el servidor con la llave
secreta.

Reglas principales:

- Una fila de Ventas es una venta. Las filas del mismo cliente, día y barbero quedan marcadas para
  que el dueño decida si eran una sola visita.
- El precio del servicio es "Valor Servicios" y el del producto "Valor Producto". Si el "Total
  Venta" escrito no es su suma, se importa la suma y la fila queda en el informe.
- La comisión que es exactamente el 60 % queda como porcentaje; cualquier otra, como monto manual.
- Mismo nombre y mismo celular es el mismo cliente; dos nombres con el mismo celular quedan como
  posible duplicado para revisar, nunca se fusionan solos. Todos quedan con la autorización de
  datos pendiente.
- Lo marcado como liquidado en Ventas ya se le pagó al barbero. Cada barbero se liquida en el
  sistema desde el día siguiente a su última venta marcada (la base no deja liquidar nada anterior
  a ese corte). Solo se importan los vales desde el corte; los anteriores ya se descontaron. De las
  hojas de liquidaciones solo se toma el arriendo y se comprueba la fecha del corte.
- Métodos de pago: Efectivo y QR Bold (Bold y Bre-B del Excel son QR Bold). Nequi, Daviplata y los
  demás quedan como métodos históricos inactivos para no perder los reportes del pasado.
- El último conteo de `Control_Inventario` es el punto de partida del inventario; las ventas de
  productos desde ese día lo descuentan.

## Cómo se prueba la base de datos

`npm test` levanta Postgres dentro del proceso con [PGlite](https://pglite.dev) (WebAssembly), le
aplica un entorno que imita a Supabase (`tests/db/supabase-simulado.sql`) y todas las migraciones,
y carga datos totalmente ficticios. Las pruebas cubren:

- RLS activa en todas las tablas y permisos cerrados por defecto.
- Un visitante sin sesión no lee nada; un barbero no ve los datos de otro barbero, ni la caja, ni los
  clientes, ni los costos; un dueño no ve otro negocio.
- Agenda sin dobles reservas (restricción de exclusión), ventas cobradas que no se borran ni se
  editan, auditoría con valor anterior y nuevo, una sola caja abierta, liquidaciones sin dobles pagos
  ni nada anterior al corte de cada barbero.
- Temporadas: precio de temporada, servicios que no se ofrecen o que solo se ofrecen en ella, sin
  temporadas que se crucen.
- El dinero siempre en enteros de pesos y los mismos cálculos en SQL y en TypeScript.
- El importador con datos ficticios: los totales de la base cuadran con el plan, una segunda corrida
  no duplica nada y solo el servidor puede ejecutarlo.

PGlite no reproduce dos conexiones a la vez; la prueba de dos reservas simultáneas contra un
proyecto real de Supabase queda pendiente.

## Estructura

```
app/                  Páginas (Next.js App Router)
components/           Componentes de interfaz
config/brand.ts       Nombre, colores, tipografías y logos del negocio
lib/                  Dinero, teléfonos, horas, textos, entorno y clientes de Supabase
scripts/              Importador del Excel (scripts/importador/ y scripts/importar.mts)
supabase/migrations/  Esquema de la base de datos, versionado
tests/                Pruebas de base de datos y de seguridad del código
marca/                Logo original y herramientas con que se generaron los SVG
datos/                Excel del negocio: NUNCA se versiona ni entra al build
```

## Seguridad y datos personales

- La reserva pública pasa por funciones del servidor; el navegador nunca lee tablas de clientes ni
  de ventas.
- La llave secreta de Supabase solo se lee en `lib/env.servidor.ts` y en módulos `server-only`.
- Los nombres, teléfonos y cumpleaños de los clientes no se escriben en la consola, en logs ni en el
  repositorio. Los datos de ejemplo y de prueba son ficticios.
- Los clientes importados quedan con la autorización de datos pendiente y no entran en campañas
  hasta tenerla (Ley 1581 de 2012). Conviene que un abogado revise el texto de la política de
  tratamiento de datos antes de publicarla.
