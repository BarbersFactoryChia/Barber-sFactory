import Link from "next/link";
import { botonSecundario } from "./estilos";

type Props = { titulo: string; barberos: { id: string; nombre: string }[]; enlace: (barberoId: string) => string };

/** Para el dueño que no atiende: primero elige con qué barbero se trabaja. */
export function ElegirBarbero({ titulo, barberos, enlace }: Props) {
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-3xl font-bold uppercase leading-none">{titulo}</h1>
      <p className="font-bold">¿Con qué barbero?</p>
      <div className="grid gap-2">
        {barberos.map((b) => (
          <Link key={b.id} href={enlace(b.id)} className={`${botonSecundario} justify-start py-4 text-lg`}>
            {b.nombre}
          </Link>
        ))}
      </div>
    </div>
  );
}
