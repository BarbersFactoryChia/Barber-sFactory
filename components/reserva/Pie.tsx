import Link from "next/link";

/** Pie de las páginas públicas: la política de datos y la firma de quien hizo el sistema. */
export function Pie() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-12 pb-6 text-sm text-navaja">
      <Link href="/politica-de-datos" className="toque inline-flex items-center underline decoration-1 hover:text-llanta">
        Política de datos
      </Link>
      <a
        href="https://innoverse.com.co"
        target="_blank"
        rel="noopener"
        className="toque inline-flex items-center gap-1 hover:text-llanta"
      >
        Hecho por <span className="font-bold">Innoverse</span>
      </a>
    </footer>
  );
}
