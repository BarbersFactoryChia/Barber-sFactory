/**
 * Lo que intercambian la portada (/) y el servidor: horario del local, ranking del corte del mes del
 * concurso «Modo barbero» y el ganador del mes pasado. Nada de esto trae datos de clientes: en el
 * ranking solo hay apodos.
 */

/** Día de la semana como en la base: 0 = domingo. Horas en 24 h, «HH:MM». */
export type DiaHorario = { dia: number; abre: string; cierra: string };
export type PuestoRanking = { apodo: string; puntaje: number; estrellas: number };
/** El primero del ranking del mes pasado (el que gana el corte gratis). */
export type Ganador = { mes: string; apodo: string; puntaje: number };

export type Portada = {
  ok: true;
  hoy: string;
  /** Primer día del mes del concurso, «YYYY-MM-01». */
  mes: string;
  horario: DiaHorario[];
  ranking: PuestoRanking[];
  ganador: Ganador | null;
};
export type RespuestaPortada = Portada | { ok: false; error: "sin_conexion" };

export type ErrorConcurso =
  | "datos_invalidos"
  | "apodo_no_permitido"
  | "partida_invalida"
  | "partida_vencida"
  | "corte_cambiado"
  | "partida_usada"
  | "demasiados_intentos"
  | "sin_conexion";

/** El puntaje lo saca el servidor repitiendo la jugada; es el que queda en el ranking. */
export type RespuestaPuntaje = { ok: true; posicion: number | null; codigo: string; puntaje: number } | { ok: false; error: ErrorConcurso };
