/** Shared appointment rules. Dates are instants; display and edit in Nicaragua. */
export const APPOINTMENT_STATUSES = ["PENDIENTE", "CONFIRMADA", "EN_PROGRESO", "COMPLETADA", "CANCELADA", "NO_SHOW", "REPROGRAMADA"] as const
export type AppointmentStatus = typeof APPOINTMENT_STATUSES[number]
export const ACTIVE_APPOINTMENT_STATUSES = ["PENDIENTE", "CONFIRMADA", "EN_PROGRESO", "REPROGRAMADA"]
export const APPOINTMENT_LABELS: Record<AppointmentStatus, string> = {
  PENDIENTE: "Pendiente", CONFIRMADA: "Confirmada", EN_PROGRESO: "En atención", COMPLETADA: "Completada",
  CANCELADA: "Cancelada", NO_SHOW: "No asistió", REPROGRAMADA: "Reprogramada",
}
export type Podologo = { id: number; nombreCompleto: string }
export type Appointment = {
  id: number; idCliente: number; fecha: string; duracion: number; motivo: string | null;
  idPodologo?: number | null; podologo?: { id: number; nombreCompleto: string } | null;
  estado: AppointmentStatus; updatedAt: string;
  cliente: { id: number; nombreCompleto: string; telefono: string | null; cedula: string | null; consentimientoWhatsApp?: boolean }
}
export function appointmentDateFields(fecha: string | Date) {
  const local = new Date(new Date(fecha).getTime() - 6 * 3600000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}
export function formatAppointmentDate(fecha: string | Date) {
  return new Date(fecha).toLocaleString("es-NI", { timeZone: "America/Managua", dateStyle: "long", timeStyle: "short" })
}
export function appointmentsOverlap(a: { fecha: string | Date; duracion: number }, b: { fecha: string | Date; duracion: number }) {
  const startA = +new Date(a.fecha), startB = +new Date(b.fecha)
  return startA < startB + b.duracion * 60000 && startB < startA + a.duracion * 60000
}
export function allowedAppointmentTransitions(estado: string, rol: string): AppointmentStatus[] {
  if (!["ADMIN", "DOCTOR", "RECEPCIONISTA"].includes(rol) || !ACTIVE_APPOINTMENT_STATUSES.includes(estado)) return []
  const targets: AppointmentStatus[] = estado === "EN_PROGRESO"
    ? ["COMPLETADA", "CANCELADA", "NO_SHOW"]
    : ["CONFIRMADA", "EN_PROGRESO", "COMPLETADA", "CANCELADA", "NO_SHOW"]
  return targets.filter(s => s !== estado && (rol !== "RECEPCIONISTA" || !["EN_PROGRESO", "COMPLETADA"].includes(s)))
}
export const APPOINTMENT_MESSAGES = ["CREADA", "CONFIRMADA", "RECORDATORIO", "UNA_HORA", "CANCELADA", "REPROGRAMADA"] as const
export type AppointmentMessage = typeof APPOINTMENT_MESSAGES[number]
export function appointmentMessage(cita: Pick<Appointment, "fecha" | "cliente" | "podologo">, tipo: AppointmentMessage, calendarUrl?: string) {
  const intro: Record<AppointmentMessage, string> = {
    CREADA: "Tu cita de podología ha sido creada.", CONFIRMADA: "Tu cita de podología está confirmada.",
    RECORDATORIO: "Te recordamos tu próxima cita de podología.", UNA_HORA: "Tu cita de podología comienza dentro de la próxima hora.",
    CANCELADA: "Tu cita de podología ha sido cancelada.", REPROGRAMADA: "Tu cita de podología ha sido reprogramada. Este es tu nuevo horario:",
  }
  return ["FarmaPOS", "", `Hola ${cita.cliente.nombreCompleto},`, intro[tipo], "", `Fecha y hora: ${formatAppointmentDate(cita.fecha)} (Nicaragua)`,
    ...(cita.podologo ? [`Podólogo: ${cita.podologo.nombreCompleto}`] : []), "", tipo === "CANCELADA" ? "Contáctanos si deseas agendar nuevamente." : "Por favor, preséntate 5 minutos antes.",
    ...(calendarUrl && tipo !== "CANCELADA" ? ["", "Agregar a tu calendario:", calendarUrl] : []),
  ].join("\n")
}
export function appointmentWhatsAppUrl(phone: string | null, message: string) {
  if (!phone || !/^[+\d\s().-]+$/.test(phone)) return null
  let number = phone.replace(/\D/g, "")
  if (number.length === 8) number = `505${number}`
  if (!/^[1-9]\d{9,14}$/.test(number)) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
export function appointmentGoogleUrl(cita: { fecha: string | Date }) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: "Cita de podología — FarmaPOS",
    dates: `${stamp(new Date(cita.fecha))}/${stamp(new Date(cita.fecha))}`,
    ctz: "America/Managua", details: "Preséntate 5 minutos antes de tu cita.",
  })}`
}
