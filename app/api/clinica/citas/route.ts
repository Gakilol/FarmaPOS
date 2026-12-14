import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { citaSchema } from "@/lib/validations"
import { tienePermiso } from "@/lib/permissions"
import { ACTIVE_APPOINTMENT_STATUSES, APPOINTMENT_STATUSES, allowedAppointmentTransitions } from "@/lib/appointments"

const contact = { id: true, nombreCompleto: true, telefono: true, cedula: true, consentimientoWhatsApp: true } as const
const professional = { id: true, nombreCompleto: true } as const
const editSchema = z.object({
  id: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
  idCliente: z.number().int().positive().optional(),
  fecha: citaSchema.shape.fecha.optional(),
  idPodologo: z.number().int().positive().optional(),
  motivo: z.string().trim().max(1000).nullable().optional(),
  estado: z.enum(APPOINTMENT_STATUSES).optional(),
}).strict()
class AppointmentError extends Error {
  constructor(message: string, public status = 409) { super(message) }
}
function failure(error: unknown) {
  if (error instanceof AppointmentError) return NextResponse.json({ error: error.message }, { status: error.status })
  console.error("Error de agenda:", error)
  return NextResponse.json({ error: "No se pudo guardar la cita" }, { status: 500 })
}
async function checkSlot(tx: Prisma.TransactionClient, fecha: Date, idPodologo: number, exclude?: number) {
  // All appointment and SOAP mutations use this same transaction lock.
  const other = await tx.cita.findFirst({
    where: { id: exclude ? { not: exclude } : undefined, estado: { notIn: ["CANCELADA", "NO_SHOW"] },
      idPodologo, fecha: { gte: fecha, lt: new Date(+fecha + 60000) } },
    select: { id: true },
  })
  if (other) throw new AppointmentError("El podólogo ya tiene una cita a esa hora. Elige otra hora u otro podólogo.")
}
async function checkProfessional(tx: Prisma.TransactionClient, id: number) {
  const doctor = await tx.usuario.findFirst({ where: { id, activo: true, eliminadoEn: null, rol: { nombre: "DOCTOR" } }, select: { id: true } })
  if (!doctor) throw new AppointmentError("Selecciona un podólogo activo", 400)
}
async function checkPatient(tx: Prisma.TransactionClient, id: number) {
  const patient = await tx.cliente.findFirst({ where: { id, activo: true, tipoPerfil: { in: ["CLINICA", "AMBOS"] } }, select: { id: true } })
  if (!patient) throw new AppointmentError("Selecciona un paciente activo", 400)
}
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !tienePermiso(user.rolNombre, "CITAS", "VER")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
    const idCliente = request.nextUrl.searchParams.get("idCliente")
    const idPodologo = request.nextUrl.searchParams.get("idPodologo")
    const estado = request.nextUrl.searchParams.get("estado")
    if ([idCliente, idPodologo].some(id => id !== null && (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1)) || (estado && !APPOINTMENT_STATUSES.includes(estado as typeof APPOINTMENT_STATUSES[number]))) return NextResponse.json({ error: "Filtro inválido" }, { status: 400 })
    const where: Prisma.CitaWhereInput = { ...(idCliente ? { idCliente: Number(idCliente) } : {}), ...(idPodologo ? { idPodologo: Number(idPodologo) } : {}), ...(estado ? { estado } : {}) }
    const citas = await prisma.cita.findMany({ where, orderBy: { fecha: "desc" }, select: {
      id: true, idCliente: true, fecha: true, duracion: true, motivo: true, estado: true, updatedAt: true,
      cliente: { select: contact },
      idPodologo: true, podologo: { select: professional },
      ...(user.rolNombre !== "RECEPCIONISTA" ? { atencion: { select: { id: true, receta: { select: { id: true, codigoReceta: true } } } } } : {}),
    } })
    return NextResponse.json(citas)
  } catch (error) { return failure(error) }
}
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !tienePermiso(user.rolNombre, "CITAS", "CREAR")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
    const validation = citaSchema.safeParse(await request.json().catch(() => null))
    if (!validation.success) return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 })
    const { idCliente, idPodologo, fecha, motivo, estado } = validation.data
    if (+new Date(fecha) <= Date.now()) throw new AppointmentError("Selecciona una fecha y hora futuras", 400)
    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { id: user.id }, select: { esDatoPrueba: true } })
    const cita = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(8726401)`
      await checkPatient(tx, idCliente)
      await checkProfessional(tx, idPodologo)
      await checkSlot(tx, new Date(fecha), idPodologo)
      const created = await tx.cita.create({ data: { idCliente, idPodologo, fecha: new Date(fecha), duracion: 0, motivo, estado, esDatoPrueba: usuario.esDatoPrueba }, include: { cliente: { select: contact }, podologo: { select: professional } } })
      await tx.auditoriaLog.create({ data: { accion: "CREAR_CITA", entidad: "Cita", entidadId: created.id, idUsuario: user.id, modulo: "CLINICA", datosNuevos: { idCliente, idPodologo, fecha, estado } } })
      return created
    })
    return NextResponse.json(cita, { status: 201 })
  } catch (error) { return failure(error) }
}
export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !tienePermiso(user.rolNombre, "CITAS", "EDITAR")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
    const validation = editSchema.safeParse(await request.json().catch(() => null))
    if (!validation.success) return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 })
    const patch = validation.data
    if (!Object.keys(patch).some(k => !["id", "updatedAt"].includes(k))) throw new AppointmentError("No hay cambios para guardar", 400)
    const cita = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(8726401)`
      const current = await tx.cita.findUnique({ where: { id: patch.id }, include: { atencion: { select: { id: true } } } })
      if (!current) throw new AppointmentError("Cita no encontrada", 404)
      if (patch.updatedAt && +new Date(patch.updatedAt) !== +current.updatedAt) throw new AppointmentError("La cita cambió mientras la editabas. Cierra y vuelve a abrir sus detalles.")
      const fecha = patch.fecha ? new Date(patch.fecha) : current.fecha
      const idPodologo = patch.idPodologo ?? current.idPodologo
      const professionalChanged = idPodologo !== current.idPodologo
      const scheduleChanged = +fecha !== +current.fecha || professionalChanged
      const patientChanged = patch.idCliente !== undefined && patch.idCliente !== current.idCliente
      const statusChanged = patch.estado !== undefined && patch.estado !== current.estado
      const closed = !ACTIVE_APPOINTMENT_STATUSES.includes(current.estado) || Boolean(current.atencion)
      if (closed && (scheduleChanged || patientChanged || statusChanged)) throw new AppointmentError("La cita está cerrada; solo puedes editar sus notas.")
      if (statusChanged && !allowedAppointmentTransitions(current.estado, user.rolNombre).includes(patch.estado!)) throw new AppointmentError("No puedes realizar ese cambio de estado", 403)
      if (scheduleChanged && statusChanged) throw new AppointmentError("Guarda primero el nuevo horario y luego cambia el estado", 400)
      if (scheduleChanged && +fecha <= Date.now()) throw new AppointmentError("Selecciona una fecha y hora futuras", 400)
      if (statusChanged && ["NO_SHOW", "EN_PROGRESO", "COMPLETADA"].includes(patch.estado!) && +fecha > Date.now()) throw new AppointmentError("La cita todavía no ha comenzado", 400)
      if (patientChanged) await checkPatient(tx, patch.idCliente!)
      if (scheduleChanged) {
        if (!idPodologo) throw new AppointmentError("Selecciona un podólogo", 400)
        await checkProfessional(tx, idPodologo)
        await checkSlot(tx, fecha, idPodologo, current.id)
      }
      const estado = scheduleChanged ? "REPROGRAMADA" : patch.estado ?? current.estado
      const updated = await tx.cita.update({ where: { id: current.id }, data: {
        fecha, idPodologo, estado, ...(patch.idCliente !== undefined ? { idCliente: patch.idCliente } : {}), ...(patch.motivo !== undefined ? { motivo: patch.motivo } : {}),
      }, include: { cliente: { select: contact }, podologo: { select: professional } } })
      await tx.auditoriaLog.create({ data: { accion: scheduleChanged ? "REPROGRAMAR_CITA" : "EDITAR_CITA", entidad: "Cita", entidadId: current.id, idUsuario: user.id, modulo: "CLINICA",
        datosAnteriores: { idCliente: current.idCliente, idPodologo: current.idPodologo, fecha: current.fecha.toISOString(), estado: current.estado, motivo: current.motivo },
        datosNuevos: { idCliente: updated.idCliente, idPodologo, fecha: updated.fecha.toISOString(), estado, motivo: updated.motivo },
      } })
      return updated
    })
    return NextResponse.json(cita)
  } catch (error) { return failure(error) }
}
