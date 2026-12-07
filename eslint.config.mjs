import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Datos personales nunca en la consola: el código de la app no usa console.*
      "no-console": "error",
    },
  },
  {
    // Los scripts locales (importador) imprimen informes con agregados y conteos, nunca datos personales.
    files: ["scripts/**/*.ts", "scripts/**/*.mts", "scripts/**/*.mjs", "tests/**/*.ts"],
    rules: { "no-console": "off" },
  },
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "out/**", "build/**", "next-env.d.ts", "datos/**", "node_modules/**"]),
]);
