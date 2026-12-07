import type { Metadata, Viewport } from "next";
import { marca } from "@/config/brand";
import { clasesFuentes } from "./fuentes";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: marca.nombre,
    template: `%s · ${marca.nombre}`,
  },
  description: `${marca.nombre}, ${marca.direccion}, ${marca.ciudad}. ${marca.eslogan}.`,
  applicationName: marca.nombre,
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
