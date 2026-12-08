import type { MetadataRoute } from "next";
import { marca } from "@/config/brand";

/** Los buscadores pueden leer lo público; el panel, las citas, el ingreso y la API no. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/panel", "/entrar", "/cita/", "/api/", "/qr"] },
    sitemap: `${marca.sitio}/sitemap.xml`,
    host: marca.sitio,
  };
}
