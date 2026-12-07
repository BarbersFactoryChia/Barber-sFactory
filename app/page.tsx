import { Logo } from "@/components/marca/Logo";
import { marca } from "@/config/brand";

// Portada provisional: la reserva en línea llega en el paso 4 y reemplazará esta página por /reservar.
export default function Inicio() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-8 px-6 py-12">
      <Logo variante="insignia" alto={240} />
      <h1 className="sr-only">{marca.nombre}</h1>
      <div className="banda-llanta w-full" aria-hidden="true" />
      <div className="text-center">
        <p className="font-display text-2xl font-bold uppercase tracking-wide">{marca.eslogan}</p>
        <p className="mt-2 text-navaja">
          {marca.direccion} · {marca.ciudad}
        </p>
      </div>
    </main>
  );
}
