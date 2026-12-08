// Service worker del panel de Barber's Factory.
// Solo hace una cosa: guardar la agenda que ya se cargó para poder verla sin internet.
// Todo lo demás (cobrar, caja, clientes, reportes) va siempre a la red y no se guarda.
// Al salir de la cuenta, la página de entrar borra lo guardado.

const VERSION = "v1";
const AGENDA = `bf-agenda-${VERSION}`;
const ESTATICOS = `bf-estaticos-${VERSION}`;
const MAX_AGENDAS = 7;
const ARCHIVOS = /\/(?:_next\/static|marca)\/[A-Za-z0-9/_.~%-]+/g;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      const nombres = await caches.keys();
      await Promise.all(nombres.filter((n) => n.startsWith("bf-") && n !== AGENDA && n !== ESTATICOS).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

/** La agenda es /panel, con o sin ?fecha= y ?barbero=. */
function esAgenda(url) {
  return url.origin === self.location.origin && url.pathname === "/panel";
}

/** Archivos de Next y de la marca: con huella en el nombre, no cambian. */
function esEstatico(url) {
  return url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/marca/"));
}

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate" && url.pathname.startsWith("/panel")) {
    evento.respondWith(navegar(evento, url));
    return;
  }
  if (esEstatico(url)) {
    evento.respondWith(estatico(request));
  }
});

async function navegar(evento, url) {
  try {
    const respuesta = await fetch(evento.request);
    const html = (respuesta.headers.get("content-type") || "").includes("text/html");
    if (esAgenda(url) && respuesta.ok && !respuesta.redirected && html) {
      evento.waitUntil(guardarAgenda(url, respuesta.clone()));
    }
    return respuesta;
  } catch {
    const cache = await caches.open(AGENDA);
    const exacta = await cache.match(url.href);
    if (exacta) return exacta;
    if (esAgenda(url)) {
      const ultima = await cache.match(`${self.location.origin}/panel`);
      if (ultima) return ultima;
    }
    return sinConexion(Boolean(await cache.match(`${self.location.origin}/panel`)));
  }
}

async function guardarAgenda(url, respuesta) {
  const texto = await respuesta.clone().text();
  const cache = await caches.open(AGENDA);
  await cache.put(url.href, respuesta);
  // La agenda de hoy queda también como «la última» para abrir la aplicación sin internet.
  const hoy = !url.searchParams.has("fecha");
  if (hoy && url.search) {
    await cache.put(`${self.location.origin}/panel`, new Response(texto, { headers: respuesta.headers }));
  }
  const claves = await cache.keys();
  for (const vieja of claves.slice(0, Math.max(0, claves.length - MAX_AGENDAS))) {
    if (new URL(vieja.url).search) await cache.delete(vieja);
  }
  // Los archivos que la página necesita para verse igual sin internet.
  const archivos = [...new Set(texto.match(ARCHIVOS) || [])];
  const estaticos = await caches.open(ESTATICOS);
  await Promise.all(
    archivos.map(async (ruta) => {
      if (await estaticos.match(ruta)) return;
      try {
        const r = await fetch(ruta);
        if (r.ok) await estaticos.put(ruta, r);
      } catch {}
    }),
  );
  // Lo que ya ninguna agenda guardada usa se borra para no llenar el teléfono.
  const usados = new Set();
  for (const guardada of await cache.keys()) {
    const r = await cache.match(guardada);
    for (const ruta of (r ? await r.text() : "").match(ARCHIVOS) || []) usados.add(ruta);
  }
  for (const guardado of await estaticos.keys()) {
    if (!usados.has(new URL(guardado.url).pathname)) await estaticos.delete(guardado);
  }
}

async function estatico(request) {
  const cache = await caches.open(ESTATICOS);
  const guardado = await cache.match(request, { ignoreSearch: true });
  if (guardado) return guardado;
  return fetch(request);
}

function sinConexion(hayAgenda) {
  const enlace = hayAgenda ? '<p><a href="/panel">Ver la agenda guardada</a></p>' : "";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión · Panel</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#F1F1F2;color:#111}main{max-width:22rem;padding:1.5rem;text-align:center}h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:.5rem 0;color:#4f5054}a{display:inline-block;margin-top:.75rem;padding:.8rem 1.2rem;border-radius:.6rem;background:#111;color:#fff;font-weight:700;text-decoration:none}a:focus-visible{outline:3px solid #C80000;outline-offset:3px}</style></head><body><main><h1>Sin conexión</h1><p>Esta página necesita internet. Vuelve a intentarlo cuando haya señal.</p>${enlace}</main></body></html>`;
  return new Response(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}
