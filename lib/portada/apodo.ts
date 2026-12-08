/**
 * Apodo para el ranking del concurso. Se muestra en público, así que solo letras, números, espacio,
 * punto, guion y guion bajo, de 2 a 16 caracteres, y sin groserías evidentes (el dueño además puede
 * ocultar cualquier apodo desde el panel).
 */

const FORMA = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,14}[\p{L}\p{N}._-]$/u;

/** Raíces que no se aceptan en ningún lugar del apodo (ya sin tildes ni números disfrazados). */
const PROHIBIDAS = [
  "gonorre", "hijueput", "hijodeput", "hpta", "malparid", "marica", "maricon", "pirob", "puta", "puto",
  "verga", "mierda", "culo", "culia", "carechimba", "pendej", "cabron", "zorra", "perra", "polla",
  "porno", "sexo", "nazi", "hitler", "violad", "coño", "cono", "chupa", "mamad", "huevon", "guevon",
];
/** Apodos que solo se rechazan si son exactamente eso. */
const EXACTAS = new Set(["hp", "hdp", "hpt", "ptm", "lpm"]);

export function limpiarApodo(texto: string): string {
  return texto.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function apodoConForma(apodo: string): boolean {
  return FORMA.test(apodo);
}

/** Minúsculas, sin tildes, números disfrazados de letras y sin separadores. */
function plano(apodo: string): string {
  return apodo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[^a-zñ]/g, "");
}

export function apodoPermitido(apodo: string): boolean {
  const p = plano(apodo);
  if (EXACTAS.has(p)) return false;
  return !PROHIBIDAS.some((raiz) => p.includes(raiz.normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
}
