import type { Metadata } from "next";
import Link from "next/link";
import { salir } from "@/app/panel/acciones";
import { Logo } from "@/components/marca/Logo";
import { Conexion } from "@/components/panel/Conexion";
import { NavPanel } from "@/components/panel/NavPanel";
import { exigirUsuario } from "@/lib/panel/servidor";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false, follow: false },
  manifest: "/panel.webmanifest",
  appleWebApp: { title: "Barber's", statusBarStyle: "default" },
};

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 bg-blanco print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2">
          <Link href="/panel" className="shrink-0 rounded-control" aria-label="Agenda">
            <Logo variante="compacto" alto={40} decorativo />
          </Link>
          <Link
            href="/panel/atender"
            className="toque ml-auto inline-flex shrink-0 items-center rounded-control bg-llanta px-4 font-bold text-blanco hover:bg-asfalto"
          >
            Atender ahora
          </Link>
          <details className="relative">
            <summary
              className="toque flex cursor-pointer list-none items-center justify-center rounded-full bg-concreto font-bold ring-1 ring-aro [&::-webkit-details-marker]:hidden"
              aria-label="Mi cuenta"
            >
              {u.nombre.trim().charAt(0).toUpperCase()}
            </summary>
            <div className="absolute right-0 mt-2 w-60 space-y-1 rounded-tarjeta bg-blanco p-2 shadow-lg ring-1 ring-aro">
              <p className="px-3 py-2 text-sm">
                <span className="block font-bold">{u.nombre}</span>
                <span className="text-navaja">{u.dueno ? "Dueño" : u.barbero?.nombre}</span>
              </p>
              <Link href="/panel/contrasena" className="toque flex items-center rounded-control px-3 hover:bg-concreto">
                Cambiar contraseña
              </Link>
              <form action={salir}>
                <button type="submit" className="toque flex w-full items-center rounded-control px-3 hover:bg-concreto">
                  Salir
                </button>
              </form>
            </div>
          </details>
        </div>
        <div className="mx-auto max-w-6xl px-3 pb-1">
          <NavPanel dueno={u.dueno} />
        </div>
        <div className="banda-llanta" aria-hidden="true" />
        <Conexion />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4">{children}</main>
    </div>
  );
}
