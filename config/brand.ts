/**
 * Marca de Barber's Factory: única fuente de verdad para nombre, datos de contacto, colores,
 * tipografías y archivos de logo. Los mismos colores existen como tokens CSS en app/globals.css;
 * una prueba (config/brand.test.ts) verifica que ambos coincidan.
 *
 * Los colores salen del logo original (marca/original/logo-whatsapp.jpeg).
 */

export const marca = {
  nombre: "Barber's Factory",
  eslogan: "Fabricamos tu estilo",
  direccion: "Cra. 9 #19A-17",
  ciudad: "Chía, Cundinamarca",
  pais: "CO",
  zonaHoraria: "America/Bogota",
  moneda: "COP",
  idioma: "es-CO",
  /**
   * Dirección pública del sitio. Va en los códigos QR impresos y en las imágenes para compartir:
   * si cambia, los QR ya impresos dejan de funcionar.
   */
  sitio: "https://barbers-factory.barbersfactorychia.workers.dev",
  /** WhatsApp del negocio en formato internacional sin "+" (57 + 10 dígitos). Pendiente de confirmar. */
  whatsapp: null as string | null,
  /** Usuario de Instagram sin "@". Pendiente de confirmar. */
  instagram: null as string | null,

  colores: {
    /** Negro del logo. Texto principal y botones de acción. */
    llanta: "#111111",
    /** Superficies oscuras secundarias. */
    asfalto: "#2A2A2D",
    /** Gris oscuro de la navaja. Texto secundario (contraste 5,1:1 sobre blanco). */
    navaja: "#6D6E72",
    /** Gris de los aros. Bordes y piezas no textuales. */
    aro: "#BABBBD",
    /** Fondo general claro. */
    concreto: "#F1F1F2",
    blanco: "#FFFFFF",
    /** Rojo puro del logo. Logo, paso activo, línea de «ahora». No se usa para texto pequeño sobre blanco. */
    rojo: "#FF0000",
    /** Rojo para texto y errores sobre fondo claro (contraste 6,1:1 sobre blanco). */
    rojoTaller: "#C80000",
    avisoFondo: "#FFF3D6",
    avisoTexto: "#8A5300",
    correcto: "#1F7A4D",
  },

  tipografias: {
    /** Títulos, servicios y precios grandes. */
    display: "Barlow Condensed",
    /** Interfaz y textos. */
    interfaz: "Atkinson Hyperlegible Next",
    /** Horas, dinero, teléfonos y números de venta (cifras tabulares). */
    cifras: "Atkinson Hyperlegible Mono",
  },

  logos: {
    /** Insignia completa a color (llanta, disco rojo, letras). Open Graph, tarjeta QR, pantalla de inicio. */
    insignia: "/marca/insignia.svg",
    /** Ícono compacto a color: llanta, disco rojo y navaja, sin letras. Favicon e ícono de la app. */
    compacto: "/marca/compacto.svg",
    /** Ícono compacto en un solo color (usa currentColor). Sellos, impresiones en blanco y negro. */
    compactoMono: "/marca/compacto-mono.svg",
    /** Horizontal: ícono compacto + nombre. Encabezado de la reserva y del panel. */
    horizontal: "/marca/horizontal.svg",
    /** Horizontal en un solo color. */
    horizontalMono: "/marca/horizontal-mono.svg",
  },
} as const;

export type Marca = typeof marca;

/** Enlace de WhatsApp al negocio con un mensaje armado, o null si aún no hay número configurado. */
export function enlaceWhatsappNegocio(mensaje: string): string | null {
  if (!marca.whatsapp) return null;
  return `https://wa.me/${marca.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}
