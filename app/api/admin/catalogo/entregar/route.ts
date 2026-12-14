import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { POST as crearVenta } from "@/app/api/ventas/route"
import { catalogoPaymentSchema } from "@/lib/catalogo-payment"

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !["ADMIN", "EMPLEADO"].includes(user.rolNombre)) return NextResponse.json({ error: "Sin permiso" }, { status: user ? 403 : 401 })
  const body = await request.json()
  const orderId = String(body.orderId || "")
  const metodoPago = String(body.metodoPago || "")
  if (!["EFECTIVO", "TARJETA", "TRANSFERENCIA"].includes(metodoPago)) return NextResponse.json({ error: "Selecciona el método de pago" }, { status: 400 })
  const order = await prisma.pedidoCatalogo.findUnique({ where: { id: orderId }, include: { cuenta: true, lineas: true } })
  if (!order || !["CONFIRMADO", "LISTO"].includes(order.estado) || !order.reservadoHasta || order.reservadoHasta <= new Date()) {
    return NextResponse.json({ error: "Confirma una reserva vigente antes de entregar" }, { status: 409 })
  }
  const payment = catalogoPaymentSchema.safeParse({ metodoPago, tarjetaUltimos4: metodoPago === "TARJETA" ? (body.tarjetaUltimos4 ?? order.tarjetaUltimos4) : null, titularTarjeta: metodoPago === "TARJETA" ? (body.titularTarjeta ?? order.titularTarjeta) : null })
  if (!payment.success) return NextResponse.json({ error: payment.error.issues[0].message }, { status: 400 })
  const saleRequest = new NextRequest(new URL("/api/ventas", request.url), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pedidoCatalogoId: order.id,
      idCliente: order.cuenta?.idCliente || undefined,
      metodoPago,
      tarjetaUltimos4: payment.data.tarjetaUltimos4 || null,
      titularTarjeta: payment.data.titularTarjeta || null,
      tipoComprobante: "RECIBO",
      estado: "COMPLETADA",
      estadoEntrega: "ENTREGADA",
      detalles: order.lineas.map(l => ({ idProducto: l.idProducto, tipoUnidad: l.tipoUnidad, cantidad: l.cantidad, precioUnitario: Number(l.precioUnitario) })),
    }),
  })
  return crearVenta(saleRequest)
}
