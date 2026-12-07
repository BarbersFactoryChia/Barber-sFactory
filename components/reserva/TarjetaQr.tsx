"use client";

import { Fragment, useMemo, useSyncExternalStore, type MouseEvent } from "react";
import { Logo } from "@/components/marca/Logo";
import { marca } from "@/config/brand";
import { MARGEN_QR, filasQr, trazoQr } from "@/lib/qr";

const sinSuscripcion = () => () => {};

const boton =
  "toque flex w-full items-center justify-center rounded-control bg-blanco px-4 py-3 font-bold ring-1 ring-llanta hover:bg-concreto";

type Props = { titulo: string; url: string; archivo: string };

/**
 * Tarjeta para imprimir: insignia, título, código QR y dirección. El código se arma en el
 * navegador: en el servidor gastaría tiempo de CPU que el plan gratuito de Cloudflare limita.
 */
export function TarjetaQr({ titulo, url, archivo }: Props) {
  const enNavegador = useSyncExternalStore(sinSuscripcion, () => true, () => false);
  const filas = useMemo(() => (enNavegador ? filasQr(url) : null), [enNavegador, url]);
  const lado = filas ? filas.length + 2 * MARGEN_QR : 0;
  const idTitulo = `qr-${archivo.replace(/\W/g, "-")}`;

  function descargar() {
    if (!filas) return;
    const escala = 24;
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = lado * escala;
    const ctx = lienzo.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = marca.colores.blanco;
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = marca.colores.llanta;
    filas.forEach((fila, y) => {
      for (let x = 0; x < fila.length; x++) {
        if (fila[x] === "1") ctx.fillRect((x + MARGEN_QR) * escala, (y + MARGEN_QR) * escala, escala, escala);
      }
    });
    lienzo.toBlob((png) => {
      if (!png) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(png);
      a.download = archivo;
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  }

  // Con el botón sale solo esta tarjeta; con Ctrl+P salen todas, una por hoja.
  function imprimir(e: MouseEvent<HTMLButtonElement>) {
    const tarjeta = e.currentTarget.closest("[data-tarjeta-qr]");
    const raiz = document.documentElement;
    raiz.setAttribute("data-imprimiendo", "");
    tarjeta?.setAttribute("data-imprimir", "");
    window.addEventListener(
      "afterprint",
      () => {
        raiz.removeAttribute("data-imprimiendo");
        tarjeta?.removeAttribute("data-imprimir");
      },
      { once: true },
    );
    window.print();
  }

  return (
    <section
      data-tarjeta-qr=""
      aria-labelledby={idTitulo}
      className="rounded-tarjeta bg-blanco p-5 ring-1 ring-aro print:break-after-page print:rounded-none print:p-0 print:ring-0"
    >
      <div className="flex flex-col items-center gap-3 text-center print:gap-[7mm] print:pt-[8mm]">
        <Logo variante="insignia" alto={96} className="print:h-[48mm] print:w-auto" />
        <h2 id={idTitulo} className="font-display text-3xl font-bold uppercase leading-none print:text-[36pt]">
          {titulo}
        </h2>
        <div className="aspect-square w-full max-w-64 print:w-[105mm] print:max-w-none">
          {filas && (
            <svg
              viewBox={`0 0 ${lado} ${lado}`}
              role="img"
              aria-label={`Código QR de ${url}`}
              shapeRendering="crispEdges"
              className="block size-full"
            >
              <rect width={lado} height={lado} fill={marca.colores.blanco} />
              <path d={trazoQr(filas)} fill={marca.colores.llanta} />
            </svg>
          )}
        </div>
        <p className="cifras text-sm text-navaja print:text-[11pt]">
          {/* Corta la dirección solo después de un punto o una barra, nunca a mitad de palabra. */}
          {url
            .replace(/^https:\/\//, "")
            .split(/(?<=[./])/)
            .map((parte, i) => (
              <Fragment key={i}>
                {i > 0 && <wbr />}
                {parte}
              </Fragment>
            ))}
        </p>
        <p className="text-sm font-bold print:text-[14pt]">
          {marca.direccion} · {marca.ciudad.split(",")[0]}
        </p>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 print:hidden">
        <button type="button" onClick={descargar} disabled={!filas} className={boton}>
          Descargar QR
        </button>
        <button type="button" onClick={imprimir} className={boton}>
          Imprimir
        </button>
      </div>
    </section>
  );
}
