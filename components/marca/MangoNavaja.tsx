/**
 * Elemento firma: el mango de la navaja del logo. Sus marcas indican los pasos de un flujo
 * (la reserva tiene 5). Las marcas completadas van en negro, la actual en rojo y las pendientes en gris.
 */
type Props = {
  pasos: readonly string[];
  /** Índice del paso actual, desde 0. */
  actual: number;
};

export function MangoNavaja({ pasos, actual }: Props) {
  const total = pasos.length;
  return (
    <nav aria-label="Pasos de la reserva" className="w-full">
      <ol className="flex items-center gap-[5px]">
        {pasos.map((paso, i) => {
          const estado = i < actual ? "hecho" : i === actual ? "actual" : "pendiente";
          return (
            <li key={paso} className="flex-1" aria-current={estado === "actual" ? "step" : undefined}>
              <span
                aria-hidden="true"
                className={
                  "block h-3.5 rounded-[2px] " +
                  (estado === "hecho" ? "bg-llanta" : estado === "actual" ? "bg-rojo" : "bg-aro")
                }
              />
              <span className="sr-only">
                Paso {i + 1} de {total}: {paso}
                {estado === "hecho" ? " (listo)" : estado === "actual" ? " (actual)" : ""}
              </span>
            </li>
          );
        })}
        <li aria-hidden="true" className="w-12 shrink-0">
          <svg viewBox="0 0 64 14" className="block h-3.5 w-full" preserveAspectRatio="none">
            <path d="M0 1 L64 6 L0 13 Z" className="fill-aro" />
          </svg>
        </li>
      </ol>
      <p className="cifras mt-1.5 text-xs text-navaja" aria-hidden="true">
        {actual + 1}/{total} · {pasos[actual]}
      </p>
    </nav>
  );
}
