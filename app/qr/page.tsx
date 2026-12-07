import type { Metadata } from "next";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { TarjetaQr } from "@/components/reserva/TarjetaQr";
import { enlaceReserva } from "@/lib/qr";
import { catalogo } from "@/lib/reserva/servidor";

export const metadata: Metadata = {
  title: "Códigos QR",
  robots: { index: false, follow: false },
};

/** Códigos QR para imprimir: la reserva general y uno por cada barbero que recibe reservas. */
export default async function CodigosQr() {
  await connection();
  const c = await catalogo();
  const tarjetas = [
    { titulo: "Reserva tu cita", url: enlaceReserva(), archivo: "qr-reserva-barbers-factory.png" },
    ...(c.ok ? c.barberos : []).map((b) => ({
      titulo: `Reserva con ${b.nombre}`,
      url: enlaceReserva(b.slug),
      archivo: `qr-reserva-${b.slug}.png`,
    })),
  ];
  return (
    <>
      <div className="print:hidden">
        <Encabezado />
      </div>
      <main className="mx-auto max-w-md space-y-6 px-4 py-6 print:max-w-none print:space-y-0 print:p-0">
        <h1 className="font-display text-4xl font-bold uppercase leading-none print:hidden">Códigos QR</h1>
        {tarjetas.map((t) => (
          <TarjetaQr key={t.url} {...t} />
        ))}
      </main>
    </>
  );
}
