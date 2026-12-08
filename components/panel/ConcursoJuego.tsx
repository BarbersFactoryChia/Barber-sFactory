"use client";

import { useId, useState, useTransition } from "react";
import { configurarConcurso, ocultarPuntaje } from "@/app/panel/acciones";
import { diaDe, mesCorto } from "@/lib/panel/formato";
import type { PantallaConcurso } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonSecundario, campo, etiqueta } from "./estilos";
import { Insignia, Seccion, Vacio } from "./Piezas";

/**
 * El concurso del juego de la página principal: el premio del mes y los puntajes, con la opción
 * de ocultar un apodo que no debe salir en público. El premio se entrega a mano al cerrar el mes, a
 * quien muestre el código de reclamo de ese puntaje (el apodo es público; el código, no).
 */
export function ConcursoJuego({ datos }: { datos: PantallaConcurso }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function cambiar(id: string, oculto: boolean) {
    setError(null);
    iniciar(async () => {
      const r = await ocultarPuntaje({ id, oculto });
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <Seccion titulo={`Concurso del juego · ${mesCorto(datos.mes.slice(0, 7))}`} id="crecer-concurso">
      <Premio premio={datos.premio} />
      {error && <Aviso>{error}</Aviso>}
      {datos.puntajes.length === 0 ? (
        <Vacio>Nadie ha jugado este mes.</Vacio>
      ) : (
        <ol className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {datos.puntajes.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${p.oculto ? "bg-concreto/60" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-bold ${p.oculto ? "text-navaja line-through" : ""}`}>{p.apodo}</span>
                <span className="text-sm text-navaja">
                  <span className="cifras">{p.puntaje}</span> puntos · {p.estrellas} {p.estrellas === 1 ? "estrella" : "estrellas"} · {diaDe(p.creadoEn)} · código{" "}
                  <span className="cifras font-bold tracking-widest text-llanta">{p.codigo}</span>
                </span>
              </span>
              {p.oculto && <Insignia>Oculto</Insignia>}
              <button type="button" disabled={pendiente} onClick={() => cambiar(p.id, !p.oculto)} className={botonSecundario}>
                {p.oculto ? "Mostrar" : "Ocultar"}
              </button>
            </li>
          ))}
        </ol>
      )}
    </Seccion>
  );
}

function Premio({ premio }: { premio: string | null }) {
  const id = useId();
  const [valor, setValor] = useState(premio ?? "");
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const limpio = valor.trim();
    if (limpio.length > 0 && limpio.length < 3) return setEstado({ ok: false, texto: "Escribe el premio." });
    iniciar(async () => {
      const r = await configurarConcurso({ premio: limpio.length > 0 ? limpio : null });
      setEstado(r.ok ? { ok: true, texto: limpio.length > 0 ? "Guardado." : "Guardado. El ranking queda sin premio." } : { ok: false, texto: r.error });
    });
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
      <div>
        <label htmlFor={`${id}-premio`} className={etiqueta}>
          Premio del mes
        </label>
        <input id={`${id}-premio`} value={valor} onChange={(e) => setValor(e.target.value)} maxLength={120} className={campo} />
      </div>
      {estado && <Aviso tipo={estado.ok ? "correcto" : "error"}>{estado.texto}</Aviso>}
      <button type="submit" disabled={pendiente} className={botonSecundario}>
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
