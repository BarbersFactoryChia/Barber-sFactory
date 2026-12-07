/**
 * Importador del Excel del negocio (datos/Barberia_Operaciones.xlsx).
 *
 *   npm run importar                 Analiza: lee el Excel, arma el plan y escribe el informe.
 *   npm run importar -- prueba       Además lo aplica en una base de prueba en memoria y concilia.
 *   npm run importar -- aplicar      Prueba en memoria y, si todo cuadra, lo aplica en Supabase.
 *
 * Opciones: --archivo <ruta>   --lote <ventas por llamada, 300>   --negocio <id>
 *
 * En la consola solo salen conteos y totales: nunca nombres, teléfonos ni cumpleaños. El detalle
 * queda en datos/importacion/informe.md, dentro de la carpeta datos/ que nunca se versiona.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { aplicarPlan, ejecutorPglite, type Ejecutor } from "./importador/aplicar";
import { conciliacionDelPlan, diferencias } from "./importador/conciliacion";
import { abrirLibro, leerLibro } from "./importador/excel";
import { compararConExcel, informeMarkdown, resumenConsola } from "./importador/informe";
import { construirPlan } from "./importador/plan";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const NOMBRE_NEGOCIO = "Barber's Factory";

function opcion(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const argumentos = process.argv.slice(2);
const posicionales: string[] = [];
for (let i = 0; i < argumentos.length; i++) {
  const a = argumentos[i]!;
  if (a === "--si") continue;
  if (a.startsWith("--")) {
    i++; // el valor de la opción
    continue;
  }
  posicionales.push(a);
}
const modo = posicionales[0] ?? "analizar";
if (!["analizar", "prueba", "aplicar"].includes(modo)) {
  console.error(`Modo desconocido: ${modo}. Usa analizar, prueba o aplicar.`);
  process.exit(1);
}
const rutaArchivo = path.resolve(RAIZ, opcion("archivo") ?? "datos/Barberia_Operaciones.xlsx");
const lote = Number(opcion("lote") ?? 300);
const negocioId = opcion("negocio");

if (!existsSync(rutaArchivo)) {
  console.error("No se encontró el archivo del Excel. Ponlo en datos/Barberia_Operaciones.xlsx o indica --archivo <ruta>.");
  process.exit(1);
}

async function principal() {
  const contenido = readFileSync(rutaArchivo);
  const archivo = { nombre: path.basename(rutaArchivo), sha256: createHash("sha256").update(contenido).digest("hex") };

  console.log("Leyendo el Excel…");
  const libro = leerLibro(await abrirLibro(rutaArchivo));
  const plan = construirPlan(libro, { nombreNegocio: NOMBRE_NEGOCIO });
  const comparacion = compararConExcel(libro, plan);
  const esperado = conciliacionDelPlan(plan);
  const resumen = {
    ventas: plan.visitas.length,
    clientes: plan.clientes.length,
    valesPendientes: plan.cargos.length,
    incidencias: plan.incidencias.length,
    totalImportado: esperado.total,
  };

  console.log("");
  for (const linea of resumenConsola(libro, plan, archivo, comparacion)) console.log(linea);

  const carpeta = path.join(RAIZ, "datos", "importacion");
  mkdirSync(carpeta, { recursive: true });
  const rutaInforme = path.join(carpeta, "informe.md");
  const escribirInforme = (prueba?: Parameters<typeof informeMarkdown>[4]) =>
    writeFileSync(rutaInforme, informeMarkdown(libro, plan, archivo, comparacion, prueba), "utf8");
  escribirInforme();

  if (modo === "analizar") {
    console.log("");
    console.log("Informe detallado: datos/importacion/informe.md");
    console.log("Siguiente paso: npm run importar -- prueba");
    return;
  }

  // Prueba en una base en memoria con todas las migraciones (los datos no salen del computador).
  console.log("");
  console.log("Probando en una base en memoria con todas las migraciones…");
  const { crearBaseDePrueba } = await import("../tests/db/base-de-prueba");
  const db = await crearBaseDePrueba({ conDatos: false });
  const inicio = Date.now();
  const enMemoria = await aplicarPlan(plan, await ejecutorPglite(db), { archivo, lote, resumen });
  const segunda = await aplicarPlan(plan, await ejecutorPglite(db), { archivo, lote, resumen });
  await db.close();
  const difMemoria = diferencias(esperado, enMemoria.conciliacion);
  const duplicados = (segunda.creados.ventas ?? 0) + (segunda.creados.clientes ?? 0) + (segunda.creados.vales ?? 0) + (segunda.creados.ajustesInventario ?? 0);
  console.log(`  Aplicado en ${Math.round((Date.now() - inicio) / 1000)} s.`);
  console.log(
    difMemoria.length === 0
      ? "  La base cuadra peso por peso con el plan (ventas, comisiones, pagos por método, meses, barberos, clientes, vales, pendientes de liquidar e inventario)."
      : `  ${difMemoria.length} diferencias entre el plan y la base:`,
  );
  for (const d of difMemoria.slice(0, 20)) console.log(`    ${d}`);
  console.log(duplicados === 0 ? "  Una segunda corrida no duplica nada." : `  ¡Una segunda corrida creó ${duplicados} registros!`);
  escribirInforme({ conciliacion: enMemoria.conciliacion, diferencias: difMemoria, destino: "una base en memoria" });

  if (modo === "prueba") {
    console.log("");
    console.log("Informe detallado: datos/importacion/informe.md");
    return;
  }

  if (difMemoria.length > 0 || duplicados > 0) {
    console.error("La prueba en memoria no cuadra: no se aplica en Supabase.");
    process.exit(1);
  }

  // Supabase: lee .env.local sin mostrarlo.
  const rutaEnv = path.join(RAIZ, ".env.local");
  if (existsSync(rutaEnv)) process.loadEnvFile(rutaEnv);
  const { clienteAdmin } = await import("../lib/supabase/admin");
  const { urlSupabase } = await import("../lib/env");
  const cliente = clienteAdmin();
  const ejecutar: Ejecutor = async (funcion, p) => {
    const { data, error } = await cliente.rpc(funcion, { p });
    // Solo el mensaje y el código: el detalle de Postgres puede traer la fila completa.
    if (error) throw new Error(`${funcion}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
    return data;
  };

  console.log("");
  console.log(`Se va a importar en el proyecto de Supabase ${new URL(urlSupabase()).host}: ${plan.visitas.length} ventas, ${plan.clientes.length} clientes y ${plan.cargos.length} vales pendientes.`);
  if (!process.argv.includes("--si")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const respuesta = await rl.question("Escribe IMPORTAR para continuar: ");
    rl.close();
    if (respuesta.trim() !== "IMPORTAR") {
      console.log("No se importó nada.");
      return;
    }
  }
  const real = await aplicarPlan(plan, ejecutar, {
    archivo,
    lote,
    resumen,
    ...(negocioId ? { negocioId } : {}),
    alAvanzar: (paso) => console.log(`  ${paso}`),
  });
  const difReal = diferencias(esperado, real.conciliacion);
  console.log("");
  console.log(`Importación ${real.importacionId} terminada.`);
  console.log(`  Creado: ${Object.entries(real.creados).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(
    difReal.length === 0
      ? "  Supabase cuadra peso por peso con el plan."
      : `  ${difReal.length} diferencias entre el plan y Supabase (si ya había datos importados antes, es normal que haya más):`,
  );
  for (const d of difReal.slice(0, 20)) console.log(`    ${d}`);
  escribirInforme({ conciliacion: real.conciliacion, diferencias: difReal, destino: "Supabase" });
  console.log("Informe detallado: datos/importacion/informe.md");
}

principal().catch((e: Error) => {
  // Solo el mensaje: ningún dato del Excel.
  console.error(`Error: ${e.message}`);
  process.exit(1);
});
