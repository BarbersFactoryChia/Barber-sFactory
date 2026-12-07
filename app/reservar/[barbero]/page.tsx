import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { FlujoReserva } from "@/components/reserva/FlujoReserva";
import { ReservaNoDisponible } from "@/components/reserva/ReservaNoDisponible";
import { marca } from "@/config/brand";
import { catalogo } from "@/lib/reserva/servidor";

type Props = { params: Promise<{ barbero: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { barbero } = await params;
  const c = await catalogo();
  const b = c.ok ? c.barberos.find((x) => x.slug === barbero) : undefined;
  return b
    ? { title: `Reserva con ${b.nombre}`, description: `Reserva tu cita con ${b.nombre} en ${marca.nombre}, ${marca.ciudad}.` }
    : { title: "Reserva tu cita" };
}

export default async function ReservarConBarbero({ params }: Props) {
  await connection();
  const { barbero } = await params;
  const c = await catalogo();
  if (!c.ok) {
    return (
      <>
        <Encabezado />
        <main>
          <ReservaNoDisponible />
        </main>
      </>
    );
  }
  if (!c.barberos.some((b) => b.slug === barbero)) notFound();
  return (
    <>
      <Encabezado />
      <main>
        <FlujoReserva catalogo={c} barberoFijo={barbero} />
      </main>
    </>
  );
}
