import type { Metadata } from "next";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { FlujoReserva } from "@/components/reserva/FlujoReserva";
import { ReservaNoDisponible } from "@/components/reserva/ReservaNoDisponible";
import { marca } from "@/config/brand";
import { metadatosParaCompartir } from "@/lib/metadatos";
import { catalogo } from "@/lib/reserva/servidor";

export const metadata: Metadata = metadatosParaCompartir(
  "Reserva tu cita",
  `Reserva tu cita en ${marca.nombre}, ${marca.direccion}, ${marca.ciudad}.`,
  "/reservar",
);

export default async function Reservar() {
  // Servicios, barberos y horas cambian todo el tiempo: la página se arma en cada visita.
  await connection();
  const c = await catalogo();
  // Sin barberos con horario no hay nada que reservar: mejor el aviso con WhatsApp que un paso vacío.
  const hayReserva = c.ok && c.servicios.length > 0 && c.barberos.length > 0;
  return (
    <>
      <Encabezado />
      <main>{hayReserva ? <FlujoReserva catalogo={c} barberoFijo={null} /> : <ReservaNoDisponible />}</main>
    </>
  );
}
