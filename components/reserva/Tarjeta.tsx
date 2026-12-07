import { formatearPesos } from "@/lib/dinero";
import { nombreServicios, textoCuando, textoMinutos } from "@/lib/reserva/mensajes";
import type { ResumenCita } from "@/lib/reserva/tipos";
import { marca } from "@/config/brand";

/** Resumen de una cita: cuándo, con quién, qué y cuánto. No muestra datos del cliente. */
export function TarjetaCita({ cita, tachada = false }: { cita: ResumenCita; tachada?: boolean }) {
  const [dia, hora] = textoCuando(cita.inicio).split(" · ");
  return (
    <div className="overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
      <div className={"bg-llanta px-4 py-3 text-blanco" + (tachada ? " line-through decoration-2" : "")}>
        <p className="text-sm first-letter:uppercase">{dia}</p>
        <p className="cifras text-3xl font-bold">{hora}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 py-3">
        <dt className="text-sm text-navaja">Barbero</dt>
        <dd className="font-bold">{cita.barbero.nombre}</dd>
        <dt className="text-sm text-navaja">Servicio</dt>
        <dd>
          {nombreServicios(cita.servicios.map((s) => s.nombre))}
          <span className="cifras text-sm text-navaja"> · {textoMinutos(cita.duracionMin)}</span>
        </dd>
        <dt className="text-sm text-navaja">Total</dt>
        <dd className="cifras font-bold">{formatearPesos(cita.total)}</dd>
        <dt className="text-sm text-navaja">Dónde</dt>
        <dd>
          {marca.direccion}, {marca.ciudad.split(",")[0]}
        </dd>
      </dl>
    </div>
  );
}
