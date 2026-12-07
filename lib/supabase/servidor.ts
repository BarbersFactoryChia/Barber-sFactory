/**
 * Cliente de Supabase para Server Components, Server Functions y Route Handlers, con la sesión del
 * usuario que hace la petición (cookies). Respeta las políticas RLS: el dueño ve su negocio y cada
 * barbero solo lo suyo.
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { envSupabase } from "@/lib/env";

export async function clienteServidor(): Promise<SupabaseClient> {
  // Primero las cookies: así Next sabe que la página depende de la petición y no intenta
  // generarla en el build, aunque ahí falten las variables.
  const almacen = await cookies();
  const env = envSupabase();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(lista) {
        try {
          for (const { name, value, options } of lista) almacen.set(name, value, options);
        } catch {
          // Un Server Component no puede escribir cookies; la sesión la renueva el proxy.
        }
      },
    },
  });
}
