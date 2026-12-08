"use client";

import { useCallback, useRef, useState } from "react";
import type { EntradaTablero } from "@/lib/reserva/entradas";
import type { FalloReserva, RespuestaTablero, Tablero } from "@/lib/reserva/tipos";

async function pedirTablero(cuerpo: EntradaTablero): Promise<RespuestaTablero> {
  try {
    const r = await fetch("/api/reserva/tablero", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      cache: "no-store",
    });
    return (await r.json()) as RespuestaTablero;
  } catch {
    return { ok: false, error: "sin_conexion" };
  }
}

function soloTablero(r: RespuestaTablero): Tablero | null {
  return r.ok ? { fecha: r.fecha, dias: r.dias, barberos: r.barberos } : null;
}

/**
 * El tablero de horas libres. El primero llega armado desde el servidor (la página abre con las
 * horas ya puestas); los demás días se piden al tocarlos. Solo cuenta la última respuesta.
 */
export function useTablero(inicial: RespuestaTablero) {
  const [tablero, setTablero] = useState<Tablero | null>(() => soloTablero(inicial));
  const [fallo, setFallo] = useState<FalloReserva | null>(inicial.ok ? null : inicial);
  const [cargando, setCargando] = useState(false);
  const turno = useRef(0);

  const pedir = useCallback(async (cuerpo: EntradaTablero): Promise<RespuestaTablero | null> => {
    const n = ++turno.current;
    setCargando(true);
    setFallo(null);
    const r = await pedirTablero(cuerpo);
    if (n !== turno.current) return null;
    setCargando(false);
    if (r.ok) setTablero(soloTablero(r));
    else setFallo(r);
    return r;
  }, []);

  return { tablero, cargando, fallo, pedir };
}
