"use server";
/**
 * Acciones del panel. Son peticiones POST que cualquiera puede enviar, así que:
 *   - la forma de lo que llega se valida aquí;
 *   - quién es y qué puede hacer lo decide la base con la sesión de la persona (funciones panel_*);
 *   - las cuentas del equipo pasan por lib/panel/equipo.ts, que primero pregunta a la base si
 *     quien lo pide es el dueño.
 */
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as equipo from "@/lib/panel/equipo";
import { aResultado, llamarPanel } from "@/lib/panel/servidor";
import type {
  CitaPanel,
  ClienteBuscado,
  ClienteCobro,
  EstadoFidelidad,
  HorasPanel,
  PreparacionCobro,
  Resultado,
  VentaCobrada,
} from "@/lib/panel/tipos";
import { textoPolitica, VERSION_POLITICA } from "@/lib/reserva/politica";
import { clienteServidor } from "@/lib/supabase/servidor";

const INVALIDO: Resultado<never> = { ok: false, error: "Revisa los datos e intenta otra vez." };

const id = z.uuid();
const fecha = z.iso.date();
const instante = z.iso.datetime({ offset: true });
const pesos = z.number().int().min(0).max(100_000_000);
const texto = (max: number) => z.string().trim().max(max);

/** Valida la entrada, llama la función de la base y, si cambió algo, vuelve a pintar la página. */
async function ejecutar<T>(
  esquema: z.ZodType,
  datos: unknown,
  funcion: Parameters<typeof llamarPanel>[0],
  repintar = true,
): Promise<Resultado<T>> {
  const entrada = esquema.safeParse(datos);
  if (!entrada.success) return INVALIDO;
  const r = aResultado(await llamarPanel<T>(funcion, entrada.data as Record<string, unknown>));
  if (r.ok && repintar) refresh();
  return r;
}

// --- Sesión ---------------------------------------------------------------

export async function salir(): Promise<void> {
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    const { COOKIE_DEMO } = await import("@/lib/panel/demo");
    (await cookies()).delete(COOKIE_DEMO);
    redirect("/entrar");
  }
  const supabase = await clienteServidor();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/entrar");
}

/** Solo en el modo de demostración local: entra como uno de los usuarios ficticios. */
export async function entrarDemo(usuarioId: unknown): Promise<void> {
  if (process.env.NODE_ENV === "development" && process.env.RESERVA_DEMO === "1") {
    const { COOKIE_DEMO, USUARIOS_DEMO } = await import("@/lib/panel/demo");
    if (!USUARIOS_DEMO.some((u) => u.id === usuarioId)) return;
    (await cookies()).set(COOKIE_DEMO, String(usuarioId), { httpOnly: true, sameSite: "lax", path: "/" });
    redirect("/panel");
  }
}

export async function cambiarContrasena(nueva: unknown, repetida: unknown): Promise<Resultado<null>> {
  if (typeof nueva !== "string" || typeof repetida !== "string") return INVALIDO;
  return equipo.cambiarMiContrasena(nueva, repetida);
}

// --- Agenda ---------------------------------------------------------------

export async function accionCita(datos: unknown): Promise<Resultado<{ cita: CitaPanel }>> {
  return ejecutar(
    z.object({ citaId: id, accion: z.enum(["iniciar", "no_llego", "cancelar", "deshacer"]), motivo: texto(300).optional() }),
    datos,
    "panel_cita_accion",
  );
}

export async function horasLibres(datos: unknown): Promise<Resultado<HorasPanel>> {
  return ejecutar(
    z.union([
      z.object({ citaId: id, barberoId: id.optional(), fecha }),
      z.object({ servicios: z.array(id).min(1).max(5), barberoId: id.optional(), fecha }),
    ]),
    datos,
    "panel_horas",
    false,
  );
}

export async function agendarCita(datos: unknown): Promise<Resultado<{ cita: CitaPanel }>> {
  return ejecutar(
    z.object({
      barberoId: id.optional(),
      clienteId: id,
      servicios: z.array(id).min(1).max(5),
      inicio: instante,
      notas: texto(300).optional(),
    }),
    datos,
    "panel_cita_crear",
  );
}

