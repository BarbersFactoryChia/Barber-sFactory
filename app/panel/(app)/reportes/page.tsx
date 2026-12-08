import type { Metadata } from "next";
import Link from "next/link";
import { Aviso } from "@/components/panel/Aviso";
import { botonOpcion, botonSecundario, campo, etiqueta } from "@/components/panel/estilos";
import { Barras, Columnas } from "@/components/panel/Graficos";
import { Dato, Seccion, Titulo, Vacio } from "@/components/panel/Piezas";
import { formatearPesos } from "@/lib/dinero";
import { fechaConAnio, fechaCorta, finDeMes, inicioDeMes, mesCorto, sumarDias, variacion } from "@/lib/panel/formato";
import { fechaOnull } from "@/lib/panel/rutas";
import { datosPagina, exigirDueno } from "@/lib/panel/servidor";
import type { Reporte } from "@/lib/panel/tipos";

export const metadata: Metadata = { title: "Reportes" };

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

type Props = { searchParams: Promise<{ desde?: string; hasta?: string }> };

function periodos(hoy: string) {
  const mesPasado = sumarDias(inicioDeMes(hoy), -1);
  return [
    { nombre: "Este mes", desde: inicioDeMes(hoy), hasta: hoy },
    { nombre: "Mes pasado", desde: inicioDeMes(mesPasado), hasta: finDeMes(mesPasado) },
    { nombre: "Últimos 7 días", desde: sumarDias(hoy, -6), hasta: hoy },
    { nombre: "Últimos 30 días", desde: sumarDias(hoy, -29), hasta: hoy },
    { nombre: "Este año", desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
  ];
}

function Cambio({ actual, antes, etiqueta: texto }: { actual: number; antes: number; etiqueta: string }) {
  const v = variacion(actual, antes);
  if (v === null) return <>Sin datos del {texto} para comparar</>;
  return (
    <>
      <span className={`font-bold ${v > 0 ? "text-correcto" : v < 0 ? "text-rojo-taller" : ""}`}>
        {v > 0 ? "▲" : v < 0 ? "▼" : ""} {v > 0 ? "+" : ""}
        {v} %
      </span>{" "}
      frente al {texto}
    </>
  );
}

export default async function Reportes({ searchParams }: Props) {
  await exigirDueno();
  const q = await searchParams;
  const desde = fechaOnull(q.desde);
  const hasta = fechaOnull(q.hasta);
  const r = await datosPagina<Reporte>("panel_reportes", { ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) });
  if (!r.ok) return <Aviso>{r.error}</Aviso>;
  const d = r.datos;
  const t = d.totales;
  const hoy = d.hoy;
  const queda = t.utilidadBruta - t.costoProductos;
  const semana = [1, 2, 3, 4, 5, 6, 0].map((n) => d.porDiaSemana.find((x) => x.dia === n) ?? { dia: n, ventas: 0, vendido: 0, promedio: 0 });
  const sinVentas = t.ventas === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <Titulo detalle={`Del ${fechaConAnio(d.desde)} al ${fechaConAnio(d.hasta)}`}>Reportes</Titulo>

      <div className="space-y-3">
        <nav aria-label="Periodo" className="desliza -mx-3 flex gap-2 px-3 pb-1">
          {periodos(hoy).map((p, i, todos) => {
            // Si dos atajos dan el mismo periodo (el 7 del mes, «Este mes» y «Últimos 7 días»), se marca el primero.
            const actual = p.desde === d.desde && p.hasta === d.hasta && todos.findIndex((x) => x.desde === d.desde && x.hasta === d.hasta) === i;
            return (
              <Link
                key={p.nombre}
                href={`/panel/reportes?desde=${p.desde}&hasta=${p.hasta}`}
                aria-current={actual ? "page" : undefined}
                className={`${botonOpcion(actual)} shrink-0`}
              >
                {p.nombre}
              </Link>
            );
          })}
        </nav>
        <form action="/panel/reportes" className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto] sm:max-w-md">
          <div className="min-w-0">
            <label htmlFor="rep-desde" className={etiqueta}>
              Desde
            </label>
            <input id="rep-desde" name="desde" type="date" defaultValue={d.desde} max={hoy} className={`${campo} min-w-0`} />
          </div>
          <div className="min-w-0">
            <label htmlFor="rep-hasta" className={etiqueta}>
              Hasta
            </label>
            <input id="rep-hasta" name="hasta" type="date" defaultValue={d.hasta} max={hoy} className={`${campo} min-w-0`} />
          </div>
          <button type="submit" className={`${botonSecundario} col-span-2 sm:col-span-1`}>
            Ver
          </button>
        </form>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
        <Dato
          grande
          oscuro
          etiqueta="Vendido"
          valor={formatearPesos(t.vendido)}
          detalle={
            <span className="text-blanco">
              <Cambio actual={t.vendido} antes={d.anterior.totales.vendido} etiqueta="periodo anterior" />
            </span>
          }
        />
        <Dato etiqueta="Ventas" valor={t.ventas.toLocaleString("es-CO")} detalle={`${formatearPesos(t.ticketPromedio)} por venta`} />
        <Dato etiqueta="Queda al negocio" valor={formatearPesos(queda)} detalle="Después de comisiones y costo de productos" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Dato etiqueta="Servicios" valor={formatearPesos(t.servicios)} />
        <Dato etiqueta="Productos" valor={formatearPesos(t.productos)} />
        <Dato etiqueta="Comisiones" valor={formatearPesos(t.comisiones)} />
        <Dato etiqueta="Propinas" valor={formatearPesos(t.propinas)} />
      </div>

      {t.productosSinCosto > 0 && (
        <Aviso tipo="aviso">
          {t.productosSinCosto} {t.productosSinCosto === 1 ? "venta de producto no tiene" : "ventas de productos no tienen"} costo registrado: lo que queda al
          negocio no descuenta su costo. Registra el costo en Inventario.
        </Aviso>
      )}

      {d.proyeccion && d.mesAnterior && !sinVentas && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Dato
            etiqueta="A este ritmo, el mes cierra en"
            valor={formatearPesos(d.proyeccion.vendido)}
            detalle={`Contando los ${d.proyeccion.diasDelMes} días del mes`}
          />
          <Dato
            etiqueta={`Mismo tramo del mes pasado (${fechaCorta(d.mesAnterior.desde)} – ${fechaCorta(d.mesAnterior.hasta)})`}
            valor={formatearPesos(d.mesAnterior.totales.vendido)}
            detalle={<Cambio actual={t.vendido} antes={d.mesAnterior.totales.vendido} etiqueta="mes pasado" />}
          />
        </div>
      )}

      {sinVentas ? (
        <Vacio>No hubo ventas en este periodo.</Vacio>
      ) : (
        <>
          {d.porDia.length > 0 && (
            <Seccion titulo="Ventas por día" id="rep-dia">
              <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                <Columnas
                  titulo="Vendido por día"
                  destacar
                  cadaEtiqueta={d.porDia.length > 14 ? 7 : 1}
                  puntos={d.porDia.map((x) => ({
                    etiqueta: d.porDia.length > 14 ? String(Number(x.fecha.slice(8))) : fechaCorta(x.fecha).slice(0, 3),
                    valor: x.vendido,
                    detalle: `${fechaCorta(x.fecha)} · ${x.ventas} ${x.ventas === 1 ? "venta" : "ventas"}`,
                  }))}
                />
              </div>
            </Seccion>
          )}

          <div className="grid gap-7 lg:grid-cols-2">
            <Seccion titulo="Por barbero" id="rep-barbero">
              <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                <Barras
                  titulo="Vendido por barbero"
                  puntos={d.porBarbero.map((b) => ({
                    etiqueta: b.nombre,
                    valor: b.vendido,
                    detalle: `${b.ventas} ${b.ventas === 1 ? "venta" : "ventas"} · comisión ${formatearPesos(b.comision)}`,
                  }))}
                />
              </div>
            </Seccion>
            <Seccion titulo="Medios de pago" id="rep-medios">
              <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                <Barras
                  titulo="Cobrado por medio de pago"
                  porcentaje
                  puntos={d.porMetodo.map((m) => ({ etiqueta: m.metodo, valor: m.total, detalle: `${m.pagos} ${m.pagos === 1 ? "pago" : "pagos"}` }))}
                />
              </div>
            </Seccion>
          </div>

          <Seccion titulo="Servicios" id="rep-servicios">
            <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
              <Barras
                titulo="Servicios más vendidos"
                puntos={d.porServicio.map((s) => ({ etiqueta: s.nombre, valor: s.vendido, detalle: `${s.veces} ${s.veces === 1 ? "vez" : "veces"}` }))}
              />
            </div>
          </Seccion>

          <div className="grid gap-7 lg:grid-cols-2">
            <Seccion titulo="Día de la semana" id="rep-semana">
              <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                <Columnas
                  titulo="Promedio vendido por día de la semana"
                  destacar
                  puntos={semana.map((x) => ({
                    etiqueta: DIAS[x.dia]!.slice(0, 3),
                    valor: x.promedio,
                    detalle: `${DIAS[x.dia]} · promedio`,
                  }))}
                />
              </div>
            </Seccion>
            {d.horas.length > 0 && (
              <Seccion titulo="Horas de más movimiento" id="rep-horas">
                <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                  <Columnas
                    titulo="Ventas por hora"
                    formato="numero"
                    destacar
                    cadaEtiqueta={2}
                    puntos={d.horas.map((h) => ({
                      etiqueta: `${h.hora % 12 === 0 ? 12 : h.hora % 12}${h.hora < 12 ? "a" : "p"}`,
                      valor: h.ventas,
                      detalle: `De ${h.hora % 12 === 0 ? 12 : h.hora % 12} ${h.hora < 12 ? "a. m." : "p. m."} · ventas`,
                    }))}
                  />
                </div>
              </Seccion>
            )}
          </div>

          <Seccion titulo="Clientes" id="rep-clientes">
            <div className="grid grid-cols-3 gap-2">
              <Dato etiqueta="Nuevos" valor={d.clientes.nuevos} />
              <Dato etiqueta="Volvieron" valor={d.clientes.recurrentes} />
              <Dato etiqueta="Ventas sin cliente" valor={d.clientes.ventasSinCliente} />
            </div>
          </Seccion>

          {d.productos.length > 0 && (
            <Seccion titulo="Productos más vendidos" id="rep-productos">
              <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
                <Barras
                  titulo="Productos más vendidos"
                  puntos={d.productos.map((p) => ({ etiqueta: p.nombre, valor: p.vendido, detalle: `${p.unidades} ${p.unidades === 1 ? "unidad" : "unidades"}` }))}
                />
              </div>
            </Seccion>
          )}
        </>
      )}

      {d.porMes.some((m) => m.vendido > 0) && (
        <Seccion titulo="Últimos 12 meses" id="rep-meses">
          <div className="rounded-tarjeta bg-blanco p-4 ring-1 ring-aro">
            <Columnas
              titulo="Vendido por mes"
              puntos={d.porMes.map((m) => ({
                etiqueta: mesCorto(m.mes.slice(0, 7)).slice(0, 3),
                valor: m.vendido,
                detalle: `${mesCorto(m.mes.slice(0, 7))} · ${m.ventas} ventas`,
              }))}
            />
          </div>
        </Seccion>
      )}
    </div>
  );
}
