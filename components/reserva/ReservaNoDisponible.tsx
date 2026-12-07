import { enlaceWhatsappNegocio } from "@/config/brand";

/** Cuando no se pudo cargar la reserva (sin conexión con la base o reserva sin configurar). */
export function ReservaNoDisponible() {
  const whatsapp = enlaceWhatsappNegocio("Hola, quiero reservar una cita.");
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
      <h1 className="font-display text-4xl font-bold uppercase leading-none">La reserva en línea no está disponible</h1>
      <p>Vuelve a intentarlo en unos minutos.</p>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="toque flex w-full items-center justify-center rounded-control bg-llanta px-5 py-3 text-lg font-bold text-blanco"
        >
          Reservar por WhatsApp
        </a>
      )}
    </div>
  );
}
