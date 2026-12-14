import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { tienePermiso } from "@/lib/permissions"

const select = { id: true, nombreCompleto: true, telefono: true, cedula: true, consentimientoWhatsApp: true } as const
const pacienteSchema = z.object({
  consentimientoWhatsApp: z.boolean().default(false),
  nombreCompleto: z.string().trim().min(2).max(120),
  telefono: z.string().trim().min(7).max(20).optional().or(z.literal("")),
  cedula: z.string().trim().max(25).optional(),
})

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !tienePermiso(user.rolNombre, "CITAS", "VER")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 120)
  const pacientes = await prisma.cliente.findMany({
    where: { activo: true, tipoPerfil: { in: ["CLINICA", "AMBOS"] }, ...(search ? { OR: [
      { nombreCompleto: { contains: search, mode: "insensitive" as const } },
      { cedula: { contains: search, mode: "insensitive" as const } },
    ] } : {}) }, select, orderBy: { nombreCompleto: "asc" }, take: 100,
  })
  return NextResponse.json(pacientes, { headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !tienePermiso(user.rolNombre, "CITAS", "CREAR")) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const parsed = pacienteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Revisa el nombre, teléfono y cédula" }, { status: 400 })
  try {
    const paciente = await prisma.cliente.create({ data: { ...parsed.data, telefono: parsed.data.telefono || null, cedula: parsed.data.cedula || null, tipoPerfil: "CLINICA" }, select })
    return NextResponse.json(paciente, { status: 201 })
  } catch {
    return NextResponse.json({ error: "No se pudo registrar. Comprueba si el teléfono o cédula ya pertenece a un paciente o cliente existente." }, { status: 409 })
  }
}