export async function moverCita(datos: unknown): Promise<Resultado<{ cita: CitaPanel }>> {
  return ejecutar(z.object({ citaId: id, inicio: instante, barberoId: id.optional() }), datos, "panel_cita_mover");
}

export async function crearBloqueo(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({ barberoId: id.nullable(), inicio: instante, fin: instante, motivo: texto(200).min(1) }),
    datos,
    "panel_bloqueo_crear",
  );
}

export async function quitarBloqueo(bloqueoId: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ bloqueoId: id }), { bloqueoId }, "panel_bloqueo_quitar");
}

// --- Clientes en el mostrador --------------------------------------------

export async function buscarClientes(q: unknown): Promise<Resultado<{ clientes: ClienteBuscado[] }>> {
  return ejecutar(z.object({ q: texto(80) }), { q }, "panel_clientes_buscar", false);
}

export async function crearCliente(datos: unknown): Promise<Resultado<{ cliente: ClienteCobro }>> {
  return ejecutar(z.object({ nombre: texto(80), telefono: texto(20).optional() }), datos, "panel_cliente_crear", false);
}

export async function registrarAutorizacion(datos: unknown): Promise<Resultado<{ autorizacion: string }>> {
  const entrada = z.object({ clienteId: id, decision: z.enum(["otorgada", "denegada"]) }).safeParse(datos);
  if (!entrada.success) return INVALIDO;
  return aResultado(
    await llamarPanel("panel_autorizacion", {
      ...entrada.data,
      politica: { version: VERSION_POLITICA, texto: textoPolitica() },
    }),
  );
}

// --- Cobro y caja ---------------------------------------------------------

export async function prepararCobro(datos: unknown): Promise<Resultado<PreparacionCobro>> {
  return ejecutar(
    z.object({ citaId: id.optional(), barberoId: id.optional(), clienteId: id.optional() }),
    datos,
    "panel_cobro_preparar",
    false,
  );
}

const linea = z.union([
  z.object({ tipo: z.literal("servicio"), servicioId: id, precio: pesos, motivoPrecio: texto(200).optional() }),
  z.object({
    tipo: z.literal("producto"),
    productoId: id,
    cantidad: z.number().int().min(1).max(100),
    precio: pesos,
    motivoPrecio: texto(200).optional(),
  }),
]);

export async function cobrar(datos: unknown): Promise<Resultado<{ venta: VentaCobrada }>> {
  return ejecutar(
    z.object({
      citaId: id.optional(),
      barberoId: id.optional(),
      clienteId: id.optional(),
      lineas: z.array(linea).min(1).max(30),
      propina: z.object({ monto: pesos, metodoPagoId: id }).optional(),
      pagos: z.array(z.object({ metodoPagoId: id, monto: pesos })).min(1).max(4),
      vale: z.object({ monto: pesos }).optional(),
    }),
    datos,
    "panel_cobrar",
    false,
  );
}

export async function abrirCaja(base: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(z.object({ base: pesos }), { base }, "panel_caja_abrir", false);
}

// --- Horarios y equipo (solo el dueño; la base lo verifica) --------------

export async function guardarHorario(datos: unknown): Promise<Resultado<null>> {
  const hora = z.string().regex(/^\d{2}:\d{2}$/);
  return ejecutar(
    z.object({
      barberoId: id,
      aceptaReservas: z.boolean(),
      whatsapp: z.string().max(20),
      franjas: z.array(z.object({ dia: z.number().int().min(0).max(6), inicio: hora, fin: hora })).max(28),
    }),
    datos,
    "panel_horario_guardar",
  );
}

// --- Servicios y temporadas (solo el dueño; la base lo verifica) ----------

const minutos = z.number().int().min(5).max(480);

export async function guardarServicio(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      id: id.nullable(),
      nombre: texto(80),
      descripcion: texto(300),
      precio: pesos,
      duracionMin: minutos,
      enReservas: z.boolean(),
      soloEnTemporada: z.boolean(),
      activo: z.boolean(),
      barberos: z
        .array(z.object({ barberoId: id, hace: z.boolean(), precio: pesos.nullable(), duracionMin: minutos.nullable() }))
        .max(50),
    }),
    datos,
    "panel_servicio_guardar",
  );
}

