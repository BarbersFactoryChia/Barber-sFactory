/**
 * Lo que intercambian la portada (/) y el servidor: horario del local, premio y ranking del mes del
 * concurso «Modo barbero». Nada de esto trae datos de clientes: en el ranking solo hay apodos.
 */

/** Día de la semana como en la base: 0 = domingo. Horas en 24 h, «HH:MM». */
export type DiaHorario = { dia: number; abre: string; cierra: string };
export type PuestoRanking = { apodo: string; puntaje: number; estrellas: number };

export type Portada = {
  ok: true;
  hoy: string;
  /** Primer día del mes del concurso, «YYYY-MM-01». */
  mes: string;
  premio: string | null;
  horario: DiaHorario[];
  ranking: PuestoRanking[];
};
export type RespuestaPortada = Portada | { ok: false; error: "sin_conexion" };

export type ErrorConcurso =
  | "datos_invalidos"
  | "apodo_no_permitido"
  | "partida_vencida"
  | "partida_usada"
  | "demasiados_intentos"
  | "sin_conexion";

export type RespuestaPuntaje = { ok: true; posicion: number | null; codigo: string } | { ok: false; error: ErrorConcurso };
