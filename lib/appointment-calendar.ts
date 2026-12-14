import { SignJWT, jwtVerify } from "jose"
import { getJwtSecret } from "@/lib/auth-config"
import { prisma } from "@/lib/prisma"
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointments"
const audience = "farmapos-appointment-calendar"
export async function signAppointmentCalendar(cita: { id: number; fecha: Date; duracion: number; updatedAt: Date }) {
  return new SignJWT({ id: cita.id, revision: cita.updatedAt.toISOString() })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("farmapos").setAudience(audience).setIssuedAt()
    .setExpirationTime(Math.floor((+cita.fecha + 86400000) / 1000)).sign(getJwtSecret())
}
export async function readAppointmentCalendar(token: string) {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ["HS256"], issuer: "farmapos", audience })
    if (!Number.isSafeInteger(payload.id) || typeof payload.revision !== "string") return null
    const cita = await prisma.cita.findUnique({ where: { id: payload.id as number }, select: { id: true, fecha: true, duracion: true, estado: true, updatedAt: true } })
    if (!cita || cita.updatedAt.toISOString() !== payload.revision || !ACTIVE_APPOINTMENT_STATUSES.includes(cita.estado)) return null
    return cita
  } catch { return null }
}
export function appointmentIcs(cita: { id: number; fecha: Date; duracion: number; updatedAt: Date }) {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FarmaPOS//Citas//ES", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:cita-${cita.id}@farmapos`, `DTSTAMP:${stamp(cita.updatedAt)}`, `DTSTART:${stamp(cita.fecha)}`,
    "SUMMARY:Cita de podología - FarmaPOS",
    "DESCRIPTION:Preséntate 5 minutos antes de tu cita.", "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Recordatorio de cita", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n")
}