export async function guardarTemporada(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      id: id.nullable(),
      nombre: texto(60),
      desde: fecha,
      hasta: fecha,
      servicios: z.array(z.object({ servicioId: id, disponible: z.boolean(), precio: pesos.nullable() })).max(200),
    }),
    datos,
    "panel_temporada_guardar",
  );
}

export async function borrarTemporada(temporadaId: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ id }), { id: temporadaId }, "panel_temporada_borrar");
}

export async function crearUsuario(datos: unknown): Promise<Resultado<{ usuario: string; contrasena: string }>> {
  const entrada = z
    .object({
      nombre: texto(80),
      usuario: texto(30),
      dueno: z.boolean(),
      barbero: z.union([z.object({ id }), z.object({ nuevo: z.literal(true) }), z.null()]),
    })
    .safeParse(datos);
  if (!entrada.success) return INVALIDO;
  const r = await equipo.crearUsuario(entrada.data);
  if (r.ok) refresh();
  return r;
}

export async function restablecerContrasena(usuarioId: unknown): Promise<Resultado<{ usuario: string; contrasena: string }>> {
  const entrada = id.safeParse(usuarioId);
  if (!entrada.success) return INVALIDO;
  const r = await equipo.restablecerContrasena(entrada.data);
  if (r.ok) refresh();
  return r;
}

export async function cambiarActivo(usuarioId: unknown, activo: unknown): Promise<Resultado<null>> {
  const entrada = z.tuple([id, z.boolean()]).safeParse([usuarioId, activo]);
  if (!entrada.success) return INVALIDO;
  const r = await equipo.cambiarActivo(...entrada.data);
  if (r.ok) refresh();
  return r;
}

// --- Caja diaria ----------------------------------------------------------

const motivo = (min: number, max: number) => texto(max).min(min);

export async function movimientoCaja(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      tipo: z.enum(["ingreso", "gasto", "vale", "retiro"]),
      monto: pesos,
      concepto: texto(200).optional(),
      barberoId: id.optional(),
    }),
    datos,
    "panel_caja_movimiento",
  );
}

export async function anularMovimientoCaja(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ movimientoId: id, motivo: motivo(5, 200) }), datos, "panel_caja_anular");
}

export async function cerrarCaja(datos: unknown): Promise<Resultado<{ esperado: number; contado: number; diferencia: number }>> {
  return ejecutar(
    z.object({
      contado: pesos,
      observaciones: texto(500).optional(),
      faltanteBarberoId: id.optional(),
      conteo: z.record(z.string().regex(/^\d{2,6}$/), z.number().int().min(0).max(10_000)).optional(),
    }),
    datos,
    "panel_caja_cerrar",
  );
}

export async function anularVenta(datos: unknown): Promise<Resultado<{ numero: number; efectivo: number; cajaCerrada: boolean }>> {
  return ejecutar(z.object({ visitaId: id, motivo: motivo(5, 300) }), datos, "panel_venta_anular");
}

// --- Clientes -------------------------------------------------------------

export async function guardarCliente(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(
    z.object({
      id,
      nombre: texto(80).optional(),
      telefono: texto(20).optional(),
      cumpleDia: z.number().int().min(1).max(31).nullable().optional(),
      cumpleMes: z.number().int().min(1).max(12).nullable().optional(),
      notas: texto(1000),
    }),
    datos,
    "panel_cliente_guardar",
  );
}

export async function fusionarClientes(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(z.object({ conservarId: id, fusionarId: id }), datos, "panel_fusionar");
}

export async function descartarDuplicado(sugerenciaId: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ sugerenciaId: id }), { sugerenciaId }, "panel_descartar_duplicado");
}

export async function estadoFidelidad(clienteId: unknown): Promise<Resultado<EstadoFidelidad>> {
  return ejecutar(z.object({ clienteId: id }), { clienteId }, "panel_fidelidad", false);
}

export async function canjearFidelidad(clienteId: unknown): Promise<Resultado<{ premio: string }>> {
  return ejecutar(z.object({ clienteId: id }), { clienteId }, "panel_fidelidad_canjear", false);
}

