/**
 * Cliente de Supabase con la llave secreta. Salta las políticas RLS, así que:
 *   * solo existe en el servidor (server-only rompe la compilación si un componente de cliente lo importa);
 *   * se usa únicamente para las funciones públicas de reserva, la gestión de usuarios y el importador;
 *   * nunca para leer datos y mandárselos tal cual al navegador.
 * Las reglas de dinero (ventas cobradas, caja, liquidaciones) las sigue haciendo cumplir la base de
 * datos con disparadores, también para este cliente.
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { urlSupabase } from "@/lib/env";
import { claveSecretaSupabase } from "@/lib/env.servidor";

let cliente: SupabaseClient | undefined;

export function clienteAdmin(): SupabaseClient {
  cliente ??= createClient(urlSupabase(), claveSecretaSupabase(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cliente;
}
