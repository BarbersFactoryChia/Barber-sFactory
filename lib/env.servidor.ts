/**
 * Claves secretas: solo se leen en código de servidor. Importar este archivo desde un componente
 * de cliente rompe la compilación (server-only), así que nunca llegan al navegador.
 */
import "server-only";
import { z } from "zod";
import { validarVariables } from "./env";

let secretoSupabase: string | undefined;
let secretoCloudinary: string | undefined;

/** Llave secreta de Supabase (salta las políticas RLS: úsala solo en funciones del servidor). */
export function claveSecretaSupabase(): string {
  secretoSupabase ??= validarVariables(z.object({ SUPABASE_SECRET_KEY: z.string().trim().min(20) }), {
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  }).SUPABASE_SECRET_KEY;
  return secretoSupabase;
}

/** Secreto de Cloudinary para firmar subidas de fotos. */
export function secretoApiCloudinary(): string {
  secretoCloudinary ??= validarVariables(z.object({ CLOUDINARY_API_SECRET: z.string().trim().min(1) }), {
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  }).CLOUDINARY_API_SECRET;
  return secretoCloudinary;
}
