"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { cambiarActivo, crearUsuario, restablecerContrasena } from "@/app/panel/acciones";
import type { Equipo, UsuarioEquipo } from "@/lib/panel/tipos";
import { esUsuarioValido } from "@/lib/panel/usuario";
import { Aviso } from "./Aviso";
import { botonOpcion, botonPeligro, botonPrincipal, botonSecundario, campo, etiqueta } from "./estilos";

type Entrega = { usuario: string; contrasena: string };

/** Usuarios del panel: crear, dar una contraseña temporal nueva, activar y desactivar. */
export function GestionEquipo({ equipo }: { equipo: Equipo }) {
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [creando, setCreando] = useState(false);

  return (
    <div className="space-y-4">
      {entrega && <EntregaContrasena key={entrega.contrasena} entrega={entrega}alCerrar={() => setEntrega(null)} />}
      <ul className="space-y-2">
        {equipo.usuarios.map((u) => (
          <FilaUsuario key={u.id} u={u} alEntregar={setEntrega} />
        ))}
      </ul>
      {creando ? (
        <NuevoUsuario
          barberosSinUsuario={equipo.barberosSinUsuario}
          alCrear={(e) => {
            setEntrega(e);
            setCreando(false);
          }}
          alCancelar={() => setCreando(false)}
        />
      ) : (
        <button type="button" onClick={() => setCreando(true)} className={`${botonPrincipal} w-full`}>
          Nuevo usuario
        </button>
      )}
    </div>
  );
}

function EntregaContrasena({ entrega, alCerrar }: { entrega: Entrega; alCerrar: () => void }) {
  const [copiada, setCopiada] = useState<boolean | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  // Aparece arriba de la lista: se lleva la vista hasta aquí para que no pase desapercibida.
  useEffect(() => {
    caja.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div ref={caja} role="status" className="space-y-3 rounded-tarjeta bg-llanta p-4 text-blanco sobre-oscuro">
      <p className="font-bold">Entrégale estos datos. La contraseña no se vuelve a mostrar.</p>
      <dl className="cifras grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg">
        <dt className="text-aro">Usuario</dt>
        <dd className="font-bold">{entrega.usuario}</dd>
        <dt className="text-aro">Contraseña</dt>
        <dd className="font-bold tracking-wider">{entrega.contrasena}</dd>
      </dl>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`Usuario: ${entrega.usuario}\nContraseña temporal: ${entrega.contrasena}`);
              setCopiada(true);
            } catch {
              setCopiada(false);
            }
          }}
          className="toque flex-1 rounded-control bg-blanco px-4 font-bold text-llanta"
        >
          {copiada === null ? "Copiar" : copiada ? "Copiado" : "No se pudo copiar"}
        </button>
        <button type="button" onClick={alCerrar} className="toque rounded-control px-4 font-bold ring-1 ring-aro">
          Listo
        </button>
      </div>
    </div>
  );
}

