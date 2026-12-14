import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { cedulasEquivalentes } from "@/lib/catalogo"
import { catalogPhotoUrl } from "@/lib/catalogo-fotos"

const result = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } })

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !["ADMIN", "EMPLEADO"].includes(user.rolNombre)) return result({ error: "Sin permiso" }, user ? 403 : 401)
  const section = request.nextUrl.searchParams.get("section")
  if (section === "products") {
    const products = await prisma.producto.findMany({ where: { esServicio: false, retiradoEn: null }, select: { id: true, nombre: true, activo: true, esDatoPrueba: true, stockActual: true, codigoBarras: true, precioVenta: true, publicadoWeb: true, ventaLibreWeb: true, imagenWeb: true, categoria: { select: { id: true, nombre: true, activo: true } }, proveedores: { select: { proveedor: { select: { id: true, nombre: true } } } } }, orderBy: { nombre: "asc" } })
    return result({ products: products.map(p => ({ ...p, imagenWeb: catalogPhotoUrl(p.id, p.imagenWeb), precioVenta: Number(p.precioVenta) })), canPublish: user.rolNombre === "ADMIN" })
  }
  if (section === "orders") {
    await prisma.pedidoCatalogo.updateMany({ where: { estado: { in: ["CONFIRMADO", "LISTO"] }, reservadoHasta: { lte: new Date() } }, data: { estado: "EXPIRADO", reservadoHasta: null } })
    const orders = await prisma.pedidoCatalogo.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { venta: { select: { id: true, metodoPago: true, estado: true } }, cuenta: { include: { cliente: { select: { nombreCompleto: true } } } }, lineas: { include: { producto: { select: { nombre: true } } } } } })
    return result({ canPublish: user.rolNombre === "ADMIN", orders: orders.map(o => ({ id: o.id, fecha: o.createdAt, estado: o.estado, total: Number(o.total), reservadoHasta: o.reservadoHasta, cuentaId: o.cuentaId, metodoPago: o.metodoPago, tarjetaUltimos4: o.tarjetaUltimos4, titularTarjeta: o.titularTarjeta, venta: o.venta, nombre: o.nombreRetiro || o.cuenta?.cliente?.nombreCompleto || o.cuenta?.nombreIngresado || "Retiro en farmacia", correo: o.cuenta?.correo || "", cedula: o.cuenta?.cedulaNormalizada || "", identidadVerificada: Boolean(o.cuenta?.idCliente), lineas: o.lineas.map(l => ({ nombre: l.producto.nombre, cantidad: l.cantidad, presentacion: l.tipoUnidad })) })) })
  }
  if (section === "claims") {
    const claims = await prisma.reclamoVentaCatalogo.findMany({ where: { estado: "PENDIENTE" }, orderBy: { createdAt: "asc" }, take: 100, include: { cuenta: true } })
    return result({ claims: claims.map(c => ({ id: c.id, accountId: c.cuentaId, numeroRecibo: c.numeroRecibo, fecha: c.createdAt, nombre: c.cuenta.nombreIngresado, cedula: c.cuenta.cedulaNormalizada, identidadVerificada: Boolean(c.cuenta.idCliente) })) })
  }
  return result({ error: "Sección inválida" }, 400)
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !["ADMIN", "EMPLEADO"].includes(user.rolNombre)) return result({ error: "Sin permiso" }, user ? 403 : 401)
  let body: Record<string, unknown>
  try { body = await request.json() } catch { return result({ error: "Solicitud inválida" }, 400) }
  const action = String(body.action || "")
  try {
    if (action === "publication-bulk") {
      if (user.rolNombre !== "ADMIN") return result({ error: "Solo administración puede publicar" }, 403)
      if (!Array.isArray(body.productIds) || body.productIds.length === 0 || body.productIds.length > 500 ||
          !body.productIds.every(id => Number.isSafeInteger(id) && id > 0) || typeof body.publicadoWeb !== "boolean") {
        return result({ error: "Selecciona entre 1 y 500 productos válidos" }, 400)
      }
      const ids = [...new Set(body.productIds as number[])]
      const publish = body.publicadoWeb
      const confirmSale = publish && body.confirmarVentaLibre === true
      const changed = await prisma.$transaction(async tx => {
        const eligible = await tx.producto.findMany({ where: { id: { in: ids }, esServicio: false, esDatoPrueba: false, retiradoEn: null,
          ...(publish ? { activo: true, ...(confirmSale ? {} : { ventaLibreWeb: true }), categoria: { activo: true } } : {}), ...(confirmSale ? { OR: [{ publicadoWeb: false }, { ventaLibreWeb: false }] } : { publicadoWeb: !publish }) }, select: { id: true } })
        const accepted = eligible.map(p => p.id)
        const updated = await tx.producto.updateMany({ where: { id: { in: accepted }, esServicio: false, esDatoPrueba: false, retiradoEn: null, ...(publish ? { activo: true, ...(confirmSale ? {} : { ventaLibreWeb: true }), categoria: { activo: true } } : {}) }, data: { publicadoWeb: publish, ...(confirmSale ? { ventaLibreWeb: true } : {}) } })
        if (updated.count) await tx.auditoriaLog.create({ data: { accion: "PUBLICACION_CATALOGO_LOTE", entidad: "Producto", idUsuario: user.id, modulo: "CATALOGO", detalles: JSON.stringify({ productIds: accepted, publicadoWeb: publish, confirmacionVentaLibre: confirmSale, actualizados: updated.count }) } })
        return updated.count
      })
      return result({ ok: true, changed, skipped: ids.length - changed })
    }
    if (action === "publication") {
      if (user.rolNombre !== "ADMIN") return result({ error: "Solo administración puede publicar" }, 403)
      const productId = Number(body.productId)
      if (!Number.isInteger(productId) || typeof body.ventaLibreWeb !== "boolean" || typeof body.publicadoWeb !== "boolean") return result({ error: "Datos inválidos" }, 400)
      const product = await prisma.producto.findUnique({ where: { id: productId, retiradoEn: null } })
      if (!product || product.esServicio || product.esDatoPrueba) return result({ error: "Producto no disponible" }, 404)
      if (body.publicadoWeb && (!body.ventaLibreWeb || !product.activo)) return result({ error: "Confirma venta libre y estado activo antes de publicar" }, 400)
      await prisma.$transaction(async tx => {
        await tx.producto.update({ where: { id: productId, retiradoEn: null }, data: { publicadoWeb: body.publicadoWeb as boolean, ventaLibreWeb: body.ventaLibreWeb as boolean } })
        await tx.auditoriaLog.create({ data: { accion: "PUBLICACION_CATALOGO", entidad: "Producto", entidadId: productId, idUsuario: user.id, modulo: "CATALOGO", detalles: JSON.stringify({ publicadoWeb: body.publicadoWeb, ventaLibreWeb: body.ventaLibreWeb }) } })
      })
      return result({ ok: true })
    }
    if (action === "link-account") {
      if (body.documentoComprobado !== true) return result({ error: "Confirma la revisión presencial de la cédula" }, 400)
      const account = await prisma.cuentaCatalogo.findUnique({ where: { id: String(body.accountId || "") } })
      if (!account || !account.activa) return result({ error: "Cuenta no encontrada" }, 404)
      if (account.idCliente) return result({ ok: true })
      const matches = await prisma.cliente.findMany({ where: { cedula: { in: cedulasEquivalentes(account.cedulaNormalizada) }, activo: true, esDatoPrueba: false }, take: 3 })
      if (matches.length > 1) return result({ error: "Hay registros duplicados de cédula. Requiere revisión." }, 409)
      const client = matches[0] || await prisma.cliente.create({ data: { cedula: account.cedulaNormalizada, correo: account.correo, nombreCompleto: account.nombreIngresado, tipoPerfil: "FARMACIA" } })
      await prisma.$transaction(async tx => {
        await tx.cuentaCatalogo.update({ where: { id: account.id }, data: { idCliente: client.id } })
        await tx.auditoriaLog.create({ data: { accion: "VINCULAR_CUENTA_CATALOGO", entidad: "Cliente", entidadId: client.id, idUsuario: user.id, modulo: "CATALOGO", detalles: JSON.stringify({ cuentaId: account.id, documentoComprobado: true }) } })
      })
      return result({ ok: true })
    }
    if (action === "order-confirm" || action === "order-ready" || action === "order-cancel") {
      const orderId = String(body.orderId || "")
      const order = await prisma.pedidoCatalogo.findUnique({ where: { id: orderId }, include: { lineas: true } })
      if (!order) return result({ error: "Pedido no encontrado" }, 404)
      if (action === "order-confirm") {
        if (order.estado !== "SOLICITADO") return result({ error: "El pedido ya fue procesado" }, 409)
        await prisma.$transaction(async tx => {
          const ids = [...new Set(order.lineas.map(l => l.idProducto))].sort((a, b) => a - b)
          await tx.$queryRawUnsafe(`SELECT id FROM "Producto" WHERE id IN (${ids.join(",")}) FOR UPDATE`)
          for (const id of ids) {
            const product = await tx.producto.findUnique({ where: { id }, select: { stockActual: true, activo: true, publicadoWeb: true, ventaLibreWeb: true } })
            const activeLots = await tx.lote.aggregate({ where: { idProducto: id, activo: true, stockActual: { gt: 0 }, OR: [{ fechaVencimiento: null }, { fechaVencimiento: { gt: new Date() } }] }, _sum: { stockActual: true } })
            const reserved = await tx.pedidoLineaCatalogo.aggregate({ where: { idProducto: id, pedido: { estado: { in: ["CONFIRMADO", "LISTO"] }, reservadoHasta: { gt: new Date() } } }, _sum: { unidades: true } })
            const needed = order.lineas.filter(l => l.idProducto === id).reduce((sum, l) => sum + l.unidades, 0)
            if (!product?.activo || !product.publicadoWeb || !product.ventaLibreWeb || Math.min(product.stockActual, activeLots._sum.stockActual || 0) - (reserved._sum.unidades || 0) < needed) throw new Error("Stock disponible insuficiente para confirmar el pedido")
          }
          const updated = await tx.pedidoCatalogo.updateMany({ where: { id: orderId, estado: "SOLICITADO" }, data: { estado: "CONFIRMADO", reservadoHasta: new Date(Date.now() + 24 * 60 * 60_000) } })
          if (updated.count !== 1) throw new Error("El pedido ya fue procesado")
        })
      } else if (action === "order-ready") {
        const updated = await prisma.pedidoCatalogo.updateMany({ where: { id: orderId, estado: "CONFIRMADO", reservadoHasta: { gt: new Date() } }, data: { estado: "LISTO", listoEn: new Date() } })
        if (updated.count !== 1) return result({ error: "El pedido no está confirmado o la reserva venció" }, 409)
      } else {
        const updated = await prisma.pedidoCatalogo.updateMany({ where: { id: orderId, estado: { in: ["SOLICITADO", "CONFIRMADO", "LISTO"] } }, data: { estado: "CANCELADO", reservadoHasta: null } })
        if (updated.count !== 1) return result({ error: "El pedido ya no puede cancelarse" }, 409)
      }
      return result({ ok: true })
    }
    if (action === "claim-resolve") {
      if (body.reciboYDocumentoComprobados !== true) return result({ error: "Comprueba el recibo y la cédula presencialmente" }, 400)
      const claim = await prisma.reclamoVentaCatalogo.findUnique({ where: { id: String(body.claimId || "") }, include: { cuenta: true } })
      if (!claim || claim.estado !== "PENDIENTE") return result({ error: "Solicitud no encontrada" }, 404)
      if (body.aprobar === true) {
        if (!claim.cuenta.idCliente) return result({ error: "Vincula primero la cuenta con el cliente" }, 409)
        await prisma.$transaction(async tx => {
          await tx.$queryRawUnsafe(`SELECT id FROM "Venta" WHERE id = $1 FOR UPDATE`, claim.numeroRecibo)
          const sale = await tx.venta.findUnique({ where: { id: claim.numeroRecibo } })
          if (!sale || sale.estado !== "COMPLETADA" || (sale.idCliente && sale.idCliente !== claim.cuenta.idCliente)) throw new Error("Venta no encontrada o ya asignada a otro cliente")
          await tx.venta.update({ where: { id: sale.id }, data: { idCliente: claim.cuenta.idCliente } })
          await tx.reclamoVentaCatalogo.update({ where: { id: claim.id }, data: { estado: "APROBADO", revisadoPor: user.id } })
          await tx.auditoriaLog.create({ data: { accion: "VINCULAR_VENTA_CATALOGO", entidad: "Venta", entidadId: sale.id, idUsuario: user.id, modulo: "CATALOGO", detalles: JSON.stringify({ cuentaId: claim.cuentaId, clienteId: claim.cuenta.idCliente }) } })
        })
      } else {
        await prisma.reclamoVentaCatalogo.update({ where: { id: claim.id }, data: { estado: "RECHAZADO", revisadoPor: user.id } })
      }
      return result({ ok: true })
    }
    return result({ error: "Acción inválida" }, 400)
  } catch (error) {
    console.error("Admin catalogo:", error)
    return result({ error: error instanceof Error ? error.message : "No se pudo completar" }, 409)
  }
}
