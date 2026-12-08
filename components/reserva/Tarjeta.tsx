import { formatearPesos } from "@/lib/dinero";
import { nombreServicios, textoCuando, textoMinutos } from "@/lib/reserva/mensajes";
import type { ResumenCita } from "@/lib/reserva/tipos";
import { marca } from "@/config/brand";
import { HoraGrande } from "./Pastillas";

/**
 * La ficha del turno: cuándo y con quién en grande sobre negro, la franja de chevrones como corte
 * y debajo qué, cuánto y dónde. No muestra datos del cliente.
 */
export function TarjetaCita({ cita, tachada = false }: { cita: ResumenCita; tachada?: boolean }) {
  const dia = textoCuando(cita.inicio).split(" · ")[0];
  return (
    <div className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
      <div className={"bg-llanta px-5 pt-4 pb-5 text-blanco" + (tachada ? " line-through decoration-2" : "")}>
        <p className="text-sm text-aro first-letter:uppercase">{dia}</p>
        <p className="mt-1 text-5xl leading-none">
          {/* La raya del tachado no entra sola en la hora (es un bloque aparte): se le pone a cada parte. */}
          <HoraGrande inicio={cita.inicio} className={tachada ? "[&>span]:line-through" : undefined} />
        </p>
        <p className="mt-4 font-display text-3xl leading-none font-extrabold uppercase">{cita.barbero.nombre}</p>
      </div>
      <div className="banda-llanta" aria-hidden="true" />
      <dl className="divide-y divide-concreto px-5">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-sm text-navaja">Servicio</dt>
          <dd className="text-right">
            {nombreServicios(cita.servicios.map((s) => s.nombre))}
            <span className="block text-sm text-navaja">{textoMinutos(cita.duracionMin)}</span>
          </dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-sm text-navaja">Total</dt>
          <dd className="cifras text-lg font-bold">{formatearPesos(cita.total)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-sm text-navaja">Dónde</dt>
          <dd className="text-right">
            {marca.direccion}, {marca.ciudad.split(",")[0]}
          </dd>
        </div>
      </dl>
    </div>
  );
}