// --- Inventario (solo el dueño; la base lo verifica) ----------------------

const textoOpcional = (max: number) => texto(max).nullable();

export async function guardarProducto(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      id: id.nullable(),
      nombre: texto(80),
      codigo: textoOpcional(40),
      marca: textoOpcional(60),
      referencia: textoOpcional(80),
      color: textoOpcional(40),
      presentacion: textoOpcional(60),
      precio: pesos,
      precioBarbero: pesos.nullable(),
      costo: pesos.nullable(),
      stockMinimo: z.number().int().min(0).max(100_000),
      controlaInventario: z.boolean(),
      activo: z.boolean(),
      comisionTipo: z.enum(["ninguna", "porcentaje", "monto_fijo"]),
      comisionPct: z.number().int().min(0).max(100).nullable(),
      comisionMonto: pesos.nullable(),
    }),
    datos,
    "panel_producto_guardar",
  );
}

export async function movimientoInventario(datos: unknown): Promise<Resultado<{ id: string; stock: number }>> {
  return ejecutar(
    z.object({
      productoId: id,
      tipo: z.enum(["entrada", "ajuste", "consumo_interno", "salida_barbero", "devolucion"]),
      cantidad: z.number().int().min(1).max(100_000).optional(),
      conteo: z.number().int().min(0).max(100_000).optional(),
      costoUnitario: pesos.optional(),
      barberoId: id.optional(),
      motivo: texto(200).optional(),
    }),
    datos,
    "panel_inventario_movimiento",
  );
}

export async function anularMovimientoInventario(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ movimientoId: id, motivo: motivo(5, 200) }), datos, "panel_inventario_anular");
}

// --- Cargos y liquidaciones (el dueño; la base lo verifica) --------------

export async function crearCargo(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      barberoId: id,
      tipo: z.enum(["arriendo", "faltante", "otro"]),
      monto: pesos,
      concepto: texto(200),
      fecha: fecha.optional(),
    }),
    datos,
    "panel_cargo_crear",
  );
}

export async function anularCargo(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ cargoId: id, motivo: motivo(5, 200) }), datos, "panel_cargo_anular");
}

export async function crearLiquidacion(datos: unknown): Promise<Resultado<{ id: string }>> {
  return ejecutar(
    z.object({
      barberoId: id,
      desde: fecha,
      hasta: fecha,
      arriendo: z.boolean(),
      cargosExcluidos: z.array(id).max(200),
      ajustes: z.array(z.object({ descripcion: texto(200), monto: z.number().int().min(-10_000_000).max(10_000_000) })).max(20),
      observaciones: texto(500).optional(),
    }),
    datos,
    "panel_liquidacion_crear",
    false,
  );
}

export async function aprobarLiquidacion(liquidacionId: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ id }), { id: liquidacionId }, "panel_liquidacion_aprobar");
}

export async function descartarLiquidacion(liquidacionId: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ id }), { id: liquidacionId }, "panel_liquidacion_descartar", false);
}

export async function pagarLiquidacion(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(
    z.object({ id, pagos: z.array(z.object({ metodoPagoId: id, monto: pesos })).min(1).max(4) }),
    datos,
    "panel_liquidacion_pagar",
  );
}

export async function anularLiquidacion(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ id, motivo: motivo(5, 300) }), datos, "panel_liquidacion_anular");
}

// --- Crecer (solo el dueño) ----------------------------------------------

export async function marcarCampana(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ clienteId: id, tipo: z.enum(["cumpleanos", "no_vuelve"]) }), datos, "panel_campana_marcar");
}

export async function configurarCrecer(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(
    z.object({
      visitas: z.number().int().min(2).max(50).nullable(),
      premio: texto(120).nullable(),
      diasSinVolver: z.number().int().min(15).max(365),
    }),
    datos,
    "panel_crecer_config",
  );
}

// --- Concurso del juego (solo el dueño) ----------------------------------

export async function configurarConcurso(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ premio: texto(120).nullable() }), datos, "panel_concurso_config");
}

export async function ocultarPuntaje(datos: unknown): Promise<Resultado<null>> {
  return ejecutar(z.object({ id, oculto: z.boolean() }), datos, "panel_concurso_ocultar");
}
