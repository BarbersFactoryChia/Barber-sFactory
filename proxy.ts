/**
 * Antes de cada página del panel: renueva la sesión de Supabase (las cookies se vencen cada
 * hora) y manda a /entrar a quien llega sin sesión. Es solo la primera puerta: cada página,
 * acción y función de la base vuelve a comprobar quién es y qué puede hacer.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { envSupabase } from "@/lib/env";

export async function proxy(request: NextRequest) {
  // En el modo de demostración local no hay Supabase: la sesión simulada va en una cookie.
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") return NextResponse.next();

  let respuesta = NextResponse.next({ request });
  const env = envSupabase();
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(lista, encabezados) {
        for (const { name, value } of lista) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of lista) respuesta.cookies.set(name, value, options);
        for (const [clave, valor] of Object.entries(encabezados)) respuesta.headers.set(clave, valor);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && request.nextUrl.pathname.startsWith("/panel")) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/entrar";
    destino.search = "";
    const redireccion = NextResponse.redirect(destino);
    for (const c of respuesta.cookies.getAll()) redireccion.cookies.set(c);
    return redireccion;
  }
  return respuesta;
}

export const config = {
  matcher: ["/panel/:path*", "/entrar"],
};
