import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { salir } from "@/app/panel/acciones";
import { Logo } from "@/components/marca/Logo";
import { FormularioContrasena } from "@/components/panel/FormularioContrasena";
import { yo } from "@/lib/panel/servidor";

export const metadata: Metadata = { title: "Cambiar contraseña", robots: { index: false, follow: false } };

export default async function CambiarContrasena() {
  const u = await yo();
  if (!u) redirect("/entrar");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo variante="compacto" alto={64} />
        <h1 className="font-display text-4xl font-bold uppercase leading-none">Cambiar contraseña</h1>
        <p className="text-navaja">{u.nombre}</p>
      </div>
      {u.debeCambiarContrasena && (
        <p className="rounded-control bg-aviso-fondo px-4 py-3 text-aviso-texto">
          Entraste con una contraseña temporal. Crea la tuya para seguir.
        </p>
      )}
      <FormularioContrasena />
      <div className="flex justify-center gap-6 text-sm font-bold">
        {!u.debeCambiarContrasena && (
          <Link href="/panel" className="toque inline-flex items-center underline">
            Volver al panel
          </Link>
        )}
        <form action={salir}>
          <button type="submit" className="toque underline">
            Salir
          </button>
        </form>
      </div>
    </main>
  );
}
