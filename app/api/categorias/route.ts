import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { categoriaSchema, emptyToNull } from "@/lib/validations"
import { registrarLog } from "@/lib/audit"

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const search = searchParams.get("search") || ""
    const estado = searchParams.get("estado") ?? "todos" // todos, activos, inactivos

    const where: any = {
      nombre: { contains: search, mode: "insensitive" },
    }

    if (estado === "activos") {
      where.activo = true
    } else if (estado === "inactivos") {
      where.activo = false
    }

    const categorias = await prisma.categoriaProducto.findMany({
      where,
      include: {
        _count: {
          select: { productos: true },
        },
      },
      orderBy: { nombre: "asc" },
    })

    return NextResponse.json(categorias)
  } catch (error) {
    console.error("Error fetching categorías:", error)
    return NextResponse.json({ error: "Error fetching categorías" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const usuarioDb = await prisma.usuario.findUnique({
      where: { id: user.id },
      include: { rol: true },
    })

    if (usuarioDb?.rol.nombre !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const validation = categoriaSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0].message, details: validation.error.issues },
        { status: 400 }
      )
    }

    const { nombre, descripcion, activo } = validation.data

    const duplicate = await prisma.categoriaProducto.findFirst({
      where: { nombre: { equals: nombre, mode: "insensitive" } }
    })
    if (duplicate) {
      return NextResponse.json({ error: "La categoría ya existe" }, { status: 400 })
    }

    const categoria = await prisma.categoriaProducto.create({
      data: {
        nombre,
        descripcion: emptyToNull(descripcion),
        activo: activo ?? true,
        createdBy: user.id,
      },
    })

    registrarLog({
      accion: "CREAR_CATEGORIA",
      entidad: "CategoriaProducto",
      entidadId: categoria.id,
      idUsuario: user.id,
      detalles: { nombre: categoria.nombre }
    })

    return NextResponse.json(categoria, { status: 201 })
  } catch (error: any) {
    console.error("Error creating categoría:", error)
    return NextResponse.json({ error: error.message || "Error al crear la categoría" }, { status: 500 })
  }
}
