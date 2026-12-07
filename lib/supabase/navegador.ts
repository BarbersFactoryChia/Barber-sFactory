/**
 * Cliente de Supabase para componentes de cliente. Usa la llave publicable y la sesión del usuario:
 * todo lo que lea pasa por las políticas RLS. Un visitante sin sesión no puede leer ninguna tabla.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { envSupabase } from "@/lib/env";

let cliente: SupabaseClient | undefined;

export function clienteNavegador(): SupabaseClient {
  if (!cliente) {
    const env = envSupabase();
    cliente = createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  }
  return cliente;
}
