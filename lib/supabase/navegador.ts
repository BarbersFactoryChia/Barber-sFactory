/**
 * Cliente de Supabase para componentes de cliente. Usa la llave publicable y la sesión del usuario:
 * todo lo que lea pasa por las políticas RLS. Un visitante sin sesión no puede leer ninguna tabla.
 *
 * La dirección y la llave las entrega la página desde el servidor al abrirla, en vez de quedar
 * fijadas en el JavaScript durante el build: así basta con tenerlas en las variables del Worker.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ConexionSupabase = { url: string; llave: string };

let cliente: SupabaseClient | undefined;

export function clienteNavegador({ url, llave }: ConexionSupabase): SupabaseClient {
  cliente ??= createBrowserClient(url, llave);
  return cliente;
}
