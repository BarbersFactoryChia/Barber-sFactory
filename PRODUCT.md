# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Clientes de la barbería** (público principal de la reserva). Mezcla confirmada: jóvenes de unos 15 a 35 años que siguen cortes de tendencia, público adulto de todas las edades (también papás que llevan a los niños) y clientes fijos que vuelven cada 2 a 4 semanas con el mismo barbero. Llegan por los QR impresos en el local y por los links que cada barbero comparte; hoy casi todos reservan escribiéndole al barbero por WhatsApp. Su trabajo: apartar una hora con su barbero sin esperar respuesta en un chat.
- **Barberos y dueño** (panel). Los barberos ven su agenda, atienden y cobran desde el celular; el dueño administra servicios, precios, horarios y equipo. No ven historial ni utilidades que no les corresponden.

## Product Purpose

Que los clientes de Barber's Factory prefieran reservar por la página y no por WhatsApp. La reserva muestra la disponibilidad real, confirma al instante y deja al cliente cambiar o cancelar su cita sin escribirle a nadie; al barbero le ahorra contestar chats y la agenda se llena sola. Éxito: más citas entrando por la página que por mensajes.

## Positioning

Un cliente elige Barber's Factory por **su barbero de confianza** y por **el ambiente del local**. La reserva gira alrededor de esa relación: cada barbero tiene su propio link (`/reservar/[barbero]`) y su propio WhatsApp; la barbería no tiene un número propio.

## Operating Context

- Dirección: Cra. 9 #19A-17, Chía (Cundinamarca). Zona horaria America/Bogota.
- Rutas públicas: `/reservar` (todos los barberos), `/reservar/[barbero]`, `/cita/[token]` (ver, cambiar o cancelar), `/politica-de-datos`. QR imprimibles en `/qr`.
- Reglas de reserva vigentes: mínimo 60 minutos de antelación, ventana de 21 días, cambios hasta 120 minutos antes, máximo 2 citas activas por celular, intervalo de 15 minutos.
- Precios y servicios cambian por barbero y por temporada; la cita guarda el precio con el que se reservó.
- Un barbero solo aparece si tiene horario. No hay recordatorios automáticos (fuera de alcance por ahora).
- El cliente da nombre y celular y autoriza el tratamiento de datos (política de datos).

## Capabilities and Constraints

- Stack: Next.js 16 (App Router), React 19, Tailwind 4, Supabase, Zod. Publicado gratis en Cloudflare Workers (plan Free con OpenNext): bundle máximo 3 MiB gzip y 10 ms de CPU por petición. El hosting debe seguir siendo gratis.
- Link actual: https://reservas.barbersfactory.workers.dev. Dominio propio: más adelante, cuando todo funcione.
- Formularios: campos vacíos, sin placeholders, ejemplos ni párrafos de ayuda; solo etiquetas cortas y avisos de error reales.
- Datos personales nunca en consola, logs ni repositorio. Dinero siempre en pesos enteros.
- Debe ir fluido en un celular común.

## Brand Commitments

- Nombre: Barber's Factory. Eslogan del logo: «Fabricamos tu estilo».
- Logo existente (insignia circular con llanta, disco rojo, navaja): archivos en `public/marca/` (insignia, compacto, horizontal y versiones mono). No redibujarlo ni inventar otro.
- El usuario pidió «el toque de Innoverse»: innovación e impacto visual, con la marca de Barber's Factory (no los colores ni las letras de Innoverse).
- Pie de la página pública: firma discreta «Hecho por Innoverse» con enlace a innoverse.com.co.
- Textos en español de Colombia, directos y cercanos, que no suenen armados.

## Evidence on Hand

- No hay fotos reales del local, los barberos ni los cortes por ahora. El campo de foto del barbero existe pero está vacío.
- No hay Instagram confirmado (`marca.instagram` sigue en null).
- No hay reseñas, calificaciones ni cifras de clientes. No inventarlas.
- Datos reales disponibles: servicios, precios, duraciones, barberos activos y sus horarios.

## Product Principles

- Más fácil que escribir por WhatsApp: menos pasos y menos espera que un chat.
- El barbero de confianza va al frente: elegirlo y escribirle debe ser natural.
- Solo la verdad del negocio: precios, horas y servicios reales; nada inventado.
- El cliente es dueño de su cita: la ve, la cambia o la cancela solo.
- Celular común primero: si un efecto cuesta fluidez, se simplifica.

## Accessibility & Inclusion

Público de todas las edades: texto muy legible (por eso Atkinson Hyperlegible), contraste AA como mínimo, objetivos táctiles amplios, foco de teclado visible y respeto por movimiento reducido.
