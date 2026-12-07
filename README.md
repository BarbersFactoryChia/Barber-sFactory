# Barber's Factory

Sistema de gestión de Barber's Factory (Cra. 9 #19A-17, Chía): reservas en línea, agenda, cobro,
caja diaria, liquidaciones de barberos e inventario.

> En construcción. Este README cubre la parte técnica de lo que ya existe. La guía para el dueño
> (sin programación) llega al final.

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

| Comando             | Qué hace                                                        |
| ------------------- | --------------------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo en http://localhost:3000                 |
| `npm run build`     | Compila para producción                                         |
| `npm start`         | Sirve la versión compilada                                      |
| `npm test`          | Pruebas (incluye las de base de datos, sin Docker)              |
| `npm run verificar` | Lint, tipos y pruebas                                           |
| `npm run importar`  | Importador del Excel (ver abajo)                                |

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
