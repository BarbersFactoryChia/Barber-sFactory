"use client";

import { useCallback, useRef, useState } from "react";
import type { EntradaHoras } from "@/lib/reserva/entradas";
import type { Disponibilidad, FalloReserva, RespuestaHoras } from "@/lib/reserva/tipos";

async function pedirHoras(cuerpo: EntradaHoras): Promise<RespuestaHoras> {
  try {
    const r = await fetch("/api/reserva/horas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      cache: "no-store",
    });
    return (await r.json()) as RespuestaHoras;
  } catch {
    return { ok: false, error: "sin_conexion" };
  }
}

/**
 * Horas libres pedidas al servidor. Si se piden varios días seguidos, solo cuenta la última
 * respuesta (las anteriores pueden llegar tarde y en desorden).
 */
export function useHorasLibres() {
  const [disponibilidad, setDisponibilidad] = useState<Disponibilidad | null>(null);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState<FalloReserva | null>(null);
  const turno = useRef(0);

  const pedir = useCallback(async (cuerpo: EntradaHoras): Promise<RespuestaHoras | null> => {
    const n = ++turno.current;
    setCargando(true);
    setFallo(null);
    const r = await pedirHoras(cuerpo);
    if (n !== turno.current) return null;
    setCargando(false);
    if (r.ok) {
      const { fecha, dias, horas } = r;
      setDisponibilidad({ fecha, dias, horas });
    } else {
      setFallo(r);
    }
    return r;
  }, []);

  return { disponibilidad, setDisponibilidad, cargando, fallo, pedir };
}
