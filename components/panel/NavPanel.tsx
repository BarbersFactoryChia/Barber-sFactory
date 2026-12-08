"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

type Props = { dueno: boolean };

type Enlace = { href: string; nombre: string; grupo: "dia" | "negocio" | "ajustes" };

const ENLACES: (Enlace & { soloDueno?: boolean })[] = [
  { href: "/panel", nombre: "Agenda", grupo: "dia" },
  { href: "/panel/caja", nombre: "Caja", grupo: "dia" },
  { href: "/panel/ventas", nombre: "Ventas", grupo: "dia" },
  { href: "/panel/clientes", nombre: "Clientes", grupo: "negocio" },
  { href: "/panel/liquidaciones", nombre: "Liquidaciones", grupo: "negocio" },
  { href: "/panel/inventario", nombre: "Inventario", grupo: "negocio", soloDueno: true },
  { href: "/panel/reportes", nombre: "Reportes", grupo: "negocio", soloDueno: true },
  { href: "/panel/crecer", nombre: "Crecer", grupo: "negocio", soloDueno: true },
  { href: "/panel/horarios", nombre: "Horarios", grupo: "ajustes", soloDueno: true },
  { href: "/panel/servicios", nombre: "Servicios", grupo: "ajustes", soloDueno: true },
  { href: "/panel/equipo", nombre: "Equipo", grupo: "ajustes", soloDueno: true },
];

function activo(ruta: string, href: string): boolean {
  if (href === "/panel") return ruta === "/panel" || ruta.startsWith("/panel/agendar");
  return ruta === href || ruta.startsWith(`${href}/`);
}

/** Secciones del panel en una tira que se desliza de lado; las del dueño solo las ve él. */
export function NavPanel({ dueno }: Props) {
  const ruta = usePathname();
  const tira = useRef<HTMLUListElement>(null);
  const enlaces = ENLACES.filter((e) => dueno || !e.soloDueno);

  // En el celular, la sección actual queda a la vista aunque esté al final de la tira.
  useEffect(() => {
    tira.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [ruta]);

  return (
    <nav aria-label="Secciones">
      <ul ref={tira} className="desliza -mx-3 flex gap-1 px-3 pb-1">
        {enlaces.map((e, i) => {
          const actual = activo(ruta, e.href);
          const nuevoGrupo = i > 0 && enlaces[i - 1]!.grupo !== e.grupo;
          return (
            <li key={e.href} className={`flex shrink-0 items-center ${nuevoGrupo ? "ml-2 border-l border-aro pl-3" : ""}`}>
              <Link
                href={e.href}
                aria-current={actual ? "page" : undefined}
                className={
                  "inline-flex min-h-11 items-center rounded-full px-4 font-bold whitespace-nowrap " +
                  (actual ? "bg-llanta text-blanco" : "text-navaja hover:bg-concreto hover:text-llanta")
                }
              >
                {e.nombre}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
