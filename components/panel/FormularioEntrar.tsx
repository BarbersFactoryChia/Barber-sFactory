"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { clienteNavegador, type ConexionSupabase } from "@/lib/supabase/navegador";
import { correoDeUsuario, esUsuarioValido } from "@/lib/panel/usuario";
import { Aviso } from "./Aviso";
import { botonPrincipal, campo, etiqueta } from "./estilos";

const INCORRECTOS = "Usuario o contraseña incorrectos.";

/**
 * Entrada al panel con usuario y contraseña. Se envía desde el navegador directo a Supabase, que
 * limita los intentos por dirección IP; la contraseña no pasa por el servidor de la app.
 */
export function FormularioEntrar({ supabase }: { supabase: ConexionSupabase }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const usuario = String(datos.get("usuario") ?? "");
    const contrasena = String(datos.get("contrasena") ?? "");
    if (!usuario.trim() || !contrasena) {
      setError("Escribe tu usuario y tu contraseña.");
      return;
    }
    if (!esUsuarioValido(usuario)) {
      setError(INCORRECTOS);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const { error: fallo } = await clienteNavegador(supabase).auth.signInWithPassword({
        email: correoDeUsuario(usuario),
        password: contrasena,
      });
      if (fallo) {
        setError(
          fallo.code === "invalid_credentials"
            ? INCORRECTOS
            : fallo.code === "user_banned"
              ? "Esta cuenta está desactivada. Habla con el dueño."
              : fallo.status === 429
                ? "Demasiados intentos. Espera unos minutos e intenta otra vez."
                : "No se pudo entrar. Revisa la conexión e intenta otra vez.",
        );
        setEnviando(false);
        return;
      }
      router.replace("/panel");
      router.refresh();
    } catch {
      setError("No se pudo entrar. Revisa la conexión e intenta otra vez.");
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} noValidate className="space-y-4">
      <div>
        <label htmlFor="usuario" className={etiqueta}>
          Usuario
        </label>
        <input
          id="usuario"
          name="usuario"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={30}
          className={campo}
        />
      </div>
      <div>
        <label htmlFor="contrasena" className={etiqueta}>
          Contraseña
        </label>
        <input id="contrasena" name="contrasena" type="password" autoComplete="current-password" maxLength={72} className={campo} />
      </div>
      {error && <Aviso>{error}</Aviso>}
      <button type="submit" disabled={enviando} className={`${botonPrincipal} w-full text-lg`}>
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
