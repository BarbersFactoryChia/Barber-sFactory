/** Validación de lo que llega en la dirección de las páginas del panel. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidOnull(valor: string | string[] | undefined): string | null {
  return typeof valor === "string" && UUID.test(valor) ? valor : null;
}

export function fechaOnull(valor: string | string[] | undefined): string | null {
  return typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null;
}
