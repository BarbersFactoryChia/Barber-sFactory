"use client";

import { useState, useSyncExternalStore } from "react";
import { marca } from "@/config/brand";
import { crearIcs } from "@/lib/reserva/ics";
import { nombreServicios, textoParaCompartir } from "@/lib/reserva/mensajes";
import type { ResumenCita } from "@/lib/reserva/tipos";
import { botonSecundario, enlaceTexto } from "./estilos";

const sinSuscripcion = () => () => {};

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
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={descargarCalendario} className={botonSecundario}>
          Agregar a mi calendario
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(textoParaCompartir(cita, url))}`}
          target="_blank"
          rel="noopener noreferrer"
          className={botonSecundario}
        >
          Guardar en WhatsApp
        </a>
      </div>
      <div className="border-t-2 border-llanta pt-3">
        <p className="font-bold">Enlace para cancelar o cambiar</p>
        <p className="cifras mt-1 text-sm break-all text-navaja">{url}</p>
        <button type="button" onClick={copiar} className={"toque " + enlaceTexto}>
          {copiado ? "Copiado" : "Copiar enlace"}
        </button>
        <span className="sr-only" aria-live="polite">
          {copiado ? "Enlace copiado" : ""}
        </span>
      </div>
    </div>
  );
}
