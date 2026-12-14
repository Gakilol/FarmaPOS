import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { tienePermiso } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user || !tienePermiso(user.rolNombre, "CITAS", "VER")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
    const podologos = await prisma.usuario.findMany({
      where: { activo: true, eliminadoEn: null, rol: { nombre: "DOCTOR" } },
      select: { id: true, nombreCompleto: true },
      orderBy: { nombreCompleto: "asc" },
    })
    return NextResponse.json(podologos, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "No se pudieron cargar los podólogos" }, { status: 500 })
  }
}
