"use client";

import { useState, useTransition } from "react";
import { ocultarPuntaje } from "@/app/panel/acciones";
import { diaDe, mesCorto } from "@/lib/panel/formato";
import type { PantallaConcurso, PuntajeConcurso } from "@/lib/panel/tipos";
import { Aviso } from "./Aviso";
import { botonSecundario } from "./estilos";
import { Insignia, Seccion, Vacio } from "./Piezas";

/**
 * El concurso del juego de la página principal: el ranking del corte del mes. El premio es un
 * corte gratis para el primero al cerrar el mes, que se entrega a quien muestre el código de
 * reclamo de ese puntaje (el apodo es público; el código, no). Aquí se oculta un apodo que no debe
 * salir en público y se ven los primeros del mes pasado para entregar el premio.
 */
export function ConcursoJuego({ datos }: { datos: PantallaConcurso }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const anterior = datos.anterior.puntajes;

  function cambiar(id: string, oculto: boolean) {
    setError(null);
    iniciar(async () => {
      const r = await ocultarPuntaje({ id, oculto });
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <Seccion titulo={`Concurso del juego · ${mesCorto(datos.mes.slice(0, 7))}`} id="crecer-concurso">
      <p className="text-navaja">Premio: un corte gratis para el primero del ranking al cerrar el mes, con su código de reclamo.</p>
      {anterior.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-lg font-bold uppercase leading-none">Ganador de {mesCorto(datos.anterior.mes.slice(0, 7))}</h3>
          <ol className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
            {anterior.map((p, i) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="cifras w-5 font-bold">{i + 1}</span>
                <Datos p={p} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {error && <Aviso>{error}</Aviso>}
      {datos.puntajes.length === 0 ? (
        <Vacio>Nadie ha jugado el corte de este mes.</Vacio>
      ) : (
        <ol className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {datos.puntajes.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${p.oculto ? "bg-concreto/60" : ""}`}>
              <Datos p={p} />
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

function Datos({ p }: { p: PuntajeConcurso }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`block truncate font-bold ${p.oculto ? "text-navaja line-through" : ""}`}>{p.apodo}</span>
      <span className="text-sm text-navaja">
        <span className="cifras">{p.puntaje}</span> puntos · {p.estrellas} {p.estrellas === 1 ? "estrella" : "estrellas"} · {diaDe(p.creadoEn)} · código{" "}
        <span className="cifras font-bold tracking-widest text-llanta">{p.codigo}</span>
      </span>
    </span>
  );
}
