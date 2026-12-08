"use client";

import { useRouter } from "next/navigation";
import { useState, type MouseEvent, type ReactNode } from "react";
import s from "./portada.module.css";

/**
 * Una hora de la cartelera. Al tocarla le cae un sello rojo («TUYA») y se abre la reserva con esa
 * hora elegida. Es un enlace de verdad: sin JavaScript, o con clic del medio, abre igual.
 */
export function HoraSello({ href, etiqueta, children }: { href: string; etiqueta: string; children: ReactNode }) {
  const router = useRouter();
  const [sellada, setSellada] = useState(false);

  function tocar(e: MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (sellada) return;
    setSellada(true);
    navigator.vibrate?.(12);
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => router.push(href), quieto ? 0 : 360);
  }

  return (
    <a href={href} className={s.hora} aria-label={etiqueta} onClick={tocar} onPointerEnter={() => router.prefetch(href)}>
      {children}
      {sellada && (
        <span className={s.sello} aria-hidden="true">
          <svg viewBox="0 0 96 48">
            <rect x="3" y="3" width="90" height="42" rx="7" fill="none" stroke="#FF0000" strokeWidth="3.5" />
            <rect x="8" y="8" width="80" height="32" rx="4" fill="none" stroke="#FF0000" strokeWidth="1.5" />
            <text
              x="48"
              y="33"
              textAnchor="middle"
              fill="#FF0000"
              style={{ font: "800 25px var(--fuente-display)", letterSpacing: "0.06em" }}
            >
              TUYA
            </text>
          </svg>
        </span>
      )}
    </a>
  );
}
