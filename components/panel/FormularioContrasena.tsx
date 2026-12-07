"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { cambiarContrasena } from "@/app/panel/acciones";
import { MIN_CONTRASENA, problemaContrasena } from "@/lib/panel/usuario";
import { Aviso } from "./Aviso";
import { botonPrincipal, campo, etiqueta } from "./estilos";

export function FormularioContrasena() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const nueva = String(datos.get("nueva") ?? "");
    const repetida = String(datos.get("repetida") ?? "");
    const problema = problemaContrasena(nueva, repetida);
    if (problema) {
      setError(problema);
      return;
    }
    setError(null);
    iniciar(async () => {
      const r = await cambiarContrasena(nueva, repetida);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.replace("/panel");
      router.refresh();
    });
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4">
      <div>
        <label htmlFor="nueva" className={etiqueta}>
          Nueva contraseña
        </label>
        <input
          id="nueva"
          name="nueva"
          type="password"
          autoComplete="new-password"
          minLength={MIN_CONTRASENA}
          maxLength={72}
          className={campo}
        />
      </div>
      <div>
        <label htmlFor="repetida" className={etiqueta}>
          Repite la contraseña
        </label>
        <input id="repetida" name="repetida" type="password" autoComplete="new-password" maxLength={72} className={campo} />
      </div>
      {error && <Aviso>{error}</Aviso>}
      <button type="submit" disabled={pendiente} className={`${botonPrincipal} w-full text-lg`}>
        {pendiente ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
