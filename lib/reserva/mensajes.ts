/**
 * Textos de la reserva pública: errores en palabras de la barbería y los resúmenes que se repiten
 * en varias pantallas.
 */
import { formatearPesos } from "@/lib/dinero";
import { formatearHora } from "@/lib/tiempo";
import type { CampoFormulario, FalloReserva, Rango } from "./tipos";

export function mensajeError(f: FalloReserva): string {
  switch (f.error) {
    case "demasiados_intentos":
      return "Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a intentarlo.";
    case "limite_citas":
      return `Este número ya tiene ${f.maximo ?? 2} citas activas. Para pedir otra, cancela una de ellas o escríbenos por WhatsApp.`;
    case "servicio_no_disponible":
      return "Uno de los servicios que elegiste ya no está disponible en línea. Elige de nuevo.";
    case "barbero_no_disponible":
      return "Ese barbero no está recibiendo reservas en línea en este momento.";
    case "hora_no_disponible":
      return "Esa hora ya no está libre. Elige otra.";
    case "no_encontrada":
      return "Este enlace ya no sirve: la cita se canceló, se movió a otra hora o el enlace está incompleto.";
    case "fuera_de_plazo":
      return "Ya no se puede cambiar en línea porque falta poco para la cita. Escríbenos por WhatsApp.";
    case "sin_conexion":
      return "No pudimos conectar con la barbería. Revisa tu conexión y vuelve a intentarlo.";
    case "datos_invalidos":
      return f.campo ? mensajeCampo(f.campo) : "Revisa los datos e inténtalo de nuevo.";
  }
}

export function mensajeCampo(campo: CampoFormulario): string {
  switch (campo) {
    case "nombre":
      return "Escribe tu nombre.";
    case "telefono":
      return "Escribe un celular de 10 dígitos que empiece por 3.";
    case "autorizacion":
      return "Para reservar necesitamos tu autorización de datos.";
    case "inicio":
      return "Elige una hora.";
  }
}

/** "Alguien acaba de tomar las 3:30 p. m. Estas horas siguen libres:" */
export function mensajeHoraTomada(inicio: string, quedanLibres: boolean): string {
  const hora = formatearHora(new Date(inicio));
  const articulo = hora.startsWith("1:") ? "la" : "las";
  return quedanLibres
    ? `Alguien acaba de tomar ${articulo} ${hora}. Estas horas siguen libres:`
    : `Alguien acaba de tomar ${articulo} ${hora} y ese día ya no quedan horas. Elige otro día.`;
}

/** "Corte + barba" */
export function nombreServicios(nombres: readonly string[]): string {
  return nombres.join(" + ");
}

/** "$ 35.000" o "Desde $ 35.000" cuando cambia por barbero o por día. */
export function textoPrecio(precio: Rango): string {
  return precio.desde === precio.hasta ? formatearPesos(precio.desde) : `Desde ${formatearPesos(precio.desde)}`;
}

/** "40 min" o "40 a 50 min"; "1 h 30 min" desde una hora. */
export function textoMinutos(minutos: Rango | number): string {
  if (typeof minutos === "number") return duracion(minutos);
  return minutos.desde === minutos.hasta ? duracion(minutos.desde) : `${duracion(minutos.desde)} a ${duracion(minutos.hasta)}`;
}

function duracion(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
