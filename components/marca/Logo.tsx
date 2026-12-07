import { marca } from "@/config/brand";

type Variante = "insignia" | "compacto" | "compactoMono" | "horizontal" | "horizontalMono";

// Proporciones (ancho / alto) de cada archivo en public/marca.
const proporcion: Record<Variante, number> = {
  insignia: 980 / 963,
  compacto: 1,
  compactoMono: 1,
  horizontal: 266.6 / 48,
  horizontalMono: 266.6 / 48,
};

type Props = {
  variante?: Variante;
  /** Alto en píxeles; el ancho se calcula con la proporción del archivo. */
  alto?: number;
  className?: string;
  /** Si el logo acompaña un texto que ya dice el nombre, se marca como decorativo. */
  decorativo?: boolean;
};

export function Logo({ variante = "horizontal", alto = 40, className, decorativo = false }: Props) {
  const ancho = Math.round(alto * proporcion[variante]);
  return (
    // Los SVG de marca son estáticos y livianos: se sirven tal cual, sin optimizador de imágenes.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={marca.logos[variante]}
      width={ancho}
      height={alto}
      alt={decorativo ? "" : marca.nombre}
      className={className}
      decoding="async"
    />
  );
}
