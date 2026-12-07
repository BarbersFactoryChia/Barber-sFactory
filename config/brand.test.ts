import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { marca } from "./brand";
import { contraste } from "@/lib/contraste";

const css = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");

// Nombre del color en brand.ts -> token CSS de Tailwind en globals.css
const tokens: Record<keyof typeof marca.colores, string> = {
  llanta: "--color-llanta",
  asfalto: "--color-asfalto",
  navaja: "--color-navaja",
  aro: "--color-aro",
  concreto: "--color-concreto",
  blanco: "--color-blanco",
  rojo: "--color-rojo",
  rojoTaller: "--color-rojo-taller",
  avisoFondo: "--color-aviso-fondo",
  avisoTexto: "--color-aviso-texto",
  correcto: "--color-correcto",
};

describe("marca", () => {
  it.each(Object.entries(tokens))("el color %s coincide entre brand.ts y globals.css", (nombre, token) => {
    const m = new RegExp(`${token}:\\s*(#[0-9A-Fa-f]{6})`).exec(css);
    expect(m, `falta el token ${token} en globals.css`).not.toBeNull();
    expect(m![1]!.toUpperCase()).toBe(marca.colores[nombre as keyof typeof marca.colores].toUpperCase());
  });

  // Combinaciones de texto que usa la interfaz: todas deben pasar AA (4,5:1) para texto normal.
  const parejas: [string, keyof typeof marca.colores, keyof typeof marca.colores][] = [
    ["texto principal sobre concreto", "llanta", "concreto"],
    ["texto principal sobre blanco", "llanta", "blanco"],
    ["texto secundario sobre blanco", "navaja", "blanco"],
    ["texto secundario sobre concreto", "navaja", "concreto"],
    ["error sobre blanco", "rojoTaller", "blanco"],
    ["error sobre concreto", "rojoTaller", "concreto"],
    ["aviso", "avisoTexto", "avisoFondo"],
    ["botón principal", "blanco", "llanta"],
    ["rojo de marca sobre negro", "rojo", "llanta"],
    ["correcto sobre blanco", "correcto", "blanco"],
  ];

  it.each(parejas)("contraste AA: %s", (_n, texto, fondo) => {
    expect(contraste(marca.colores[texto], marca.colores[fondo])).toBeGreaterThanOrEqual(4.5);
  });

  it("el rojo puro no se usa como texto pequeño sobre blanco (no pasa AA)", () => {
    expect(contraste(marca.colores.rojo, marca.colores.blanco)).toBeLessThan(4.5);
  });
});
