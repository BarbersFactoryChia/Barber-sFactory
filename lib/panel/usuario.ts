/**
 * Cuentas del panel. Los barberos no tienen correo: entran con un nombre de usuario, y Supabase
 * Auth recibe un correo inventado en un dominio reservado (.invalid nunca existe), al que nunca se
 * envía nada. Las reglas del nombre de usuario son las mismas de la tabla public.usuarios.
 */

export const DOMINIO_USUARIOS = "panel.barbers-factory.invalid";
export const MIN_CONTRASENA = 8;
const PATRON_USUARIO = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function limpiarUsuario(texto: string): string {
  return texto.trim().toLowerCase();
}

export function esUsuarioValido(texto: string): boolean {
  return PATRON_USUARIO.test(limpiarUsuario(texto));
}

export function correoDeUsuario(usuario: string): string {
  return `${limpiarUsuario(usuario)}@${DOMINIO_USUARIOS}`;
}

/** Usuario sugerido a partir del nombre: «Barbero Nuevo» → «barbero.nuevo». */
export function usuarioDesdeNombre(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 30)
    .replace(/\.+$/, "");
}

/** Dirección de reservas del barbero: «Barbero Nuevo» → «barbero-nuevo». */
export function slugDesdeNombre(nombre: string): string {
  return usuarioDesdeNombre(nombre).replace(/[._]/g, "-").slice(0, 40);
}

/** Problema de una contraseña nueva, o null si sirve. */
export function problemaContrasena(nueva: string, repetida: string): string | null {
  if (nueva.length < MIN_CONTRASENA) return `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres.`;
  if (nueva.length > 72) return "La contraseña puede tener máximo 72 caracteres.";
  if (nueva !== repetida) return "Las dos contraseñas no coinciden.";
  return null;
}

// Sin letras ni números que se confundan al dictarla o leerla (0/O, 1/l/I).
const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";

/** Contraseña temporal de 10 caracteres, en dos grupos para dictarla: «kp7m2-x3ra9». */
export function contrasenaTemporal(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  // 256 no es múltiplo de 31: se descartan los bytes altos para no sesgar las letras.
  const letras: string[] = [];
  for (const b of bytes) if (b < 248) letras.push(ALFABETO[b % ALFABETO.length]!);
  while (letras.length < 10) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b! < 248) letras.push(ALFABETO[b! % ALFABETO.length]!);
  }
  return `${letras.slice(0, 5).join("")}-${letras.slice(5).join("")}`;
}
