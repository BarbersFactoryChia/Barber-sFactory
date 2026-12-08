import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Encabezado } from "@/components/reserva/Encabezado";
import { GestionCita } from "@/components/reserva/GestionCita";
import { Pie } from "@/components/reserva/Pie";
import { botonPrincipal, tituloPaso } from "@/components/reserva/estilos";
import { mensajeError } from "@/lib/reserva/mensajes";
import { consultarCita } from "@/lib/reserva/servidor";

// El enlace es la llave de la cita: que no lo indexen ni lo filtren por el Referer
// (el encabezado Referrer-Policy: no-referrer está en next.config.ts).
export const metadata: Metadata = {
  title: "Tu cita",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ movida?: string }>;
};

export default async function Cita({ params, searchParams }: Props) {
  await connection();
  const [{ token }, { movida }] = await Promise.all([params, searchParams]);
  const r = await consultarCita(token);
  return (
    <>
      <Encabezado />
      <main className="mx-auto max-w-xl px-4 pt-6">
        {r.ok ? (
          <GestionCita key={token} token={token} citaInicial={r.cita} recienMovida={movida === "1"} />
        ) : (
          <div className="space-y-4">
            <h1 className={tituloPaso}>Cita no encontrada</h1>
            <p>{mensajeError(r)}</p>
            <Link href="/reservar" className={botonPrincipal}>
              Reservar una cita
            </Link>
          </div>
        )}
      </main>
      <Pie />
    </>
  );
}
