"use client";

import { useEffect, useId, useRef } from "react";

type Props = {
  abierta: boolean;
  alCerrar: () => void;
  titulo: string;
  children: React.ReactNode;
};

/**
 * Ventana sobre la pantalla: en el celular sale desde abajo; en la tableta, centrada. Usa el
 * <dialog> del navegador, que encierra el foco del teclado y se cierra con Escape.
 */
export function Hoja({ abierta, alCerrar, titulo, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onClose={alCerrar}
      onClick={(e) => {
        // Tocar el fondo oscuro (fuera de la hoja) la cierra.
        if (e.target === e.currentTarget) alCerrar();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-tarjeta bg-concreto p-0 text-llanta backdrop:bg-llanta/60 sm:m-auto sm:max-w-lg sm:rounded-tarjeta"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-blanco px-4 py-3">
        <h2 id={idTitulo} className="font-display text-2xl font-bold uppercase leading-none">
          {titulo}
        </h2>
        <button type="button" onClick={alCerrar} className="toque -mr-2 rounded-control px-3 font-bold" aria-label="Cerrar">
          ✕
        </button>
      </div>
      {abierta && <div className="space-y-4 p-4">{children}</div>}
    </dialog>
  );
}
