import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "config/**/*.test.ts", "scripts/**/*.test.ts", "tests/**/*.test.ts"],
    // Las pruebas de base de datos levantan Postgres en WebAssembly (PGlite): tardan unos segundos.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
