import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { entrarDemo } from "@/app/panel/acciones";
import { Logo } from "@/components/marca/Logo";
import { BorrarGuardado } from "@/components/panel/Conexion";
import { FormularioEntrar } from "@/components/panel/FormularioEntrar";
import { botonSecundario } from "@/components/panel/estilos";
import { envSupabase } from "@/lib/env";
import { yo } from "@/lib/panel/servidor";

export const metadata: Metadata = {
  title: "Entrar",
  robots: { index: false, follow: false },
  manifest: "/panel.webmanifest",
  appleWebApp: { title: "Barber's", statusBarStyle: "default" },
};

/** Dirección y llave publicable (pública por diseño), leídas en el servidor al abrir la página. */
function conexionSupabase() {
  const env = envSupabase();
  return { url: env.NEXT_PUBLIC_SUPABASE_URL, llave: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
}

export default async function Entrar() {
  if (await yo()) redirect("/panel");

  // Modo de demostración local: se entra como un usuario ficticio, sin contraseña.
  let demo: readonly { id: string; etiqueta: string }[] | null = null;
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    demo = (await import("@/lib/panel/demo")).USUARIOS_DEMO;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <BorrarGuardado />
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo variante="insignia" alto={112} />
        <h1 className="font-display text-4xl font-bold uppercase leading-none">Panel</h1>
      </div>
      {demo ? (
        <div className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
          <p className="font-bold">Modo de demostración: datos ficticios</p>
          {demo.map((u) => (
            <form key={u.id} action={entrarDemo.bind(null, u.id)}>
              <button type="submit" className={`${botonSecundario} w-full`}>
                Entrar como {u.etiqueta}
              </button>
            </form>
          ))}
        </div>
      ) : (
        <FormularioEntrar supabase={conexionSupabase()} />
      )}
    </main>
  );
}
