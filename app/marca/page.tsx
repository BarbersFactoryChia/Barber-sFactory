import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/marca/Logo";
import { MangoNavaja } from "@/components/marca/MangoNavaja";
import { marca } from "@/config/brand";
import { contraste } from "@/lib/contraste";

export const metadata: Metadata = { title: "Sistema de marca", robots: { index: false } };

// Página interna para revisar la marca durante el desarrollo. En producción no existe.
export default function SistemaDeMarca() {
  if (process.env.NODE_ENV === "production") notFound();

  const colores = Object.entries(marca.colores);

  return (
    <main className="mx-auto max-w-4xl space-y-12 px-5 py-10">
      <header className="flex items-center justify-between gap-4">
        <Logo variante="horizontal" alto={44} />
        <span className="cifras text-sm text-navaja">Sistema de marca · desarrollo</span>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">Logos</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-center justify-center rounded-tarjeta bg-blanco p-6">
            <Logo variante="insignia" alto={200} />
          </div>
          <div className="flex items-center justify-center gap-4 rounded-tarjeta bg-blanco p-6">
            <Logo variante="compacto" alto={64} />
            <Logo variante="compacto" alto={32} />
            <Logo variante="compacto" alto={16} />
          </div>
          <div className="flex items-center justify-center gap-4 rounded-tarjeta bg-blanco p-6">
            <Logo variante="compactoMono" alto={64} />
            <Logo variante="compactoMono" alto={32} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-tarjeta bg-blanco p-6">
            <Logo variante="horizontal" alto={48} />
          </div>
          <div className="rounded-tarjeta bg-concreto p-6 ring-1 ring-aro">
            <Logo variante="horizontalMono" alto={48} />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">Colores</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {colores.map(([nombre, hex]) => (
            <li key={nombre} className="rounded-tarjeta bg-blanco p-3">
              <span className="block h-14 rounded-control ring-1 ring-aro" style={{ backgroundColor: hex }} />
              <span className="mt-2 block font-bold">{nombre}</span>
              <span className="cifras block text-sm text-navaja">
                {hex} · {contraste(hex, marca.colores.blanco).toFixed(1)}:1 sobre blanco
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">Tipografías</h2>
        <div className="space-y-5 rounded-tarjeta bg-blanco p-6">
          <div>
            <p className="font-display text-5xl font-bold uppercase leading-none">Corte + barba · 45 min</p>
            <p className="mt-1 text-sm text-navaja">{marca.tipografias.display}: títulos, servicios y precios</p>
          </div>
          <div>
            <p className="text-xl">Cobrar visita · Atender ahora · No llegó</p>
            <p className="mt-1 text-sm text-navaja">{marca.tipografias.interfaz}: interfaz y textos</p>
          </div>
          <div>
            <p className="cifras text-2xl font-semibold">3:30 p. m. · $ 35.000 · Venta 2.522</p>
            <p className="mt-1 text-sm text-navaja">{marca.tipografias.cifras}: horas, dinero y números</p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">Elemento firma</h2>
        <div className="space-y-6 rounded-tarjeta bg-blanco p-6">
          <MangoNavaja pasos={["Servicio", "Barbero", "Hora", "Tus datos", "Listo"]} actual={2} />
          <div className="banda-llanta" aria-hidden="true" />
          <div className="banda-llanta" data-cargando="true" aria-hidden="true" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">Controles</h2>
        <div className="space-y-4 rounded-tarjeta bg-blanco p-6">
          <button type="button" className="toque w-full rounded-control bg-llanta px-5 py-3 text-lg font-bold text-blanco">
            Cobrar $ 40.000
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed="true" className="toque rounded-control border-2 border-llanta bg-blanco px-4 font-bold">
              Efectivo
            </button>
            <button type="button" aria-pressed="false" className="toque rounded-control border border-aro bg-blanco px-4">
              Bold
            </button>
            <button type="button" aria-pressed="false" className="toque rounded-control border border-aro bg-blanco px-4">
              Nequi
            </button>
          </div>
          <p role="alert" className="text-rojo-taller">
            No se pudo cobrar: el pago suma $ 35.000 y la visita $ 40.000. Ajusta el monto o agrega otro medio.
          </p>
          <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">
            Autorización de datos pendiente. Pídela antes de cobrar.
          </p>
        </div>
      </section>
    </main>
  );
}
