/**
 * Revisiones del código fuente: las claves secretas solo se leen en el servidor y los datos
 * reales nunca entran al repositorio.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const IGNORADAS = new Set(["node_modules", ".next", ".git", "datos", "marca", "coverage", "out", "build"]);

function archivosDeCodigo(dir = RAIZ): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    if (IGNORADAS.has(nombre)) return [];
    const ruta = path.join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivosDeCodigo(ruta);
    return /\.(ts|tsx|mts|mjs|js)$/.test(nombre) ? [ruta] : [];
  });
}

const relativa = (ruta: string) => path.relative(RAIZ, ruta).split(path.sep).join("/");

describe("claves secretas", () => {
  const archivos = archivosDeCodigo();

  it("SUPABASE_SECRET_KEY y CLOUDINARY_API_SECRET solo se leen en lib/env.servidor.ts", () => {
    const usos = archivos
      .filter((a) => !a.endsWith(".test.ts"))
      .filter((a) => /process\.env\.(SUPABASE_SECRET_KEY|CLOUDINARY_API_SECRET)/.test(readFileSync(a, "utf8")))
      .map(relativa);
    expect(usos).toEqual(["lib/env.servidor.ts"]);
  });

  it("ninguna variable secreta lleva el prefijo NEXT_PUBLIC_", () => {
    const sospechosas = archivos
      .flatMap((a) => readFileSync(a, "utf8").match(/NEXT_PUBLIC_\w*(SECRET|PASSWORD|SERVICE_ROLE)\w*/g) ?? [])
      .concat(readFileSync(path.join(RAIZ, ".env.example"), "utf8").match(/NEXT_PUBLIC_\w*(SECRET|PASSWORD|SERVICE_ROLE)\w*/g) ?? []);
    expect(sospechosas).toEqual([]);
  });

  it("los módulos con la llave secreta son solo de servidor", () => {
    for (const archivo of ["lib/env.servidor.ts", "lib/supabase/admin.ts", "lib/supabase/servidor.ts"]) {
      expect(readFileSync(path.join(RAIZ, archivo), "utf8"), archivo).toMatch(/^import "server-only";$/m);
    }
  });

  it("los componentes de cliente no importan módulos de servidor", () => {
    const deCliente = archivos.filter((a) => /^["']use client["']/m.test(readFileSync(a, "utf8")));
    for (const archivo of deCliente) {
      expect(readFileSync(archivo, "utf8"), relativa(archivo)).not.toMatch(
        /from ["']@\/lib\/(env\.servidor|supabase\/admin|supabase\/servidor)["']/,
      );
    }
  });
});

describe("datos reales fuera del repositorio", () => {
  it("git ignora la carpeta datos/, los Excel y los .env", () => {
    const ignoradas = execFileSync(
      "git",
      ["check-ignore", "--no-index", "datos/Barberia_Operaciones.xlsx", "otro.xlsx", ".env.local", ".env"],
      { cwd: RAIZ, encoding: "utf8" },
    )
      .trim()
      .split(/\r?\n/);
    expect(ignoradas).toHaveLength(4);
  });

  it(".env.example sí se versiona y no trae valores", () => {
    expect(() =>
      execFileSync("git", ["check-ignore", "--no-index", ".env.example"], { cwd: RAIZ, encoding: "utf8" }),
    ).toThrow();
    const valores = readFileSync(path.join(RAIZ, ".env.example"), "utf8")
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .filter((l) => !l.endsWith("="));
    expect(valores).toEqual([]);
  });
});
