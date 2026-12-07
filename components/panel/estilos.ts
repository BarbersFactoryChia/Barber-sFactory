/** Clases compartidas por las pantallas del panel (botones y campos del mostrador). */

export const botonPrincipal =
  "toque inline-flex items-center justify-center gap-2 rounded-control bg-llanta px-5 py-3 font-bold text-blanco hover:bg-asfalto disabled:bg-concreto disabled:text-navaja disabled:ring-1 disabled:ring-aro";

export const botonSecundario =
  "toque inline-flex items-center justify-center gap-2 rounded-control bg-blanco px-4 py-2 font-bold ring-1 ring-aro hover:ring-llanta disabled:text-navaja disabled:hover:ring-aro";

export const botonPeligro =
  "toque inline-flex items-center justify-center gap-2 rounded-control bg-blanco px-4 py-2 font-bold text-rojo-taller ring-1 ring-aro hover:ring-rojo-taller";

/** Botón que se marca al elegirlo (servicios, medios de pago, propina). */
export function botonOpcion(activo: boolean): string {
  return (
    "toque inline-flex items-center justify-center gap-2 rounded-control px-3 py-2 " +
    (activo ? "bg-llanta text-blanco" : "bg-blanco ring-1 ring-aro hover:ring-llanta")
  );
}

export const campo =
  "toque w-full rounded-control bg-blanco px-3 py-2 text-lg ring-1 ring-aro focus:ring-2 focus:ring-llanta aria-invalid:ring-2 aria-invalid:ring-rojo-taller";

export const etiqueta = "mb-1 block text-sm font-bold";
