import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { tienePermiso } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"
import { signAppointmentCalendar } from "@/lib/appointment-calendar"
import { ACTIVE_APPOINTMENT_STATUSES, APPOINTMENT_MESSAGES, appointmentGoogleUrl, appointmentMessage, appointmentWhatsAppUrl, type AppointmentMessage } from "@/lib/appointments"
import { registrarLog } from "@/lib/audit"

async function prepare(request: NextRequest, params: Promise<{ id: string }>, log: boolean) {
  const user = await getCurrentUser()
  if (!user || !tienePermiso(user.rolNombre, "CITAS", "VER")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const { id } = await params
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) return NextResponse.json({ error: "Cita inválida" }, { status: 400 })
  const tipo = (request.nextUrl.searchParams.get("tipo") || "CREADA") as AppointmentMessage
  if (!APPOINTMENT_MESSAGES.includes(tipo)) return NextResponse.json({ error: "Mensaje inválido" }, { status: 400 })
  const cita = await prisma.cita.findUnique({ where: { id: Number(id) }, include: { cliente: { select: { id: true, nombreCompleto: true, telefono: true, cedula: true, consentimientoWhatsApp: true } }, podologo: { select: { id: true, nombreCompleto: true } } } })
  if (!cita) return NextResponse.json({ error: "Cita no encontrada" }, { status: 404 })
  const revision = request.nextUrl.searchParams.get("revision")
  if (revision && revision !== cita.updatedAt.toISOString()) return NextResponse.json({ error: "La cita cambió. Cierra y vuelve a abrir sus detalles antes de compartirla." }, { status: 409 })
  const active = ACTIVE_APPOINTMENT_STATUSES.includes(cita.estado) && +cita.fecha > Date.now()
  if (tipo === "CANCELADA" ? cita.estado !== "CANCELADA" : !active) return NextResponse.json({ error: "Este mensaje no corresponde al estado o fecha de la cita" }, { status: 409 })
  if ((tipo === "CONFIRMADA" && cita.estado !== "CONFIRMADA") || (tipo === "REPROGRAMADA" && cita.estado !== "REPROGRAMADA") || (tipo === "UNA_HORA" && +cita.fecha - Date.now() > 3600000)) return NextResponse.json({ error: "Este mensaje no corresponde al estado o fecha de la cita" }, { status: 409 })
  const calendarUrl = active ? `${request.nextUrl.origin}/cita/calendario/${await signAppointmentCalendar(cita)}` : null
  const mensaje = appointmentMessage({ ...cita, fecha: cita.fecha.toISOString() }, tipo, calendarUrl ?? undefined)
  const waUrl = cita.cliente.consentimientoWhatsApp ? appointmentWhatsAppUrl(cita.cliente.telefono, mensaje) : null
  if (log && !waUrl) return NextResponse.json({ error: "Se necesita un teléfono válido y el consentimiento de WhatsApp del paciente" }, { status: 409 })
  if (log) registrarLog({ accion: "PREPARAR_WHATSAPP_CITA", entidad: "Cita", entidadId: cita.id, idUsuario: user.id, modulo: "CLINICA", detalles: { tipo, estado: "PREPARADO", revision: cita.updatedAt.toISOString() } })
  const historial = await prisma.auditoriaLog.findMany({ where: { entidad: "Cita", entidadId: cita.id, accion: "PREPARAR_WHATSAPP_CITA" }, select: { id: true, createdAt: true, detalles: true }, orderBy: { createdAt: "desc" }, take: 5 })
  return NextResponse.json({ mensaje, waUrl, calendarUrl, googleCalendarUrl: active ? appointmentGoogleUrl(cita) : null,
    aviso: !cita.cliente.consentimientoWhatsApp ? "El paciente no tiene consentimiento de WhatsApp registrado." : !waUrl ? "El paciente no tiene un teléfono válido." : "WhatsApp abrirá el mensaje para que lo revises y envíes.", historial }, { headers: { "Cache-Control": "private, no-store" } })
}
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try { return await prepare(request, ctx.params, false) } catch { return NextResponse.json({ error: "No se pudo preparar la información de la cita" }, { status: 500 }) }
}
export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try { return await prepare(request, ctx.params, true) } catch { return NextResponse.json({ error: "No se pudo preparar WhatsApp" }, { status: 500 }) }
}
