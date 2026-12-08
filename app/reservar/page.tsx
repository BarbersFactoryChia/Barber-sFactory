import type { Metadata } from "next";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { FlujoReserva } from "@/components/reserva/FlujoReserva";
import { Pie } from "@/components/reserva/Pie";
import { ReservaNoDisponible } from "@/components/reserva/ReservaNoDisponible";
import { marca } from "@/config/brand";
import { metadatosParaCompartir } from "@/lib/metadatos";
import { catalogo, tableroHoras } from "@/lib/reserva/servidor";

export const metadata: Metadata = metadatosParaCompartir(
  "Reserva tu cita",
  `Reserva tu cita en ${marca.nombre}, ${marca.direccion}, ${marca.ciudad}.`,
  "/reservar",
);

export default async function Reservar() {
  // Servicios, barberos y horas cambian todo el tiempo: la página se arma en cada visita, ya con
  // el tablero del primer día con horas (sin esperar a que el navegador lo pida).
  await connection();
  const [c, tablero] = await Promise.all([catalogo(), tableroHoras({ barbero: null })]);
  // Sin barberos con horario no hay nada que reservar: mejor el aviso que un tablero vacío.
  if (c.ok && c.servicios.length > 0 && c.barberos.length > 0) {
    return <FlujoReserva catalogo={c} barberoFijo={null} tableroInicial={tablero} />;
  }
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
