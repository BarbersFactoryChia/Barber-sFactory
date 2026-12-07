/**
 * Normalización de texto para búsquedas y comparaciones (nombres de clientes, servicios escritos a mano).
 * Debe dar el mismo resultado que la función SQL privado.normalizar_texto (lo verifica una prueba de base de datos).
 */
export function normalizarTexto(texto: string | null | undefined): string {
  if (!texto) return "";
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
