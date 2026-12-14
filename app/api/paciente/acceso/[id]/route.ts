import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser()
    if (!user || !["ADMIN", "DOCTOR"].includes(user.rolNombre)) {
      return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
    }

    const id = Number.parseInt((await params).id, 10)
    if (!Number.isInteger(id)) return NextResponse.json({ error: "ID inválido" }, { status: 400 })

    const acceso = await prisma.accesoPaciente.findFirst({
      where: { id, ...(user.rolNombre === "DOCTOR" ? { creadoPor: user.id } : {}) },
      select: { id: true, idCliente: true, revocado: true },
    })
    if (!acceso) return NextResponse.json({ error: "Acceso no encontrado" }, { status: 404 })

    await prisma.$transaction(async (tx) => {
      await tx.accesoPaciente.update({ where: { id }, data: { revocado: true } })
      await tx.auditoriaLog.create({
        data: {
          accion: "REVOCAR_ACCESO_PACIENTE",
          entidad: "AccesoPaciente",
          entidadId: id,
          idUsuario: user.id,
          modulo: "CLINICA",
          detalles: JSON.stringify({ idCliente: acceso.idCliente, yaRevocado: acceso.revocado }),
        },
      })
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error al revocar acceso de paciente:", error)
    return NextResponse.json({ error: "No se pudo revocar el acceso" }, { status: 500 })
  }
}
