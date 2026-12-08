import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Barlow_Condensed } from "next/font/google";

// Las fuentes se descargan en el build y se sirven desde el mismo dominio (sin peticiones a Google en el navegador).

export const fuenteDisplay = Barlow_Condensed({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  variable: "--fuente-display",
  display: "swap",
});

// next/font no trae métricas de las Atkinson para ajustar la fuente de respaldo: se declara a mano.
export const fuenteInterfaz = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-interfaz",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["system-ui", "Segoe UI", "Roboto", "Arial", "sans-serif"],
});

export const fuenteCifras = Atkinson_Hyperlegible_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-cifras",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "Cascadia Mono", "Consolas", "monospace"],
});

export const clasesFuentes = `${fuenteDisplay.variable} ${fuenteInterfaz.variable} ${fuenteCifras.variable}`;
