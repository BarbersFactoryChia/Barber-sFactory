import { enlaceWhatsappBarbero, textoCuando } from "@/lib/reserva/mensajes";
import type { ResumenCita } from "@/lib/reserva/tipos";

/** Enlace para escribirle al barbero de la cita. No aparece si el barbero no dejó su WhatsApp. */
export function EscribirleAlBarbero({ cita }: { cita: ResumenCita }) {
  const enlace = enlaceWhatsappBarbero(cita, `Hola, ${cita.barbero.nombre}. Tengo una cita contigo el ${textoCuando(cita.inicio)}`);
  if (!enlace) return null;
  return (
    <a
      href={enlace}
      target="_blank"
      rel="noopener noreferrer"
      className="toque flex items-center justify-center font-bold underline underline-offset-4"
    >
      Escribirle a {cita.barbero.nombre} por WhatsApp
    </a>
  );
}
