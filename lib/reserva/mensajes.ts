/**
 * Textos de la reserva pública: errores en palabras de la barbería y los resúmenes que se repiten
 * en varias pantallas.
 */
import { marca } from "@/config/brand";
import { formatearPesos } from "@/lib/dinero";
import {
  diaSemanaDeFecha,
  fechaNegocio,
  formatearFechaCorta,
  formatearFechaLarga,
  formatearHora,
  instanteBogota,
} from "@/lib/tiempo";
import type { CampoFormulario, FalloReserva, Rango, ResumenCita } from "./tipos";

export function mensajeError(f: FalloReserva): string {
  switch (f.error) {
    case "demasiados_intentos":
      return "Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a intentarlo.";
    case "limite_citas":
      return `Este número ya tiene ${f.maximo ?? 2} citas activas. Para pedir otra, cancela una de ellas o escríbele a tu barbero.`;
    case "servicio_no_disponible":
      return "Uno de los servicios que elegiste ya no está disponible en línea. Elige de nuevo.";
    case "barbero_no_disponible":
      return "Ese barbero no está recibiendo reservas en línea en este momento.";
    case "hora_no_disponible":
      return "Esa hora ya no está libre. Elige otra.";
    case "no_encontrada":
      return "Este enlace ya no sirve: la cita se canceló, se movió a otra hora o el enlace está incompleto.";
    case "fuera_de_plazo":
      return "Ya no se puede cambiar en línea porque falta poco para la cita. Escríbele a tu barbero.";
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

/**
 * "Alguien acaba de tomar las 3:30 p. m. Estas horas siguen libres:"
 * La hora ya termina en punto ("p. m."), que también cierra la oración.
 */
export function mensajeHoraTomada(inicio: string, quedanLibres: boolean): string {
  const hora = formatearHora(new Date(inicio));
  const articulo = hora.startsWith("1:") ? "la" : "las";
  return quedanLibres
    ? `Alguien acaba de tomar ${articulo} ${hora} Estas horas siguen libres:`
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

/** "sábado 6 dic · 3:30 p. m." */
export function textoCuando(inicio: string): string {
  const d = new Date(inicio);
  return `${formatearFechaLarga(d)} · ${formatearHora(d)}`;
}

/** "Hoy · 3:30 p. m.", "Mañana · 9:00 a. m." o "mar 9 dic · 3:30 p. m." para la barra de abajo. */
export function textoCuandoCorto(inicio: string, hoy: string): string {
  const d = new Date(inicio);
  const fecha = fechaNegocio(d);
  const { nombre } = etiquetaDia(fecha, hoy);
  const dia = nombre === "Hoy" || nombre === "Mañana" ? nombre : formatearFechaCorta(d);
  return `${dia} · ${formatearHora(d)}`;
}

/** Etiqueta de un día en la tira de días: "Hoy", "Mañana" o el día de la semana, y el número. */
export function etiquetaDia(fecha: string, hoy: string): { nombre: string; numero: string; completo: string } {
  const d = instanteBogota(fecha, "12:00");
  const manana = fechaNegocio(new Date(instanteBogota(hoy, "12:00").getTime() + 86_400_000));
  const nombre = fecha === hoy ? "Hoy" : fecha === manana ? "Mañana" : DIAS[diaSemanaDeFecha(fecha)]!;
  const largo = formatearFechaLarga(d);
  return {
    nombre,
    numero: String(Number(fecha.slice(8, 10))),
    completo: fecha === hoy ? `hoy, ${largo}` : fecha === manana ? `mañana, ${largo}` : largo,
  };
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;

/** Franja del día de una hora "HH:MM" para agrupar los botones de horas. */
export function franja(hora: string): "Mañana" | "Tarde" | "Noche" {
  const h = Number(hora.slice(0, 2));
  return h < 12 ? "Mañana" : h < 18 ? "Tarde" : "Noche";
}

/**
 * Enlace para escribirle por WhatsApp al barbero de la cita, con un saludo armado. Null si el
 * barbero no dejó su número: la barbería no tiene un WhatsApp propio.
 */
export function enlaceWhatsappBarbero(cita: ResumenCita, mensaje: string): string | null {
  if (!cita.barbero.whatsapp) return null;
  return `https://wa.me/${cita.barbero.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}

/** Mensaje para guardar la cita en WhatsApp (sin datos del cliente: solo la cita y el enlace). */
export function textoParaCompartir(cita: ResumenCita, url: string): string {
  return [
    `Mi cita en ${marca.nombre}: ${textoCuando(cita.inicio)}, con ${cita.barbero.nombre}.`,
    `${nombreServicios(cita.servicios.map((s) => s.nombre))} · ${formatearPesos(cita.total)}`,
    `${marca.direccion}, ${marca.ciudad}.`,
    `Para cancelar o cambiar: ${url}`,
  ].join("\n");
}

function duracion(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
