/**
 * Datos estructurados (schema.org) de la portada: el negocio como HairSalon, con dirección,
 * horario, servicios con precio y la acción de reservar. Solo datos públicos del negocio.
 */
import { marca } from "@/config/brand";
import type { Catalogo } from "@/lib/reserva/tipos";
import type { Portada } from "./tipos";

const DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function datosEstructurados(catalogo: Catalogo | null, portada: Portada | null): Record<string, unknown> {
  const sitio = marca.sitio;
  const [ciudad = "", region = ""] = marca.ciudad.split(",").map((x) => x.trim());
  const precios = catalogo?.servicios.flatMap((s) => [s.precio.desde, s.precio.hasta]) ?? [];
  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    "@id": `${sitio}/#negocio`,
    name: marca.nombre,
    slogan: marca.eslogan,
    url: sitio,
    image: `${sitio}/marca/compartir.png`,
    logo: `${sitio}/iconos/icono-512.png`,
    address: {
      "@type": "PostalAddress",
      streetAddress: marca.direccion,
      addressLocality: ciudad,
      addressRegion: region,
      addressCountry: marca.pais,
    },
    currenciesAccepted: marca.moneda,
    paymentAccepted: "Efectivo, QR Bold",
    ...(precios.length > 0
      ? { priceRange: `$${Math.min(...precios).toLocaleString("es-CO")} – $${Math.max(...precios).toLocaleString("es-CO")}` }
      : {}),
    ...(portada && portada.horario.length > 0
      ? {
          openingHoursSpecification: portada.horario.map((d) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: `https://schema.org/${DIAS[d.dia]}`,
            opens: d.abre,
            closes: d.cierra,
          })),
        }
      : {}),
    ...(catalogo && catalogo.servicios.length > 0
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "Servicios",
            itemListElement: catalogo.servicios.map((s) => ({
              "@type": "Offer",
              itemOffered: { "@type": "Service", name: s.nombre, ...(s.descripcion ? { description: s.descripcion } : {}) },
              priceSpecification: {
                "@type": "PriceSpecification",
                priceCurrency: marca.moneda,
                minPrice: s.precio.desde,
                maxPrice: s.precio.hasta,
              },
            })),
          },
        }
      : {}),
    potentialAction: {
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${sitio}/reservar`,
        inLanguage: marca.idioma,
        actionPlatform: ["https://schema.org/DesktopWebPlatform", "https://schema.org/MobileWebPlatform"],
      },
      result: { "@type": "Reservation", name: "Cita en la barbería" },
    },
  };
}
