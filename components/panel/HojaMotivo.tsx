"use client";

import { useId, useState, useTransition } from "react";
import type { Resultado } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonPeligro, campo, etiqueta } from "./estilos";
import { Hoja } from "./Hoja";

type Props = {
  abierta: boolean;
  alCerrar: () => void;
  titulo: string;
  /** Qué se va a anular, en una o dos líneas. */
  children?: React.ReactNode;
  boton: string;
  minimo?: number;
  maximo?: number;
  accion: (motivo: string) => Promise<Resultado<unknown>>;
  alTerminar?: () => void;
};

/** Anular algo siempre pide el motivo: queda en el registro de auditoría. */
export function HojaMotivo({ abierta, alCerrar, titulo, children, boton, minimo = 5, maximo = 200, accion, alTerminar }: Props) {
  const id = useId();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function cerrar() {
    setMotivo("");
    setError(null);
    alCerrar();
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (motivo.trim().length < minimo) return setError(`Escribe el motivo (mínimo ${minimo} caracteres).`);
    iniciar(async () => {
      const r = await accion(motivo.trim());
      if (!r.ok) return setError(r.error);
      cerrar();
      alTerminar?.();
    });
  }

  return (
    <Hoja abierta={abierta} alCerrar={cerrar} titulo={titulo}>
      <form onSubmit={enviar} className="space-y-4">
        {children}
        <div>
          <label htmlFor={`${id}-motivo`} className={etiqueta}>
            Motivo
          </label>
          <textarea
            id={`${id}-motivo`}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={maximo}
            rows={3}
            autoFocus
            className={campo}
          />
        </div>
        {error && <Aviso>{error}</Aviso>}
        <button type="submit" disabled={pendiente} className={`${botonPeligro} w-full`}>
          {pendiente ? "Anulando…" : boton}
        </button>
      </form>
    </Hoja>
  );
}