function FilaUsuario({ u, alEntregar }: { u: UsuarioEquipo; alEntregar: (e: Entrega) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<"restablecer" | "desactivar" | null>(null);
  const [pendiente, iniciar] = useTransition();
  const roles = [u.dueno ? "Dueño" : null, u.barbero ? `Barbero (${u.barbero.nombre})` : null].filter(Boolean).join(" · ");

  function hacer(accion: "restablecer" | "desactivar" | "activar") {
    setError(null);
    iniciar(async () => {
      if (accion === "restablecer") {
        const r = await restablecerContrasena(u.id);
        if (r.ok) alEntregar(r.datos);
        else setError(r.error);
      } else {
        const r = await cambiarActivo(u.id, accion === "activar");
        if (!r.ok) setError(r.error);
      }
      setConfirmar(null);
    });
  }

  return (
    <li className={`space-y-2 rounded-tarjeta p-4 ring-1 ring-aro ${u.activo ? "bg-blanco" : "bg-concreto text-navaja"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <span className="font-bold">{u.nombre}</span>
          {u.soyYo && <span className="text-navaja"> (tú)</span>}
          <span className="cifras block text-sm text-navaja">{u.usuario}</span>
        </p>
        <p className="text-sm">
          {!u.activo ? "Inactivo" : u.debeCambiarContrasena ? "Contraseña temporal" : "Activo"}
        </p>
      </div>
      <p className="text-sm">{roles}</p>
      {error && <Aviso>{error}</Aviso>}
      {!u.soyYo &&
        (confirmar ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full font-bold">
              {confirmar === "restablecer"
                ? `¿Dar una contraseña temporal nueva a ${u.nombre}? La actual deja de servir.`
                : `¿Desactivar a ${u.nombre}? No podrá entrar al panel.`}
            </p>
            <button type="button" onClick={() => setConfirmar(null)} className={botonSecundario}>
              No
            </button>
            <button
              type="button"
              disabled={pendiente}
              onClick={() => hacer(confirmar)}
              className={confirmar === "desactivar" ? botonPeligro : botonPrincipal}
            >
              Sí, {confirmar === "restablecer" ? "dar contraseña nueva" : "desactivar"}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {u.activo && (
              <button type="button" onClick={() => setConfirmar("restablecer")} className={botonSecundario}>
                Contraseña nueva
              </button>
            )}
            {u.activo ? (
              <button type="button" onClick={() => setConfirmar("desactivar")} className={botonPeligro}>
                Desactivar
              </button>
            ) : (
              <button type="button" disabled={pendiente} onClick={() => hacer("activar")} className={botonSecundario}>
                Activar
              </button>
            )}
          </div>
        ))}
    </li>
  );
}

type PropsNuevo = {
  barberosSinUsuario: { id: string; nombre: string }[];
  alCrear: (e: Entrega) => void;
  alCancelar: () => void;
};

function NuevoUsuario({ barberosSinUsuario, alCrear, alCancelar }: PropsNuevo) {
  const id = useId();
  const [dueno, setDueno] = useState(false);
  // Barbero que ya existe, uno nuevo o ninguno.
  const [barbero, setBarbero] = useState<string | "nuevo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const nombre = String(d.get("nombre") ?? "").trim();
    const usuario = String(d.get("usuario") ?? "").trim().toLowerCase();
    if (nombre.length < 2) return setError("Escribe el nombre de la persona.");
    if (!esUsuarioValido(usuario)) return setError("El usuario debe tener de 3 a 30 letras sin tildes, números, punto o guion.");
    if (!dueno && barbero === null) return setError("Elige al menos un rol: dueño o barbero.");
    setError(null);
    iniciar(async () => {
      const r = await crearUsuario({
        nombre,
        usuario,
        dueno,
        barbero: barbero === null ? null : barbero === "nuevo" ? { nuevo: true } : { id: barbero },
      });
      if (r.ok) alCrear(r.datos);
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4 rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
      <h2 className="font-display text-2xl font-bold uppercase leading-none">Nuevo usuario</h2>
      <div>
        <label htmlFor={`${id}-nombre`} className={etiqueta}>
          Nombre
        </label>
        <input id={`${id}-nombre`} name="nombre" autoComplete="off" maxLength={80} className={campo} />
      </div>
      <div>
        <label htmlFor={`${id}-usuario`} className={etiqueta}>
          Usuario
        </label>
        <input
          id={`${id}-usuario`}
          name="usuario"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={30}
          className={campo}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className={etiqueta}>Rol</legend>
        <label className="toque flex items-center gap-3">
          <input type="checkbox" checked={dueno} onChange={(e) => setDueno(e.target.checked)} className="size-5 accent-llanta" />
          Dueño
        </label>
        <div role="group" aria-label="Barbero" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={barbero === null} onClick={() => setBarbero(null)} className={botonOpcion(barbero === null)}>
            No es barbero
          </button>
          {barberosSinUsuario.map((b) => (
            <button key={b.id} type="button" aria-pressed={barbero === b.id} onClick={() => setBarbero(b.id)} className={botonOpcion(barbero === b.id)}>
              {b.nombre}
            </button>
          ))}
          <button type="button" aria-pressed={barbero === "nuevo"} onClick={() => setBarbero("nuevo")} className={botonOpcion(barbero === "nuevo")}>
            Barbero nuevo
          </button>
        </div>
      </fieldset>
      {error && <Aviso>{error}</Aviso>}
      <div className="flex gap-2">
        <button type="button" onClick={alCancelar} className={botonSecundario}>
          Cancelar
        </button>
        <button type="submit" disabled={pendiente} className={`${botonPrincipal} flex-1`}>
          {pendiente ? "Creando…" : "Crear usuario"}
        </button>
      </div>
    </form>
  );
}
