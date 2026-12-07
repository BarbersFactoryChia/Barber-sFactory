/**
 * Único punto del código de la app que escribe en los registros del servidor (en Cloudflare se
 * ven en Observability). Solo acepta dónde pasó y un código o mensaje técnico: nunca datos de
 * clientes. Quien llama es responsable de no pasar aquí nada que venga del formulario.
 */
import "server-only";

export function registrarFallo(donde: string, codigo: string, mensajeTecnico = ""): void {
  // eslint-disable-next-line no-console -- registro técnico sin datos personales
  console.error(`[${donde}] ${codigo}${mensajeTecnico ? `: ${mensajeTecnico}` : ""}`);
}
