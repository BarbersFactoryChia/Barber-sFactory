"use client";

import { useState, useSyncExternalStore } from "react";
import { marca } from "@/config/brand";
import { crearIcs } from "@/lib/reserva/ics";
import { nombreServicios, textoParaCompartir } from "@/lib/reserva/mensajes";
import type { ResumenCita } from "@/lib/reserva/tipos";

const sinSuscripcion = () => () => {};

const boton =
  "toque flex w-full items-center justify-center gap-2 rounded-control bg-blanco px-4 py-3 font-bold ring-1 ring-llanta hover:bg-concreto";

/**
 * Guardar la cita: archivo de calendario, mensaje de WhatsApp con el enlace y copiar el enlace.
 * `enlace` es la ruta (/cita/…); la dirección completa se arma con el dominio de la página.
 */
export function AccionesCita({ cita, enlace }: { cita: ResumenCita; enlace: string }) {
  // El dominio solo se conoce en el navegador; en el servidor se muestra la ruta.
  const origen = useSyncExternalStore(sinSuscripcion, () => window.location.origin, () => "");
  const url = origen ? new URL(enlace, origen).toString() : enlace;
  const [copiado, setCopiado] = useState(false);

  function descargarCalendario() {
    const ics = crearIcs({
      uid: `${cita.inicio}-${cita.barbero.slug}@barbers-factory`,
      inicio: new Date(cita.inicio),
      fin: new Date(cita.fin),
      titulo: `${nombreServicios(cita.servicios.map((s) => s.nombre))} en ${marca.nombre}`,
      lugar: `${marca.direccion}, ${marca.ciudad}`,
      descripcion: `Con ${cita.barbero.nombre}.\nPara cancelar o cambiar: ${url}`,
      url,
    });
    const archivo = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(archivo);
    a.download = "cita-barbers-factory.ics";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={descargarCalendario} className={boton}>
        Agregar a mi calendario
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(textoParaCompartir(cita, url))}`}
        target="_blank"
        rel="noopener noreferrer"
        className={boton}
      >
        Guardar en WhatsApp
      </a>
      <div className="rounded-control bg-blanco p-3 ring-1 ring-aro">
        <p className="text-sm font-bold">Enlace para cancelar o cambiar</p>
        <p className="cifras mt-1 break-all text-sm text-navaja">{url}</p>
        <button type="button" onClick={copiar} className="toque mt-2 font-bold underline underline-offset-4">
          {copiado ? "Copiado" : "Copiar enlace"}
        </button>
        <span className="sr-only" aria-live="polite">
          {copiado ? "Enlace copiado" : ""}
        </span>
      </div>
    </div>
  );
}
