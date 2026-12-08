import type { Metadata } from "next";
import { connection } from "next/server";
import { Portada } from "@/components/portada/Portada";
import { marca } from "@/config/brand";
import { metadatosParaCompartir } from "@/lib/metadatos";
import { datosEstructurados } from "@/lib/portada/seo";
import { portada } from "@/lib/portada/servidor";
import { catalogo, tableroHoras } from "@/lib/reserva/servidor";
import { fechaNegocio } from "@/lib/tiempo";

export const metadata: Metadata = metadatosParaCompartir(
  "Barbería en Chía",
  `${marca.nombre}, barbería en Chía (${marca.direccion}). Mira las horas libres de hoy y reserva tu corte en línea.`,
  "/",
);

export default async function Inicio() {
  // Horas libres, precios y ranking cambian todo el tiempo: la página se arma en cada visita.
  await connection();
  const [c, tablero, p] = await Promise.all([catalogo(), tableroHoras({ barbero: null }), portada()]);
  const cat = c.ok ? c : null;
  const datos = p.ok ? p : null;
  const ld = datosEstructurados(cat, datos);
  return (
    <>
      <script
        type="application/ld+json"
        // Datos del negocio para Google (nombre, dirección, horario, precios). Se escapa «<».
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />
      <Portada catalogo={cat} tablero={tablero.ok ? tablero : null} portada={datos} hoy={cat?.hoy ?? fechaNegocio(new Date())} />
    </>
  );
}
