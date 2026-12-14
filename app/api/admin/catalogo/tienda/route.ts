import { NextRequest } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { precioBase, tiendaProductoWhere, tiendaUnidades } from "@/lib/catalogo-tienda"

const id = z.number().int().positive().max(2147483647)
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("collection"), id: id.optional(), titulo: z.string().trim().min(2).max(80), productoIds: z.array(id).min(1).max(24), orden: z.number().int().min(0).max(1000), visible: z.boolean() }),
  z.object({ action: z.literal("offer"), productoId: id, presentacion: z.enum(tiendaUnidades), precio: z.number().positive().max(99999999.99).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001), inicio: z.iso.datetime(), fin: z.iso.datetime() }),
  z.object({ action: z.literal("disable-offer"), id }),
  z.object({ action: z.literal("hide-collection"), id }),
  z.object({ action: z.literal("review"), id, estado: z.enum(["APROBADA", "RECHAZADA"]) }),
  z.object({ action: z.literal("pickup"), direccion: z.string().trim().min(3).max(300), horario: z.string().trim().min(3).max(240), mapa: z.url({ protocol: /^https$/ }).max(500).or(z.literal("")) }),
])

export async function GET() {
  const user = await getCurrentUser()
  if (!user || user.rolNombre !== "ADMIN") return Response.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const [productos, colecciones, ofertas, resenas, retiro] = await Promise.all([
    prisma.producto.findMany({ where: tiendaProductoWhere, select: { id: true, nombre: true, precioVenta: true, precioBlister: true, precioCaja: true, unidadesPorBlister: true, unidadesPorCaja: true }, orderBy: { nombre: "asc" } }),
    prisma.coleccionCatalogo.findMany({ orderBy: [{ orden: "asc" }, { id: "asc" }] }),
    prisma.ofertaCatalogo.findMany({ include: { producto: { select: { nombre: true } } }, orderBy: { inicio: "desc" }, take: 100 }),
    prisma.resenaCatalogo.findMany({ where: { estado: { in: ["PENDIENTE", "APROBADA"] } }, include: { producto: { select: { nombre: true } } }, orderBy: [{ estado: "desc" }, { createdAt: "desc" }], take: 100 }),
    prisma.retiroCatalogo.findUnique({ where: { id: 1 } }),
  ])
  return Response.json({
    productos: productos.map(p => ({ id: p.id, nombre: p.nombre, unidades: tiendaUnidades.filter(u => precioBase(p, u)?.gt(0)) })),
    colecciones, ofertas, retiro,
    resenas: resenas.map(({ id, estrellas, comentario, estado, producto }) => ({ id, estrellas, comentario, estado, producto })),
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || user.rolNombre !== "ADMIN") return Response.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const origin = request.headers.get("origin")
  if (origin && origin !== request.nextUrl.origin) return Response.json({ error: "Origen no permitido" }, { status: 403 })
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Revisa los campos ingresados" }, { status: 400 })
  const input = parsed.data
  try {
    const error = await prisma.$transaction(async tx => {
      if (input.action === "collection") {
        const productoIds = [...new Set(input.productoIds)]
        const count = await tx.producto.count({ where: { ...tiendaProductoWhere, id: { in: productoIds } } })
        if (count !== productoIds.length) return "Selecciona solo productos publicados de venta libre"
        const data = { titulo: input.titulo, productoIds, orden: input.orden, visible: input.visible }
        if (input.id) await tx.coleccionCatalogo.update({ where: { id: input.id }, data })
        else await tx.coleccionCatalogo.create({ data })
      }
      if (input.action === "offer") {
        const inicio = new Date(input.inicio)
        const fin = new Date(input.fin)
        if (fin <= inicio || fin <= new Date()) return "El final de la oferta debe ser posterior al inicio y al momento actual"
        const producto = await tx.producto.findFirst({ where: { ...tiendaProductoWhere, id: input.productoId } })
        if (!producto || !precioBase(producto, input.presentacion)?.gt(input.precio)) return "La oferta debe tener un precio menor al precio actual de la presentación"
        await tx.ofertaCatalogo.create({ data: { productoId: input.productoId, presentacion: input.presentacion, precio: input.precio, inicio, fin } })
      }
      if (input.action === "disable-offer") await tx.ofertaCatalogo.update({ where: { id: input.id }, data: { activa: false } })
      if (input.action === "hide-collection") await tx.coleccionCatalogo.update({ where: { id: input.id }, data: { visible: false } })
      if (input.action === "review") {
        const changed = await tx.resenaCatalogo.updateMany({
          where: { id: input.id, estado: { in: ["PENDIENTE", "APROBADA"] } }, data: { estado: input.estado },
        })
        if (!changed.count) return "La reseña ya fue revisada"
      }
      if (input.action === "pickup") {
        const data = { direccion: input.direccion, horario: input.horario, mapa: input.mapa || null }
        await tx.retiroCatalogo.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data })
      }
      await tx.auditoriaLog.create({ data: { accion: "TIENDA_" + input.action.toUpperCase(), entidad: "Catalogo", modulo: "CATALOGO", idUsuario: user.id } })
      return null
    })
    return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true })
  } catch (error) {
    console.error("Administración de tienda:", error)
    return Response.json({ error: "No se pudo guardar el cambio" }, { status: 409 })
  }
}
