import type { Metadata, Viewport } from "next";
import { marca } from "@/config/brand";
import { openGraphBase } from "@/lib/metadatos";
import { clasesFuentes } from "./fuentes";
import "./globals.css";

export const metadata: Metadata = {
  // Las imágenes para compartir necesitan la dirección completa del sitio.
  metadataBase: new URL(marca.sitio),
  title: {
    default: marca.nombre,
    template: `%s · ${marca.nombre}`,
  },
  description: `${marca.nombre}, ${marca.direccion}, ${marca.ciudad}. ${marca.eslogan}.`,
  applicationName: marca.nombre,
  openGraph: openGraphBase,
};

export const viewport: Viewport = {
  themeColor: marca.colores.llanta,
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CO" className={clasesFuentes}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
