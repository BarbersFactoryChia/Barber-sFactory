/** Piezas de las pantallas del panel: título, cifras destacadas, secciones y estados vacíos. */

export function Titulo({ children, detalle, accion }: { children: React.ReactNode; detalle?: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-bold uppercase leading-none sm:text-4xl">{children}</h1>
        {detalle && <p className="mt-1 text-navaja">{detalle}</p>}
      </div>
      {accion}
    </div>
  );
}

/** Una cifra con su etiqueta. «grande» para la cifra principal de la pantalla. */
export function Dato({
  etiqueta,
  valor,
  detalle,
  grande = false,
  oscuro = false,
}: {
  etiqueta: string;
  valor: React.ReactNode;
  detalle?: React.ReactNode;
  grande?: boolean;
  oscuro?: boolean;
}) {
  return (
    <div className={`rounded-tarjeta px-4 py-3 ${oscuro ? "sobre-oscuro bg-llanta text-blanco" : "bg-blanco ring-1 ring-aro"}`}>
      <p className={`text-sm font-bold ${oscuro ? "text-aro" : "text-navaja"}`}>{etiqueta}</p>
      <p className={`cifras font-bold leading-tight ${grande ? "text-4xl sm:text-5xl" : "text-2xl"}`}>{valor}</p>
      {detalle && <p className={`mt-0.5 text-sm ${oscuro ? "text-aro" : "text-navaja"}`}>{detalle}</p>}
    </div>
  );
}

export function Seccion({
  titulo,
  accion,
  children,
  id,
}: {
  titulo: string;
  accion?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <h2 id={id} className="font-display text-xl font-bold uppercase leading-none">
          {titulo}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

/** Estado vacío: dice qué pasa y, si hay, qué hacer. */
export function Vacio({ children, accion }: { children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-tarjeta border-2 border-dashed border-aro px-4 py-6 text-center">
      <p className="text-navaja">{children}</p>
      {accion}
    </div>
  );
}

/** Etiqueta pequeña de estado (borrador, pagada, anulada…). */
export function Insignia({ children, tono = "neutro" }: { children: React.ReactNode; tono?: "neutro" | "oscuro" | "rojo" | "verde" | "aviso" }) {
  const estilo = {
    neutro: "bg-concreto text-llanta ring-1 ring-aro",
    oscuro: "bg-llanta text-blanco",
    rojo: "bg-blanco text-rojo-taller ring-1 ring-rojo-taller",
    verde: "bg-blanco text-correcto ring-1 ring-correcto",
    aviso: "bg-aviso-fondo text-aviso-texto",
  }[tono];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${estilo}`}>{children}</span>;
}
