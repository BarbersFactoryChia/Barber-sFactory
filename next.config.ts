import type { NextConfig } from "next";

// Encabezados de seguridad comunes a todas las rutas. La política de contenido (CSP) completa,
// con nonce para los scripts de Next, se agrega en el paso de PWA y rendimiento.
const encabezadosSeguridad = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // La cámara queda permitida para leer códigos de barras en el inventario (Fase 2).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // PGlite solo se usa en el modo de demostración local (npm run dev:demo); se carga desde
  // node_modules tal cual porque trae sus propios archivos de WebAssembly y extensiones.
  serverExternalPackages: ["@electric-sql/pglite"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  async headers() {
    return [
      { source: "/:path*", headers: encabezadosSeguridad },
      // El enlace de la cita es su llave: no se manda en el Referer a ningún otro sitio.
      { source: "/cita/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  async redirects() {
    return [{ source: "/", destination: "/reservar", permanent: false }];
  },
};

export default nextConfig;
