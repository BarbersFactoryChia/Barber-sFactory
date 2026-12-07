/**
 * Metadatos para compartir por WhatsApp: título, descripción e imagen (Open Graph). Next reemplaza
 * el objeto openGraph del layout cuando una página define el suyo, sin mezclarlos: por eso cada
 * página arma el suyo completo a partir de openGraphBase, imagen incluida.
 */
import type { Metadata } from "next";
import { marca } from "@/config/brand";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/** Insignia y «RESERVA TU CITA», 1200 x 630. Se genera con marca/herramientas/generar_og.py. */
const imagenCompartir = {
  url: "/marca/compartir.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: `Insignia de ${marca.nombre} y el texto «Reserva tu cita»`,
};

export const openGraphBase: OpenGraph = {
  type: "website",
  locale: "es_CO",
  siteName: marca.nombre,
  images: [imagenCompartir],
};

export function metadatosParaCompartir(titulo: string, descripcion: string, ruta: string): Metadata {
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: ruta },
    openGraph: { ...openGraphBase, title: `${titulo} · ${marca.nombre}`, description: descripcion, url: ruta },
  };
}
