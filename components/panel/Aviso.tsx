/** Mensaje de error o advertencia. Con role="alert" el lector de pantalla lo lee al aparecer. */
export function Aviso({ children, tipo = "error" }: { children: React.ReactNode; tipo?: "error" | "aviso" | "correcto" }) {
  const estilo =
    tipo === "error"
      ? "bg-blanco text-rojo-taller ring-1 ring-rojo-taller"
      : tipo === "aviso"
        ? "bg-aviso-fondo text-aviso-texto"
        : "bg-blanco text-correcto ring-1 ring-correcto";
  return (
    <p role={tipo === "correcto" ? "status" : "alert"} className={`rounded-control px-4 py-3 font-bold ${estilo}`}>
      {children}
    </p>
  );
}
