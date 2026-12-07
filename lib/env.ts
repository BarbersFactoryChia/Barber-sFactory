/**
 * Variables de entorno públicas (las que llegan al navegador). Next.js solo las incluye si se
 * escriben literalmente como process.env.NEXT_PUBLIC_..., por eso no se leen en un ciclo.
 *
 * Los mensajes de error nombran las variables que faltan, nunca muestran sus valores.
 * Las claves secretas están en lib/env.servidor.ts.
 */
import { z } from "zod";

const esquemaPublico = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(20),
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: z.string().trim().min(1),
  NEXT_PUBLIC_CLOUDINARY_API_KEY: z.string().trim().min(1),
});

export type EnvPublico = z.infer<typeof esquemaPublico>;

export function validarVariables<T extends z.ZodType>(esquema: T, valores: Record<string, unknown>): z.infer<T> {
  const resultado = esquema.safeParse(valores);
  if (!resultado.success) {
    const nombres = [...new Set(resultado.error.issues.map((i) => i.path.join(".")))].join(", ");
    throw new Error(
      `Faltan o no son válidas estas variables de entorno: ${nombres}. Revisa el archivo .env.local (usa .env.example como guía).`,
    );
  }
  return resultado.data;
}

let cache: EnvPublico | undefined;

export function envPublico(): EnvPublico {
  cache ??= validarVariables(esquemaPublico, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    NEXT_PUBLIC_CLOUDINARY_API_KEY: process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
  });
  return cache;
}

const esquemaSupabase = esquemaPublico.pick({
  NEXT_PUBLIC_SUPABASE_URL: true,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: true,
});

let supabaseCache: z.infer<typeof esquemaSupabase> | undefined;

/** Dirección y llave publicable de Supabase: lo único que necesitan la sesión y el panel. */
export function envSupabase(): z.infer<typeof esquemaSupabase> {
  supabaseCache ??= validarVariables(esquemaSupabase, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return supabaseCache;
}

let urlSupabaseCache: string | undefined;

/** Solo la dirección del proyecto de Supabase (para el importador, que no necesita Cloudinary). */
export function urlSupabase(): string {
  urlSupabaseCache ??= validarVariables(z.object({ NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }) }), {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  }).NEXT_PUBLIC_SUPABASE_URL;
  return urlSupabaseCache;
}
