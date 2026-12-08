import type { MetadataRoute } from "next";
import { marca } from "@/config/brand";

/** Páginas públicas para los buscadores. El panel, las citas y el ingreso no van. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${marca.sitio}/`, changeFrequency: "daily", priority: 1 },
    { url: `${marca.sitio}/reservar`, changeFrequency: "daily", priority: 0.9 },
    { url: `${marca.sitio}/politica-de-datos`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
