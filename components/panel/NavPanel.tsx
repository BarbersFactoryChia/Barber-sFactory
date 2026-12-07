"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = { dueno: boolean };

/** Secciones del panel; la del dueño (horarios, equipo) solo la ve él. */
export function NavPanel({ dueno }: Props) {
  const ruta = usePathname();
  const enlaces = [
    { href: "/panel", nombre: "Agenda", activo: ruta === "/panel" || ruta.startsWith("/panel/agendar") },
    ...(dueno
      ? [
          { href: "/panel/horarios", nombre: "Horarios", activo: ruta.startsWith("/panel/horarios") },
          { href: "/panel/equipo", nombre: "Equipo", activo: ruta.startsWith("/panel/equipo") },
        ]
      : []),
  ];
  return (
    <nav aria-label="Secciones" className="flex gap-1">
      {enlaces.map((e) => (
        <Link
          key={e.href}
          href={e.href}
          aria-current={e.activo ? "page" : undefined}
          className={
            "toque inline-flex items-center rounded-control px-3 font-bold " +
            (e.activo ? "bg-concreto ring-1 ring-llanta" : "text-navaja hover:text-llanta")
          }
        >
          {e.nombre}
        </Link>
      ))}
    </nav>
  );
}
