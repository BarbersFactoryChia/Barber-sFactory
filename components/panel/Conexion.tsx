"use client";

import { useEffect, useState } from "react";

/** Pide un archivo pequeño sin caché: si no llega, no hay internet (aunque el wifi diga que sí). */
async function hayRed(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const r = await fetch("/panel.webmanifest", { method: "HEAD", cache: "no-store" });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Registra el service worker que guarda la agenda ya cargada y avisa cuando no hay internet.
 * El registro es solo en producción: en desarrollo los archivos cambian a cada rato.
 */
export function Conexion() {
  const [sinRed, setSinRed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/panel" }).catch(() => {});
    }
    let vivo = true;
    let reintento: ReturnType<typeof setTimeout> | undefined;
    const revisar = async () => {
      clearTimeout(reintento);
      const ok = await hayRed();
      if (!vivo) return;
      setSinRed(!ok);
      if (!ok) reintento = setTimeout(revisar, 20_000);
    };
    void revisar();
    window.addEventListener("online", revisar);
    window.addEventListener("offline", revisar);
    return () => {
      vivo = false;
      clearTimeout(reintento);
      window.removeEventListener("online", revisar);
      window.removeEventListener("offline", revisar);
    };
  }, []);

  if (!sinRed) return null;
  return (
    <p role="status" className="bg-aviso-fondo px-3 py-2 text-center text-sm font-bold text-aviso-texto print:hidden">
      Sin conexión. Ves la última agenda guardada; para cobrar o hacer cambios espera a que vuelva la señal.
    </p>
  );
}

/** Al llegar a la página de entrar (después de salir), se borra la agenda guardada en el teléfono. */
export function BorrarGuardado() {
  useEffect(() => {
    if (!("caches" in window)) return;
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n.startsWith("bf-")).map((n) => caches.delete(n))))
      .catch(() => {});
  }, []);
  return null;
}
