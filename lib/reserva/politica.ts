/**
 * Política de tratamiento de datos personales (Ley 1581 de 2012) que acepta quien reserva.
 *
 * BORRADOR: es un texto base para que lo revise un abogado antes de usarlo con clientes reales.
 * Cuando cambie el texto, cambia también la versión: la base guarda el texto exacto de cada versión
 * y con cuál dio su autorización cada cliente, y rechaza una versión existente con otro texto.
 */
import { marca } from "@/config/brand";

export type SeccionPolitica = { titulo: string; parrafos: readonly string[] };

export const VERSION_POLITICA = "2026-12-07-borrador";
export const POLITICA_ES_BORRADOR = true;

// Texto fijo (no se arma con datos que cambian solos): si cambia una letra, cambia la versión.
const contacto = "en la barbería o por el WhatsApp del negocio [pendiente: número y correo de contacto]";

export const SECCIONES_POLITICA: readonly SeccionPolitica[] = [
  {
    titulo: "Quién es responsable de tus datos",
    parrafos: [
      `${marca.nombre}, ${marca.direccion}, ${marca.ciudad} [pendiente: razón social o nombre del propietario y NIT o cédula]. Puedes contactarnos ${contacto}.`,
    ],
  },
  {
    titulo: "Qué datos recogemos",
    parrafos: [
      "Al reservar en línea: tu nombre y tu número de celular. En la barbería también podemos registrar el día y el mes de tu cumpleaños y los servicios que te hemos hecho.",
      "No pedimos datos sensibles.",
    ],
  },
  {
    titulo: "Para qué los usamos",
    parrafos: [
      "Agendar, confirmar, cambiar o cancelar tus citas y avisarte por WhatsApp si hay algún cambio.",
      "Llevar el historial de tus servicios para atenderte mejor.",
      "Enviarte por WhatsApp saludos de cumpleaños y promociones de la barbería. Puedes pedir en cualquier momento que no te escribamos más.",
    ],
  },
  {
    titulo: "Con quién los compartimos",
    parrafos: [
      "No vendemos ni cedemos tus datos. Los guardan por encargo nuestro los proveedores de tecnología que alojan el sistema de reservas, con las mismas obligaciones de seguridad y confidencialidad.",
    ],
  },
  {
    titulo: "Tus derechos",
    parrafos: [
      "Conocer, actualizar y corregir tus datos; pedir prueba de esta autorización; saber cómo los usamos; revocar la autorización o pedir que los borremos cuando no exista un deber legal de conservarlos; consultarlos gratis; y presentar quejas ante la Superintendencia de Industria y Comercio.",
      `Para ejercerlos, escríbenos ${contacto}. Respondemos las consultas en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.`,
    ],
  },
  {
    titulo: "Vigencia",
    parrafos: [
      "Esta política rige desde su publicación. Guardamos tus datos mientras seas cliente de la barbería o mientras lo exija la ley. Si la cambiamos, te pediremos de nuevo tu autorización.",
    ],
  },
];

/** Texto exacto que se guarda con la versión (y con el que se compara si la versión ya existe). */
export function textoPolitica(): string {
  return [
    `Política de tratamiento de datos personales de ${marca.nombre}. Versión ${VERSION_POLITICA}.`,
    ...SECCIONES_POLITICA.map((s) => `${s.titulo}\n${s.parrafos.join("\n")}`),
  ].join("\n\n");
}
