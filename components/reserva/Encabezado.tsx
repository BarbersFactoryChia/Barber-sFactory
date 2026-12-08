import Link from "next/link";
import { Logo } from "@/components/marca/Logo";
import { marca } from "@/config/brand";

/**
 * Encabezado de las páginas públicas: logo (vuelve a la reserva), la dirección y la franja de
 * chevrones, que rueda mientras se cargan horas o se guarda la cita.
 */
export function Encabezado({ cargando = false }: { cargando?: boolean }) {
  return (
    <header className="bg-blanco">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/reservar" className="rounded-control">
          <Logo variante="horizontal" alto={30} />
        </Link>
        <p className="text-right text-xs leading-tight text-navaja">
          {marca.direccion}
          <br />
          {marca.ciudad.split(",")[0]}
        </p>
      </div>
      <div className="banda-llanta" data-cargando={cargando} aria-hidden="true" />
    </header>
  );
}
