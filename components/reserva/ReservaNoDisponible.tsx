import { tituloPaso } from "./estilos";

/** Cuando no se pudo cargar la reserva (sin conexión con la base o reserva sin configurar). */
export function ReservaNoDisponible() {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pt-10">
      <h1 className={tituloPaso}>La reserva en línea no está disponible</h1>
      <p>Vuelve a intentarlo en unos minutos.</p>
    </div>
  );
}
