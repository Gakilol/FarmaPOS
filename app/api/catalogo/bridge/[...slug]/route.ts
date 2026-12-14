import { randomBytes, randomInt, createHash, timingSafeEqual } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { enviarCorreoTransaccional, obtenerEstadoCorreo } from "@/lib/email"
import { cedulasEquivalentes, cuentaPorSesion, hashCodigo, hashToken, normalizarCedula, normalizarCorreo, verificarFirmaCatalogo } from "@/lib/catalogo"
import { crearSesionCatalogo, permitirIntentoCatalogo } from "@/lib/catalogo-access"
import { catalogoPaymentSchema } from "@/lib/catalogo-payment"
import { comprasDeCuenta, consultaOfertas, datosTienda, disponibilidadCatalogo, estadoPedido, mejorOferta, precioBase, tiendaProductoWhere, unidadesPorPresentacion } from "@/lib/catalogo-tienda"
import { publicarResena, solicitarReposicion } from "@/lib/catalogo-participacion"

type Ctx = { params: Promise<{ slug: string[] }> }
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } })
const unauthorized = () => json({ error: "Inicia sesión para continuar" }, 401)

async function handle(request: NextRequest, context: Ctx) {
  const bodyText = request.method === "POST" ? await request.text() : ""
  if (!verificarFirmaCatalogo(request, bodyText)) return json({ error: "No autorizado" }, 401)
  const { slug } = await context.params
  const action = slug.join("/")
  let body: Record<string, unknown> = {}
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Solicitud inválida" }, 400)
      body = parsed
    } catch { return json({ error: "Solicitud inválida" }, 400) }
  }

  try {
    if (request.method === "GET" && action === "products") return json(await datosTienda(request.nextUrl.origin))

    if (request.method === "GET" && slug.length === 2 && slug[0] === "reviews") {
      const id = Number(slug[1])
      if (!Number.isInteger(id) || id < 1 || id > 2147483647) return json({ error: "Producto no encontrado" }, 404)
      const reviews = await prisma.resenaCatalogo.findMany({
        where: { productoId: id, estado: "APROBADA", producto: tiendaProductoWhere },
        select: { id: true, estrellas: true, comentario: true, createdAt: true },
        orderBy: { createdAt: "desc" }, take: 30,
      })
      return json({ reviews })
    }

    if (request.method === "POST" && ["auth/login", "auth/register"].includes(action)) {
      const correo = normalizarCorreo(String(body.correo || ""))
      const password = typeof body.password === "string" ? body.password : ""
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 254 || !password || Buffer.byteLength(password) > 72) return json({ error: "Revisa el correo y la contraseña (máximo 72 bytes)" }, 400)
      if (!await permitirIntentoCatalogo(request, "auth", correo)) return json({ error: "Demasiados intentos. Intenta de nuevo en 15 minutos." }, 429)
      if (action === "auth/register") {
        const nombre = String(body.nombre || "").trim()
        const cedula = normalizarCedula(String(body.cedula || ""))
        if (nombre.length < 2 || nombre.length > 120 || !/^[0-9A-Z]{8,20}$/.test(cedula) || password.length < 8 || body.consentimiento !== true) return json({ error: "Revisa nombre, cédula y consentimiento. La contraseña debe tener al menos 8 caracteres." }, 400)
        if (await prisma.cuentaCatalogo.findUnique({ where: { correo } })) return json({ error: "Ya existe una cuenta con ese correo. Entra con tu contraseña o solicita un código." }, 409)
        // Un correo sin verificar no permite vincular compras presenciales.
        const account = await prisma.cuentaCatalogo.create({ data: { correo, nombreIngresado: nombre, cedulaNormalizada: cedula, passwordHash: await bcrypt.hash(password, 12), consentimientoEn: new Date() } })
        return json({ token: await crearSesionCatalogo(account.id) }, 201)
      }
      const account = await prisma.cuentaCatalogo.findUnique({ where: { correo }, include: { cliente: { select: { activo: true } } } })
      const matches = await bcrypt.compare(password, account?.passwordHash || "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW")
      if (!account || !account.activa || account.cliente?.activo === false || !account.passwordHash || !matches) return json({ error: "Correo o contraseña incorrectos. Si antes entrabas con código, usa esa opción para crear tu contraseña." }, 401)
      return json({ token: await crearSesionCatalogo(account.id) })
    }

    if (request.method === "POST" && action === "auth/request") {
      const cedula = normalizarCedula(String(body.cedula || ""))
      const correo = normalizarCorreo(String(body.correo || ""))
      const nombre = String(body.nombre || "").trim()
      if (!/^[0-9A-Z]{8,20}$/.test(cedula) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || nombre.length < 2 || nombre.length > 120 || body.consentimiento !== true) {
        return json({ error: "Revisa cédula, nombre, correo y consentimiento" }, 400)
      }
      if (!obtenerEstadoCorreo().disponible) return json({ error: "El acceso por correo no está disponible ahora" }, 503)
      const ip = request.headers.get("x-catalogo-client-ip") || "unknown"
      const ipHash = createHash("sha256").update(ip.slice(0, 80)).digest("hex")
      const since = new Date(Date.now() - 60 * 60_000)
      const [byEmail, byIp] = await Promise.all([
        prisma.codigoAccesoCatalogo.count({ where: { correo, createdAt: { gte: since } } }),
        prisma.codigoAccesoCatalogo.count({ where: { ipHash, createdAt: { gte: since } } }),
      ])
      if (byEmail >= 3 || byIp >= 12) return json({ message: "Si los datos son válidos, recibirás un código. Inténtalo más tarde si no llega." })
      const code = String(randomInt(100000, 1000000))
      const challengeId = randomBytes(16).toString("hex")
      const challenge = await prisma.codigoAccesoCatalogo.create({
        data: { id: challengeId, cedulaNormalizada: cedula, correo, nombreIngresado: nombre, ipHash, codigoHash: hashCodigo(challengeId, code), venceEn: new Date(Date.now() + 10 * 60_000) },
      })
      const sent = await enviarCorreoTransaccional({ destinatario: correo, asunto: "Tu código de acceso a FarmaPOS Catálogo", mensaje: `Tu código de acceso es ${code}. Vence en 10 minutos. Si no lo solicitaste, ignora este mensaje.` })
      if (!sent.ok) {
        await prisma.codigoAccesoCatalogo.delete({ where: { id: challenge.id } })
        return json({ error: "No pudimos enviar el código. Intenta de nuevo." }, 503)
      }
      return json({ message: "Si los datos son válidos, recibirás un código.", challengeId: challenge.id })
    }

    if (request.method === "POST" && action === "auth/verify") {
      const challengeId = String(body.challengeId || "")
      const code = String(body.codigo || "")
      const password = typeof body.password === "string" ? body.password : ""
      if (password && (password.length < 8 || Buffer.byteLength(password) > 72)) return json({ error: "Usa una contraseña de al menos 8 caracteres y máximo 72 bytes" }, 400)
      if (!/^[a-z0-9]{20,40}$/.test(challengeId) || !/^\d{6}$/.test(code)) return json({ error: "Código inválido" }, 400)
      const challenge = await prisma.codigoAccesoCatalogo.findUnique({ where: { id: challengeId } })
      if (!challenge || challenge.consumidoEn || challenge.venceEn <= new Date() || challenge.intentos >= 5) return json({ error: "Código vencido o inválido" }, 400)
      const counted = await prisma.codigoAccesoCatalogo.updateMany({ where: { id: challenge.id, consumidoEn: null, intentos: { lt: 5 }, venceEn: { gt: new Date() } }, data: { intentos: { increment: 1 } } })
      if (counted.count !== 1) return json({ error: "Código vencido o inválido" }, 400)
      if (!timingSafeEqual(Buffer.from(hashCodigo(challenge.id, code), "hex"), Buffer.from(challenge.codigoHash, "hex"))) {
        return json({ error: "Código vencido o inválido" }, 400)
      }
      const used = await prisma.codigoAccesoCatalogo.updateMany({ where: { id: challenge.id, consumidoEn: null, intentos: { lt: 5 }, venceEn: { gt: new Date() } }, data: { consumidoEn: new Date() } })
      if (used.count !== 1) return json({ error: "Código vencido o inválido" }, 400)
      let account = await prisma.cuentaCatalogo.findUnique({ where: { correo: challenge.correo } })
      if (account && account.cedulaNormalizada !== challenge.cedulaNormalizada) return json({ error: "Este correo ya pertenece a otra cuenta" }, 409)
      if (!account) {
        const candidates = await prisma.cliente.findMany({
          where: { cedula: { in: cedulasEquivalentes(challenge.cedulaNormalizada) }, activo: true, esDatoPrueba: false },
          select: { id: true, correo: true }, take: 3,
        })
        const matched = candidates.length === 1 && normalizarCorreo(candidates[0].correo || "") === challenge.correo ? candidates[0] : null
        const existingLink = matched ? await prisma.cuentaCatalogo.findUnique({ where: { idCliente: matched.id } }) : null
        account = await prisma.cuentaCatalogo.create({
          data: { correo: challenge.correo, cedulaNormalizada: challenge.cedulaNormalizada, nombreIngresado: challenge.nombreIngresado, correoVerificadoEn: new Date(), consentimientoEn: new Date(), idCliente: existingLink ? null : matched?.id },
        })
      }
      if (!account.activa) return json({ error: "Cuenta inactiva" }, 403)
      const passwordHash = password ? await bcrypt.hash(password, 12) : undefined
      await prisma.$transaction(async tx => {
        await tx.cuentaCatalogo.update({ where: { id: account.id }, data: { correoVerificadoEn: new Date(), ...(passwordHash ? { passwordHash } : {}) } })
        if (passwordHash) await tx.sesionCatalogo.deleteMany({ where: { cuentaId: account.id } })
      })
      return json({ token: await crearSesionCatalogo(account.id) })
    }

    const cuenta = await cuentaPorSesion(request.headers.get("x-catalogo-session"))
    if (request.method === "POST" && action === "order-status") {
      const guestToken = String(body.invitadoToken || "")
      const guestHash = /^[a-f0-9]{64}$/.test(guestToken) ? hashToken(guestToken) : null
      if (!cuenta && !guestHash) return json({ orders: [] })
      const orders = await prisma.pedidoCatalogo.findMany({
        where: { OR: [...(cuenta ? [{ cuentaId: cuenta.id }] : []), ...(guestHash ? [{ cuentaId: null, invitadoHash: guestHash }] : [])] },
        orderBy: { createdAt: "desc" }, take: 50,
        select: { id: true, estado: true, listoEn: true, reservadoHasta: true, createdAt: true, total: true },
      })
      return json({ orders: orders.map(o => ({ ...o, estado: estadoPedido(o), total: Number(o.total) })) })
    }
    if (!cuenta && !(request.method === "POST" && action === "orders")) return unauthorized()

    if (cuenta && request.method === "POST" && (action === "reviews" || action === "restock")) {
      if (!await permitirIntentoCatalogo(request, action, cuenta.correo)) return json({ error: "Espera unos minutos e inténtalo de nuevo" }, 429)
      const result = action === "reviews" ? await publicarResena(cuenta, body) : await solicitarReposicion(cuenta, body)
      return json(result.error ? { error: result.error } : { ok: true }, result.status)
    }

    if (request.method === "POST" && action === "auth/logout") {
      const raw = request.headers.get("x-catalogo-session") || ""
      await prisma.sesionCatalogo.deleteMany({ where: { tokenHash: hashToken(raw) } })
      return json({ ok: true })
    }
    if (request.method === "GET" && action === "me" && cuenta) {
      return json({ nombre: cuenta.cliente?.nombreCompleto || cuenta.nombreIngresado, correo: cuenta.correo, cedula: cuenta.cedulaNormalizada, identidadVerificada: Boolean(cuenta.idCliente), correoVerificado: Boolean(cuenta.correoVerificadoEn) })
    }
    if (request.method === "GET" && action === "orders" && cuenta) {
      const orders = await prisma.pedidoCatalogo.findMany({ where: { cuentaId: cuenta.id }, orderBy: { createdAt: "desc" }, take: 50, include: { lineas: { include: { producto: { select: { nombre: true } } } } } })
      return json({ orders: orders.map(o => ({ id: o.id, fecha: o.createdAt, estado: estadoPedido(o), total: Number(o.total), reservadoHasta: o.reservadoHasta, productos: o.lineas.map(l => ({ nombre: l.producto.nombre, cantidad: l.cantidad, presentacion: l.tipoUnidad, precio: Number(l.precioUnitario) })) })) })
    }
    if (request.method === "GET" && action === "purchases" && cuenta) {
      const ventas = await prisma.venta.findMany({ where: comprasDeCuenta(cuenta), orderBy: { fecha: "desc" }, take: 50, select: { id: true, fecha: true, total: true, detalles: { select: { idProducto: true, cantidad: true, tipoUnidad: true, precioUnitario: true, producto: { select: { nombre: true } } } }, pedidoCatalogo: { select: { id: true } } } })
      return json({ purchases: ventas.map(v => ({ recibo: v.id, fecha: v.fecha, total: Number(v.total), origen: v.pedidoCatalogo ? "WEB" : "MOSTRADOR", productos: v.detalles.map(d => ({ idProducto: d.idProducto, nombre: d.producto.nombre, cantidad: d.cantidad, presentacion: d.tipoUnidad, precio: Number(d.precioUnitario) })) })), pendienteVerificacion: !cuenta.idCliente })
    }
    if (request.method === "POST" && action === "claims" && cuenta) {
      const receipt = Number(body.numeroRecibo)
      if (!Number.isInteger(receipt) || receipt < 1) return json({ error: "Número de recibo inválido" }, 400)
      const recent = await prisma.reclamoVentaCatalogo.count({ where: { cuentaId: cuenta.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60_000) } } })
      if (recent >= 5) return json({ error: "Límite de solicitudes alcanzado por hoy" }, 429)
      const claim = await prisma.reclamoVentaCatalogo.upsert({ where: { cuentaId_numeroRecibo: { cuentaId: cuenta.id, numeroRecibo: receipt } }, create: { cuentaId: cuenta.id, numeroRecibo: receipt }, update: {}, select: { id: true, estado: true } })
      return json({ claim })
    }
    if (request.method === "POST" && action === "orders") {
      const payment = catalogoPaymentSchema.safeParse({ metodoPago: body.metodoPago ?? "EFECTIVO", tarjetaUltimos4: body.tarjetaUltimos4, titularTarjeta: body.titularTarjeta })
      if (!payment.success) return json({ error: payment.error.issues[0].message }, 400)
      const nombreRetiro = String(body.nombreRetiro || cuenta?.cliente?.nombreCompleto || cuenta?.nombreIngresado || "").trim()
      const invitadoToken = String(body.invitadoToken || "")
      if (nombreRetiro.length < 2 || nombreRetiro.length > 120) return json({ error: "Indica el nombre de quien retirará el pedido" }, 400)
      if (!cuenta && !/^[a-f0-9]{64}$/.test(invitadoToken)) return json({ error: "Actualiza la página e intenta enviar tu pedido otra vez" }, 400)
      const requested = Array.isArray(body.lineas) ? body.lineas : []
      const solicitudId = String(body.solicitudId || "")
      if (!/^[a-zA-Z0-9_-]{16,100}$/.test(solicitudId) || requested.length < 1 || requested.length > 20) return json({ error: "Pedido inválido" }, 400)
      const previous = await prisma.pedidoCatalogo.findUnique({ where: { solicitudId } })
      if (previous) return (cuenta ? previous.cuentaId === cuenta.id : !previous.cuentaId && previous.invitadoHash === hashToken(invitadoToken)) ? json({ orderId: previous.id, nombreRetiro: previous.nombreRetiro, total: Number(previous.total) }) : json({ error: "Pedido inválido" }, 409)
      if (!await permitirIntentoCatalogo(request, "orders")) return json({ error: "Has enviado varios pedidos. Intenta de nuevo en 15 minutos." }, 429)
      const lineas = requested.map(l => ({ idProducto: Number(l?.idProducto), tipoUnidad: String(l?.tipoUnidad), cantidad: Number(l?.cantidad), precioEsperado: l?.precioEsperado }))
      if (lineas.some(l => !Number.isInteger(l.idProducto) || l.idProducto < 1 || l.idProducto > 2147483647 || !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > 99 || !["UNIDAD", "BLISTER", "CAJA"].includes(l.tipoUnidad))) return json({ error: "Revisa los productos y cantidades" }, 400)
      if (new Set(lineas.map(l => l.idProducto)).size !== lineas.length) return json({ error: "Producto repetido en el pedido" }, 400)
      const ids = [...new Set(lineas.map(l => l.idProducto))]
      const products = await prisma.producto.findMany({
        where: { ...tiendaProductoWhere, id: { in: ids } },
        include: { ofertasCatalogo: consultaOfertas() },
      })
      if (products.length !== ids.length) return json({ error: "Algún producto ya no está disponible" }, 409)
      const byId = new Map(products.map(p => [p.id, p]))
      const disponible = await disponibilidadCatalogo(products)
      const details = []
      for (const l of lineas) {
        const p = byId.get(l.idProducto)!
        const factor = unidadesPorPresentacion(p, l.tipoUnidad)
        const price = mejorOferta(p, l.tipoUnidad, p.ofertasCatalogo)?.precio ?? precioBase(p, l.tipoUnidad)
        if (!factor || factor < 1 || !price?.gt(0)) return json({ error: "Cambió una presentación. Revisa el carrito." }, 409)
        if (l.precioEsperado !== undefined && (typeof l.precioEsperado !== "number" || !price.eq(l.precioEsperado))) {
          return json({ error: "Cambió un precio. Revisa el carrito antes de enviar el pedido." }, 409)
        }
        const units = factor * l.cantidad
        if (units > (disponible.get(p.id) || 0)) return json({ error: "Cambió la disponibilidad. Revisa el carrito." }, 409)
        details.push({ idProducto: p.id, tipoUnidad: l.tipoUnidad, cantidad: l.cantidad, unidades: units, precioUnitario: price, subtotal: price.mul(l.cantidad) })
      }
      const total = details.reduce((sum, l) => sum.add(l.subtotal), new Prisma.Decimal(0))
      let order
      try {
        order = await prisma.pedidoCatalogo.create({ data: { cuentaId: cuenta?.id, nombreRetiro, invitadoHash: cuenta ? null : hashToken(invitadoToken), solicitudId, total, metodoPago: payment.data.metodoPago, tarjetaUltimos4: payment.data.tarjetaUltimos4 || null, titularTarjeta: payment.data.titularTarjeta || null, lineas: { create: details } }, select: { id: true } })
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error
        const existing = await prisma.pedidoCatalogo.findUnique({ where: { solicitudId } })
        if (!existing || (cuenta ? existing.cuentaId !== cuenta.id : existing.cuentaId || existing.invitadoHash !== hashToken(invitadoToken))) {
          return json({ error: "Pedido inválido" }, 409)
        }
        return json({ orderId: existing.id, nombreRetiro: existing.nombreRetiro, total: Number(existing.total) })
      }
      return json({ orderId: order.id, nombreRetiro, total: Number(total) }, 201)
    }
    return json({ error: "Ruta no encontrada" }, 404)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return json({ error: "La solicitud ya fue registrada. Intenta de nuevo." }, 409)
    console.error("Catalogo bridge:", error)
    return json({ error: "No se pudo completar la solicitud" }, 500)
  }
}

export const GET = handle
export const POST = handle
