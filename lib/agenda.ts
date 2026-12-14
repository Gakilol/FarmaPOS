import { ACTIVE_APPOINTMENT_STATUSES, appointmentDateFields, type Appointment } from "./appointments"

export type AgendaPeriod = "ACTIVAS" | "FECHA" | "HOY" | "MANANA" | "SEMANA" | "MES" | "HISTORIAL" | "TODAS"
export function shiftAgendaDay(day: string, amount: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}
export function agendaWeekStart(day: string) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay()
  return shiftAgendaDay(day, -((weekday + 6) % 7))
}
export function agendaDays(day: string, count: number) {
  const start = count === 7 ? agendaWeekStart(day) : day
  return Array.from({ length: count }, (_, index) => shiftAgendaDay(start, index))
}
export function matchesAgendaPeriod(cita: Appointment, period: AgendaPeriod, today: string) {
  const day = appointmentDateFields(cita.fecha).date
  switch (period) {
    case "ACTIVAS": return ACTIVE_APPOINTMENT_STATUSES.includes(cita.estado)
    case "FECHA":
    case "HOY": return day === today
    case "MANANA": return day === shiftAgendaDay(today, 1)
    case "SEMANA": { const start = agendaWeekStart(today); return day >= start && day < shiftAgendaDay(start, 7) }
    case "MES": return day.slice(0, 7) === today.slice(0, 7)
    case "HISTORIAL": return !ACTIVE_APPOINTMENT_STATUSES.includes(cita.estado)
    case "TODAS": return true
  }
}
export function normalizeAgendaSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
}
export function agendaDayLabel(day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("es-NI", { ...options, timeZone: "UTC" })
}
export function agendaTimeLabel(fecha: string) {
  return new Date(fecha).toLocaleTimeString("es-NI", { timeZone: "America/Managua", hour: "numeric", minute: "2-digit", hour12: true })
}
