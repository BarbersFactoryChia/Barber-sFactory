/**
 * Gráficos del panel, en HTML y CSS (sin librerías: el paquete del servidor debe quedar pequeño).
 * Una sola serie en negro llanta; el rojo solo marca el dato que importa (el mejor día, la hora pico).
 * Cada gráfico tiene su tabla al lado («Ver en tabla»), así ningún valor depende del puntero.
 */
import { formatearPesos } from "@/lib/dinero";
import { compacto, topeLimpio } from "@/lib/panel/formato";

export type Punto = { etiqueta: string; valor: number; detalle?: string };
type Formato = "pesos" | "numero";

function texto(valor: number, formato: Formato): string {
  return formato === "pesos" ? formatearPesos(valor) : valor.toLocaleString("es-CO");
}


/**
 * Columnas de una serie: crecen desde la base, máximo 24 px de ancho, punta redondeada.
 * «destacar» pinta de rojo la columna más alta y le pone su valor encima.
 */
export function Columnas({
  titulo,
  puntos,
  formato = "pesos",
  destacar = false,
  cadaEtiqueta = 1,
}: {
  titulo: string;
  puntos: Punto[];
  formato?: Formato;
  destacar?: boolean;
  cadaEtiqueta?: number;
}) {
  const maximo = Math.max(0, ...puntos.map((p) => p.valor));
  const tope = topeLimpio(maximo);
  const iMax = destacar && maximo > 0 ? puntos.findIndex((p) => p.valor === maximo) : -1;
  const resumen =
    maximo > 0
      ? `${titulo}. El más alto: ${puntos.find((p) => p.valor === maximo)!.etiqueta}, ${texto(maximo, formato)}.`
      : `${titulo}. Sin datos en el periodo.`;

  return (
    <figure className="space-y-2">
      <div role="img" aria-label={resumen} className="relative pl-14">
        {/* Rejilla: líneas finas y sólidas en la base, la mitad y el tope. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 right-0 h-40">
          {[1, 0.5, 0].map((f) => (
            <div key={f} className="absolute right-0 left-0 flex items-center" style={{ top: `${(1 - f) * 100}%` }}>
              <span className="cifras w-13 -translate-y-1/2 pr-2 text-right text-[11px] whitespace-nowrap text-navaja">{compacto(tope * f, "numero")}</span>
              <span className={`h-px flex-1 -translate-y-1/2 ${f === 0 ? "bg-aro" : "bg-concreto"}`} />
            </div>
          ))}
        </div>
        <div className="relative flex h-40 items-end">
          {puntos.map((p, i) => {
            const alto = tope > 0 ? (p.valor / tope) * 100 : 0;
            return (
              <div key={i} className="group relative flex h-full flex-1 items-end justify-center px-px">
                {i === iMax && (
                  <span className="cifras absolute z-[1] -translate-y-1 text-[11px] font-bold whitespace-nowrap" style={{ bottom: `${alto}%` }}>
                    {compacto(p.valor, "numero")}
                  </span>
                )}
                <div
                  className={`w-full max-w-6 rounded-t-[4px] group-hover:opacity-80 ${i === iMax ? "bg-rojo-taller" : "bg-llanta"}`}
                  style={{ height: `${alto}%`, minHeight: p.valor > 0 ? 2 : 0 }}
                />
                <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden -translate-y-1 rounded-control bg-llanta px-2 py-1 text-xs whitespace-nowrap text-blanco shadow group-hover:block">
                  <span className="cifras block font-bold">{texto(p.valor, formato)}</span>
                  <span className="text-aro">{p.detalle ?? p.etiqueta}</span>
                </span>
              </div>
            );
          })}
        </div>
        <div aria-hidden="true" className="flex pt-1">
          {puntos.map((p, i) => (
            <span key={i} className="flex-1 truncate text-center text-[11px] text-navaja">
              {i % cadaEtiqueta === 0 || i === puntos.length - 1 ? p.etiqueta : ""}
            </span>
          ))}
        </div>
      </div>
      <Tabla titulo={titulo} puntos={puntos} formato={formato} />
    </figure>
  );
}

/** Barras horizontales ordenadas (la más grande arriba), con nombre y cifra en cada fila. */
export function Barras({
  titulo,
  puntos,
  formato = "pesos",
  porcentaje = false,
}: {
  titulo: string;
  puntos: Punto[];
  formato?: Formato;
  porcentaje?: boolean;
}) {
  const maximo = Math.max(1, ...puntos.map((p) => p.valor));
  const total = puntos.reduce((t, p) => t + p.valor, 0);
  return (
    <figure className="space-y-2">
      <ul aria-label={titulo} className="space-y-2.5">
        {puntos.map((p, i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[10rem_1fr_auto]">
            <span className="min-w-0 truncate font-bold sm:col-start-1">
              {p.etiqueta}
              {p.detalle && <span className="block truncate text-xs font-normal text-navaja">{p.detalle}</span>}
            </span>
            <span className="cifras text-right sm:col-start-3">
              {texto(p.valor, formato)}
              {porcentaje && total > 0 && <span className="ml-1 text-xs text-navaja">{Math.round((p.valor / total) * 100)} %</span>}
            </span>
            <span aria-hidden="true" className="col-span-2 h-2.5 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <span className="block h-full rounded-r-[4px] bg-llanta" style={{ width: `${(p.valor / maximo) * 100}%`, minWidth: p.valor > 0 ? 2 : 0 }} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** La tabla de un gráfico: los mismos valores sin depender de la vista ni del puntero. */
export function Tabla({ titulo, puntos, formato = "pesos" }: { titulo: string; puntos: Punto[]; formato?: Formato }) {
  return (
    <details className="text-sm">
      <summary className="toque inline-flex cursor-pointer items-center font-bold text-navaja hover:text-llanta">Ver en tabla</summary>
      <table className="cifras mt-1 w-full">
        <caption className="sr-only">{titulo}</caption>
        <tbody className="divide-y divide-concreto">
          {puntos.map((p, i) => (
            <tr key={i}>
              <th scope="row" className="py-1 pr-3 text-left font-ui font-normal">
                {p.detalle ?? p.etiqueta}
              </th>
              <td className="py-1 text-right">{texto(p.valor, formato)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
