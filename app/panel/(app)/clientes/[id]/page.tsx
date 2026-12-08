import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Aviso } from "@/components/panel/Aviso";
import { FichaCliente } from "@/components/panel/FichaCliente";
import { uuidOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { EstadoFidelidad, RespuestaFicha } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const id = uuidOnull((await params).id);
  if (!id) notFound();
  const [r, fidelidad] = await Promise.all([
    datosPagina<RespuestaFicha>("panel_cliente", { id }),
    datosPagina<EstadoFidelidad>("panel_fidelidad", { clienteId: id }),
  ]);
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  if ("fusionadoEn" in r.datos) redirect(`/panel/clientes/${r.datos.fusionadoEn}`);
  return <FichaCliente key={id} ficha={r.datos} fidelidad={fidelidad.ok ? fidelidad.datos : { activa: false }} />;
}
