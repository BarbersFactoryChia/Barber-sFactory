import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { FlujoReserva } from "@/components/reserva/FlujoReserva";
import { Pie } from "@/components/reserva/Pie";
import { ReservaNoDisponible } from "@/components/reserva/ReservaNoDisponible";
import { marca } from "@/config/brand";
import { metadatosParaCompartir } from "@/lib/metadatos";
import { esquemaTablero } from "@/lib/reserva/entradas";
import { catalogo, tableroHoras } from "@/lib/reserva/servidor";

type Props = { params: Promise<{ barbero: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { barbero } = await params;
  const c = await catalogo();
  const b = c.ok ? c.barberos.find((x) => x.slug === barbero) : undefined;
  return b
    ? metadatosParaCompartir(
        `Reserva con ${b.nombre}`,
        `Reserva tu cita con ${b.nombre} en ${marca.nombre}, ${marca.direccion}, ${marca.ciudad}.`,
        `/reservar/${b.slug}`,
      )
    : { title: "Reserva tu cita" };
}

export default async function ReservarConBarbero({ params }: Props) {
  await connection();
  const { barbero } = await params;
  const entrada = esquemaTablero.safeParse({ barbero });
  if (!entrada.success) notFound();
  const [c, tablero] = await Promise.all([catalogo(), tableroHoras(entrada.data)]);
  if (!c.ok || c.servicios.length === 0) {
    return (
      <>
        <Encabezado />
        <main>
          <ReservaNoDisponible />
        </main>
        <Pie />
      </>
    );
  }
  if (!c.barberos.some((b) => b.slug === barbero)) notFound();
  return <FlujoReserva catalogo={c} barberoFijo={barbero} tableroInicial={tablero} />;
}
