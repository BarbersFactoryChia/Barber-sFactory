"use client";

import { botonPrincipal } from "@/components/panel/estilos";

/** Si la página falla (casi siempre porque la base no responde), deja reintentar sin perder la página. */
export default function ErrorPanel({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-sm flex-col justify-center gap-4 px-4 text-center">
      <h1 className="font-display text-3xl font-bold uppercase">No se pudo cargar</h1>
      <p>Vuelve a intentarlo. Si sigue igual, revisa la conexión a internet.</p>
      <button type="button" onClick={() => retry()} className={botonPrincipal}>
        Reintentar
      </button>
    </main>
  );
}
