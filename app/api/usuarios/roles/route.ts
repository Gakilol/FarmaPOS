import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const user = await getCurrentUser()
  if (!user || user.rolNombre !== "ADMIN") return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  return NextResponse.json(await prisma.rol.findMany({ where: { nombre: { in: ["ADMIN", "EMPLEADO", "DOCTOR", "RECEPCIONISTA"] } }, orderBy: { id: "asc" } }))
}
