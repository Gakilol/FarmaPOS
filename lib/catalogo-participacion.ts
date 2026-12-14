import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { obtenerEstadoCorreo } from "@/lib/email"
import { comprasDeCuenta, disponibilidadCatalogo, precioBase, tiendaProductoWhere, tiendaUnidades, unidadesPorPresentacion } from "@/lib/catalogo-tienda"

type Cuenta = { id: string; idCliente: number | null; correoVerificadoEn: Date | null }
const productoId = z.number().int().positive().max(2147483647)
const resena = z.object({ productoId, estrellas: z.number().int().min(1).max(5), comentario: z.string().trim().min(5).max(500) })
const aviso = z.object({ productoId, presentacion: z.enum(tiendaUnidades) })

export async function publicarResena(cuenta: Cuenta, input: unknown) {
  const parsed = resena.safeParse(input)
  if (!parsed.success) return { error: "Selecciona de 1 a 5 estrellas y escribe un comentario de 5 a 500 caracteres", status: 400 }
  const { productoId, estrellas, comentario } = parsed.data
  const compra = await prisma.detalleVenta.findFirst({
    where: { idProducto: productoId, producto: tiendaProductoWhere, venta: comprasDeCuenta(cuenta) }, select: { id: true },
  })
  if (!compra) return { error: "Puedes reseñar productos de tus compras completadas", status: 403 }
  try {
    await prisma.resenaCatalogo.create({ data: { cuentaId: cuenta.id, productoId, estrellas, comentario } })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "Ya enviaste una reseña de este producto", status: 409 }
    throw error
  }
  return { status: 201 }
}

export async function solicitarReposicion(cuenta: Cuenta, input: unknown) {
  if (!cuenta.correoVerificadoEn) return { error: "Verifica tu correo entrando con un código antes de solicitar un aviso", status: 403 }
  if (!obtenerEstadoCorreo().disponible) return { error: "Los avisos por correo están temporalmente fuera de servicio", status: 503 }
  const parsed = aviso.safeParse(input)
  if (!parsed.success) return { error: "Elige una presentación válida", status: 400 }
  const { productoId, presentacion } = parsed.data
  const producto = await prisma.producto.findFirst({ where: { id: productoId, ...tiendaProductoWhere } })
  if (!producto || !precioBase(producto, presentacion)?.gt(0)) return { error: "Presentación no encontrada", status: 404 }
  const stock = await disponibilidadCatalogo([producto])
  if ((stock.get(productoId) ?? 0) >= (unidadesPorPresentacion(producto, presentacion) || 1)) return { error: "Esta presentación ya está disponible. Actualiza la página para agregarla al carrito.", status: 409 }
  await prisma.avisoReposicionCatalogo.upsert({
    where: { cuentaId_productoId_presentacion: { cuentaId: cuenta.id, productoId, presentacion } },
    create: { cuentaId: cuenta.id, productoId, presentacion },
    update: {},
  })
  await prisma.avisoReposicionCatalogo.updateMany({
    where: { cuentaId: cuenta.id, productoId, presentacion, enviadoEn: { not: null } }, data: { enviadoEn: null, intentoEn: null },
  })
  return { status: 201 }
}
