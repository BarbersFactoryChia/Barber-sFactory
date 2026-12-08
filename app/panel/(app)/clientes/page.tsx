import type { Metadata } from "next";
import Link from "next/link";
import { Aviso } from "@/components/panel/Aviso";
import { botonOpcion, botonPrincipal, botonSecundario, campo } from "@/components/panel/estilos";
import { Titulo, Vacio } from "@/components/panel/Piezas";
import { haceDias, diasEntre } from "@/lib/panel/formato";
import { datosPagina, exigirUsuario } from "@/lib/panel/servidor";
import type { ListaClientes } from "@/lib/panel/tipos";
import { formatearTelefono } from "@/lib/telefono";
import { fechaNegocio } from "@/lib/tiempo";

export const metadata: Metadata = { title: "Clientes" };

const ORDENES = [
  { valor: "recientes", nombre: "Recientes" },
  { valor: "visitas", nombre: "Más visitas" },
  { valor: "nombre", nombre: "Nombre" },
] as const;

type Props = { searchParams: Promise<{ q?: string; orden?: string; pagina?: string }> };

export default async function Clientes({ searchParams }: Props) {
  await exigirUsuario();
  const p = await searchParams;
  const q = typeof p.q === "string" ? p.q.slice(0, 80) : "";
  const orden = ORDENES.some((o) => o.valor === p.orden) ? p.orden! : "recientes";
  const pagina = Math.max(1, Math.min(10_000, Number.parseInt(p.pagina ?? "1", 10) || 1));
  const r = await datosPagina<ListaClientes>("panel_clientes", { q, orden, pagina });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  const d = r.datos;
  const hoy = fechaNegocio(new Date());
  const paginas = Math.max(1, Math.ceil(d.total / d.porPagina));
  const enlace = (cambios: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    const todo = { q: q || null, orden: orden === "recientes" ? null : orden, pagina: null, ...cambios };
    for (const [k, v] of Object.entries(todo)) if (v !== null && v !== "" && !(k === "pagina" && String(v) === "1")) u.set(k, String(v));
    const s = u.toString();
    return s ? `/panel/clientes?${s}` : "/panel/clientes";
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Titulo detalle={`${d.total.toLocaleString("es-CO")} ${d.total === 1 ? "cliente" : "clientes"}${q ? ` con «${q}»` : ""}`}>
        {d.dueno ? "Clientes" : "Mis clientes"}
      </Titulo>

      {d.dueno && (d.duplicados ?? 0) > 0 && (
        <Link
          href="/panel/clientes/duplicados"
          className="toque flex items-center justify-between gap-3 rounded-tarjeta bg-aviso-fondo px-4 py-3 font-bold text-aviso-texto"
        >
          <span>
            {d.duplicados} {d.duplicados === 1 ? "posible cliente repetido" : "posibles clientes repetidos"} por revisar
          </span>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      <form action="/panel/clientes" role="search" className="flex items-end gap-2">
        <div className="flex-1">
          <label htmlFor="buscar-cliente" className="mb-1 block text-sm font-bold">
            Buscar por nombre o celular
          </label>
          <input id="buscar-cliente" name="q" type="search" defaultValue={q} maxLength={80} autoComplete="off" className={campo} />
        </div>
        {orden !== "recientes" && <input type="hidden" name="orden" value={orden} />}
        <button type="submit" className={botonPrincipal}>
          Buscar
        </button>
      </form>

      <nav aria-label="Orden" className="flex flex-wrap gap-2">
        {ORDENES.map((o) => (
          <Link key={o.valor} href={enlace({ orden: o.valor === "recientes" ? null : o.valor })} aria-current={orden === o.valor ? "page" : undefined} className={botonOpcion(orden === o.valor)}>
            {o.nombre}
          </Link>
        ))}
      </nav>

      {d.clientes.length === 0 ? (
        <Vacio
          accion={
            q ? (
              <Link href="/panel/clientes" className={botonSecundario}>
                Ver todos
              </Link>
            ) : undefined
          }
        >
          {q ? `Ningún cliente coincide con «${q}».` : d.dueno ? "Los clientes aparecen aquí cuando reservan o se cobran." : "Aquí aparecen los clientes que atiendas."}
        </Vacio>
      ) : (
        <ul className="divide-y divide-concreto overflow-hidden rounded-tarjeta bg-blanco ring-1 ring-aro">
          {d.clientes.map((c) => (
            <li key={c.id}>
              <Link href={`/panel/clientes/${c.id}`} className="toque flex items-center gap-3 px-4 py-2.5 hover:bg-concreto">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-concreto font-display text-lg font-bold uppercase">
                  {c.nombre.trim().charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.nombre}</span>
                  <span className="cifras block truncate text-sm text-navaja">
                    {c.telefono ? formatearTelefono(c.telefono) : c.telefonoFinal ? `···${c.telefonoFinal}` : <span className="font-ui">Sin celular</span>}
                    {c.ultimaVisita && <span className="font-ui"> · {haceDias(diasEntre(c.ultimaVisita, hoy))}</span>}
                  </span>
                  {c.autorizacion === "pendiente" && <span className="block text-xs font-bold text-aviso-texto">Autorización de datos pendiente</span>}
                </span>
                <span className="cifras shrink-0 text-right">
                  <span className="block text-lg font-bold leading-none">{c.visitas}</span>
                  <span className="font-ui text-xs text-navaja">{c.visitas === 1 ? "visita" : "visitas"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {paginas > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-2">
          {d.pagina > 1 ? (
            <Link href={enlace({ pagina: d.pagina - 1 })} className={botonSecundario}>
              ‹ Anteriores
            </Link>
          ) : (
            <span />
          )}
          <span className="cifras text-sm text-navaja">
            {d.pagina} / {paginas}
          </span>
          {d.pagina < paginas ? (
            <Link href={enlace({ pagina: d.pagina + 1 })} className={botonSecundario}>
              Siguientes ›
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
