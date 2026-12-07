/**
 * Archivo de calendario (.ics, RFC 5545) para el botón «Agregar a mi calendario». Se arma en el
 * navegador con los datos de la confirmación; no lleva el nombre ni el teléfono del cliente.
 */

export type EventoCalendario = {
  /** Identificador estable del evento (si se descarga dos veces, el calendario lo reemplaza). */
  uid: string;
  inicio: Date;
  fin: Date;
  titulo: string;
  lugar: string;
  descripcion?: string;
  url?: string;
  /** Momento en que se genera el archivo. */
  generado?: Date;
};

/** 20261210T203000Z */
function fechaUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escapa un texto según RFC 5545: barra invertida, punto y coma, coma y saltos de línea. */
export function escaparTexto(texto: string): string {
  return texto.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Parte las líneas de más de 75 bytes (sin cortar un carácter UTF-8 a la mitad). */
export function plegarLinea(linea: string): string {
  const codificador = new TextEncoder();
  const partes: string[] = [];
  let actual = "";
  let bytes = 0;
  for (const caracter of linea) {
    const n = codificador.encode(caracter).length;
    const limite = partes.length === 0 ? 75 : 74; // las siguientes empiezan con un espacio
    if (bytes + n > limite) {
      partes.push(actual);
      actual = "";
      bytes = 0;
    }
    actual += caracter;
    bytes += n;
  }
  partes.push(actual);
  return partes.join("\r\n ");
}

export function crearIcs(e: EventoCalendario): string {
  if (!(e.fin.getTime() > e.inicio.getTime())) throw new RangeError("El evento debe terminar después de empezar.");
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Barber's Factory//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escaparTexto(e.uid)}`,
    `DTSTAMP:${fechaUtc(e.generado ?? new Date())}`,
    `DTSTART:${fechaUtc(e.inicio)}`,
    `DTEND:${fechaUtc(e.fin)}`,
    `SUMMARY:${escaparTexto(e.titulo)}`,
    `LOCATION:${escaparTexto(e.lugar)}`,
    ...(e.descripcion ? [`DESCRIPTION:${escaparTexto(e.descripcion)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escaparTexto(e.titulo)}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lineas.map(plegarLinea).join("\r\n") + "\r\n";
}
