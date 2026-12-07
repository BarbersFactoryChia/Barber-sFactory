// Convierte un SVG en PNG con sharp (viene con Next): node rasterizar.mjs <entrada.svg> <salida.png>
import sharp from "sharp";

const [entrada, salida] = process.argv.slice(2);
if (!entrada || !salida) {
  process.stderr.write("Uso: node rasterizar.mjs <entrada.svg> <salida.png>\n");
  process.exit(1);
}
const info = await sharp(entrada).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(salida);
process.stdout.write(`ok ${salida}: ${info.width} x ${info.height}, ${Math.round(info.size / 1024)} KiB\n`);
