import assert from "node:assert/strict"
import net from "node:net"
import bcrypt from "bcryptjs"
import { createHash, randomInt } from "node:crypto"
import { PrismaClient } from "@prisma/client"

if (!process.env.DATABASE_URL?.includes("farmapos_catalogo_clean") && !process.env.DATABASE_URL?.includes("schema=catalogo_acceso_test")) throw new Error("Esta prueba solo funciona en la base o esquema aislado del catálogo")
const prisma = new PrismaClient()
const source = process.env.TEST_SOURCE_URL || "http://localhost:3000"
const site = process.env.TEST_CATALOG_URL || "http://localhost:3001"
const messages = []
const testIp = `2001:db8:${randomInt(65536).toString(16)}:${randomInt(65536).toString(16)}::1`

const smtp = net.createServer(socket => {
  socket.write("220 localhost ESMTP test\r\n")
  let buffer = "", data = "", receiving = false, authStep = 0
  socket.on("data", chunk => {
    buffer += chunk.toString()
    while (buffer.includes("\n")) {
      const index = buffer.indexOf("\n")
      const line = buffer.slice(0, index).replace(/\r$/, "")
      buffer = buffer.slice(index + 1)
      if (receiving) {
        if (line === ".") { messages.push(data); data = ""; receiving = false; socket.write("250 queued\r\n") }
        else data += `${line}\n`
      } else if (authStep === 1) { authStep = 2; socket.write("334 UGFzc3dvcmQ6\r\n") }
      else if (authStep === 2) { authStep = 0; socket.write("235 authenticated\r\n") }
      else if (/^EHLO/i.test(line)) socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n")
      else if (/^AUTH PLAIN/i.test(line)) socket.write("235 authenticated\r\n")
      else if (/^AUTH LOGIN/i.test(line)) { authStep = 1; socket.write("334 VXNlcm5hbWU6\r\n") }
      else if (/^DATA/i.test(line)) { receiving = true; socket.write("354 send data\r\n") }
      else if (/^QUIT/i.test(line)) { socket.write("221 bye\r\n"); socket.end() }
      else socket.write("250 ok\r\n")
    }
  })
})

async function call(base, path, method = "GET", body, cookie) {
  const response = await fetch(`${base}${path}`, { method, headers: { "x-forwarded-for": testIp, ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] }
}

async function requestLogin(cedula, correo, nombre) {
  const { challengeId, code } = await requestCode(cedula, correo, nombre)
  const verify = await call(site, "/api/gateway/auth/verify", "POST", { challengeId, codigo: code })
  assert.equal(verify.status, 200, JSON.stringify(verify.data))
  assert.ok(verify.cookie)
  return verify.cookie
}

async function requestCode(cedula, correo, nombre) {
  const before = messages.length
  const start = await call(site, "/api/gateway/auth/request", "POST", { cedula, correo, nombre, consentimiento: true })
  assert.equal(start.status, 200, JSON.stringify(start.data))
  assert.ok(start.data.challengeId)
  for (let i = 0; i < 30 && messages.length === before; i++) await new Promise(resolve => setTimeout(resolve, 100))
  const code = messages.at(-1)?.match(/acceso es\s+(\d{6})/i)?.[1]
  assert.ok(code, "No llegó un código al SMTP de prueba")
  return { challengeId: start.data.challengeId, code }
}

async function main() {
  await new Promise((resolve, reject) => smtp.once("error", reject).listen(2525, "127.0.0.1", resolve))
  const suffix = String(Date.now()).slice(-10)
  const cedula = `1234${suffix}`
  const newCedula = `5678${suffix}`
  const existingEmail = `cliente-${suffix}@test.invalid`
  const newEmail = `nuevo-${suffix}@test.invalid`
  const adminEmail = `admin-${suffix}@test.invalid`
  const role = await prisma.rol.upsert({ where: { nombre: "ADMIN" }, create: { nombre: "ADMIN" }, update: {} })
  const admin = await prisma.usuario.create({ data: { nombreCompleto: "Administrador de prueba", correo: adminEmail, passwordHash: await bcrypt.hash(`Test-${suffix}`, 10), idRol: role.id, esDatoPrueba: true } })
  const category = await prisma.categoriaProducto.create({ data: { nombre: `Venta libre prueba ${suffix}`, esDatoPrueba: true } })
  const product = await prisma.producto.create({ data: { nombre: `Suero oral de prueba ${suffix}`, idCategoria: category.id, precioCompra: 10, precioVenta: 25, stockActual: 30, publicadoWeb: true, ventaLibreWeb: true } })
  const hidden = await prisma.producto.create({ data: { nombre: `Oculto ${suffix}`, idCategoria: category.id, precioCompra: 10, precioVenta: 30, stockActual: 10 } })
  await prisma.lote.create({ data: { idProducto: product.id, codigoLote: `TEST-${suffix}`, stockInicial: 30, stockActual: 30, costoCompra: 10, fechaVencimiento: new Date(Date.now() + 365 * 24 * 60 * 60_000) } })
  const client = await prisma.cliente.create({ data: { nombreCompleto: "Cliente de prueba", cedula, correo: existingEmail, tipoPerfil: "FARMACIA", esDatoPrueba: false } })
  const linkedSale = await prisma.venta.create({ data: { idCliente: client.id, idUsuario: admin.id, total: 25, metodoPago: "EFECTIVO", detalles: { create: { idProducto: product.id, cantidad: 1, precioUnitario: 25, subtotal: 25 } } } })
  const anonymousSale = await prisma.venta.create({ data: { idUsuario: admin.id, total: 25, metodoPago: "EFECTIVO", detalles: { create: { idProducto: product.id, cantidad: 1, precioUnitario: 25, subtotal: 25 } } } })

  const publicProducts = await call(site, "/api/gateway/products")
  assert.equal(publicProducts.status, 200, JSON.stringify(publicProducts.data))
  assert.ok(publicProducts.data.products.some(p => p.id === product.id))
  assert.ok(!publicProducts.data.products.some(p => p.id === hidden.id))
  assert.ok(!JSON.stringify(publicProducts.data).includes("precioCompra"))
  assert.equal((await call(site, "/api/gateway/purchases")).status, 401)

  const signup = { nombre: "Cuenta con contraseña", cedula: `1122${suffix}`, correo: `password-${suffix}@test.invalid`, password: `Clave-${suffix}`, consentimiento: true }
  const registered = await call(site, "/api/gateway/auth/register", "POST", signup)
  assert.equal(registered.status, 201, JSON.stringify(registered.data))
  assert.ok(registered.cookie)
  assert.equal(registered.data.token, undefined, "El token no debe llegar al navegador")
  assert.equal((await call(site, "/api/gateway/auth/register", "POST", signup)).status, 409)
  assert.equal((await call(site, "/api/gateway/auth/login", "POST", { correo: signup.correo, password: "Incorrecta" })).status, 401)
  const passwordLogin = await call(site, "/api/gateway/auth/login", "POST", { correo: signup.correo.toUpperCase(), password: signup.password })
  assert.equal(passwordLogin.status, 200, JSON.stringify(passwordLogin.data))
  const passwordMe = await call(site, "/api/gateway/me", "GET", undefined, passwordLogin.cookie)
  assert.equal(passwordMe.data.correoVerificado, false)
  assert.equal(passwordMe.data.identidadVerificada, false)
  const unverifiedSignup = await call(site, "/api/gateway/auth/register", "POST", { ...signup, correo: existingEmail, cedula })
  assert.equal(unverifiedSignup.status, 201)
  assert.deepEqual((await call(site, "/api/gateway/purchases", "GET", undefined, unverifiedSignup.cookie)).data.purchases, [], "El registro sin verificar correo no debe vincular compras ajenas")

  const guestPayload = { solicitudId: `invitado_${suffix}_abcdefgh`, nombreRetiro: "María Retiro de prueba", invitadoToken: "ab".repeat(32), lineas: [{ idProducto: product.id, tipoUnidad: "UNIDAD", cantidad: 1 }] }
  assert.equal((await call(site, "/api/gateway/orders", "POST", { ...guestPayload, nombreRetiro: " " })).status, 400)
  const guest = await call(site, "/api/gateway/orders", "POST", guestPayload)
  assert.equal(guest.status, 201, JSON.stringify(guest.data))
  assert.equal(guest.data.nombreRetiro, guestPayload.nombreRetiro)
  assert.equal(guest.data.total, 25)
  const guestSaved = await prisma.pedidoCatalogo.findUnique({ where: { id: guest.data.orderId } })
  assert.equal(guestSaved.cuentaId, null)
  assert.notEqual(guestSaved.invitadoHash, guestPayload.invitadoToken)
  assert.equal((await call(site, "/api/gateway/orders", "POST", guestPayload, guest.cookie)).data.orderId, guest.data.orderId)
  assert.equal((await call(site, "/api/gateway/orders", "POST", guestPayload)).status, 409)
  assert.equal((await call(site, "/api/gateway/orders")).status, 401)
  // El registro sin verificar se elimina solo de esta base de pruebas para probar el acceso anterior.
  await prisma.cuentaCatalogo.delete({ where: { correo: existingEmail } })

  let customerCookie = await requestLogin(cedula, existingEmail, "Cliente de prueba")
  const me = await call(site, "/api/gateway/me", "GET", undefined, customerCookie)
  assert.equal(me.data.identidadVerificada, true)
  const passwordCode = await requestCode(cedula, existingEmail, "Cliente de prueba")
  const activatedPassword = `Nueva-${suffix}`
  const activate = await call(site, "/api/gateway/auth/verify", "POST", { challengeId: passwordCode.challengeId, codigo: passwordCode.code, password: activatedPassword })
  assert.equal(activate.status, 200, JSON.stringify(activate.data))
  assert.equal((await call(site, "/api/gateway/me", "GET", undefined, customerCookie)).status, 401, "Cambiar la contraseña debe cerrar las sesiones anteriores")
  customerCookie = activate.cookie
  const replayCode = await call(site, "/api/gateway/auth/verify", "POST", { challengeId: passwordCode.challengeId, codigo: passwordCode.code })
  assert.equal(replayCode.status, 400)
  assert.equal((await call(site, "/api/gateway/auth/login", "POST", { correo: existingEmail, password: activatedPassword })).status, 200)
  const purchases = await call(site, "/api/gateway/purchases", "GET", undefined, customerCookie)
  assert.deepEqual(purchases.data.purchases.map(p => p.recibo), [linkedSale.id])
  const mismatchedCookie = await requestLogin(cedula, `otro-${suffix}@test.invalid`, "Otro correo")
  const mismatchedMe = await call(site, "/api/gateway/me", "GET", undefined, mismatchedCookie)
  assert.equal(mismatchedMe.data.identidadVerificada, false)
  assert.deepEqual((await call(site, "/api/gateway/purchases", "GET", undefined, mismatchedCookie)).data.purchases, [])
  const expired = await requestCode(`9012${suffix}`, `vencido-${suffix}@test.invalid`, "Código vencido")
  await prisma.codigoAccesoCatalogo.update({ where: { id: expired.challengeId }, data: { venceEn: new Date(Date.now() - 1000) } })
  const expiredVerify = await call(site, "/api/gateway/auth/verify", "POST", { challengeId: expired.challengeId, codigo: expired.code })
  assert.equal(expiredVerify.status, 400)
  assert.equal(expiredVerify.cookie, undefined)
  const order = await call(site, "/api/gateway/orders", "POST", { solicitudId: `testorder_${suffix}_abcdefgh`, lineas: [{ idProducto: product.id, tipoUnidad: "UNIDAD", cantidad: 2 }] }, customerCookie)
  assert.equal(order.status, 201, JSON.stringify(order.data))
  const staff = await call(source, "/api/auth/login", "POST", { correo: adminEmail, password: `Test-${suffix}` })
  assert.equal(staff.status, 200, JSON.stringify(staff.data))
  const staffCookie = staff.cookie
  const accountOrder = await call(site, "/api/gateway/orders", "POST", { solicitudId: `account_${suffix}_abcdefgh`, nombreRetiro: "Retiro de cuenta nueva", lineas: [{ idProducto: product.id, tipoUnidad: "UNIDAD", cantidad: 1 }] }, passwordLogin.cookie)
  assert.equal(accountOrder.status, 201, JSON.stringify(accountOrder.data))
  assert.equal((await call(source, "/api/admin/catalogo", "PATCH", { action: "order-confirm", orderId: accountOrder.data.orderId }, staffCookie)).status, 200)
  const accountDeliver = await call(source, "/api/admin/catalogo/entregar", "POST", { orderId: accountOrder.data.orderId, metodoPago: "EFECTIVO" }, staffCookie)
  assert.equal(accountDeliver.status, 201, JSON.stringify(accountDeliver.data))
  const accountPurchases = await call(site, "/api/gateway/purchases", "GET", undefined, passwordLogin.cookie)
  assert.equal(accountPurchases.data.purchases.length, 1)
  assert.equal(accountPurchases.data.purchases[0].origen, "WEB")
  const adminOrders = await call(source, "/api/admin/catalogo?section=orders", "GET", undefined, staffCookie)
  assert.equal(adminOrders.status, 200, JSON.stringify(adminOrders.data))
  assert.ok(adminOrders.data.orders.some(o => o.id === guest.data.orderId && o.nombre === guestPayload.nombreRetiro && o.cuentaId === null))
  const guestConfirm = await call(source, "/api/admin/catalogo", "PATCH", { action: "order-confirm", orderId: guest.data.orderId }, staffCookie)
  assert.equal(guestConfirm.status, 200, JSON.stringify(guestConfirm.data))
  const guestDelivery = await call(source, "/api/admin/catalogo/entregar", "POST", { orderId: guest.data.orderId, metodoPago: "EFECTIVO" }, staffCookie)
  assert.equal(guestDelivery.status, 201, JSON.stringify(guestDelivery.data))
  const guestDelivered = await prisma.pedidoCatalogo.findUnique({ where: { id: guest.data.orderId }, include: { venta: true } })
  assert.equal(guestDelivered.estado, "ENTREGADO")
  assert.equal(guestDelivered.venta.idCliente, null)
  assert.equal((await call(source, "/api/admin/catalogo/entregar", "POST", { orderId: guest.data.orderId, metodoPago: "EFECTIVO" }, staffCookie)).status, 409)
  const confirm = await call(source, "/api/admin/catalogo", "PATCH", { action: "order-confirm", orderId: order.data.orderId }, staffCookie)
  assert.equal(confirm.status, 200, JSON.stringify(confirm.data))
  const ready = await call(source, "/api/admin/catalogo", "PATCH", { action: "order-ready", orderId: order.data.orderId }, staffCookie)
  assert.equal(ready.status, 200, JSON.stringify(ready.data))
  const deliver = await call(source, "/api/admin/catalogo/entregar", "POST", { orderId: order.data.orderId, metodoPago: "EFECTIVO" }, staffCookie)
  assert.equal(deliver.status, 201, JSON.stringify(deliver.data))
  assert.equal((await call(source, "/api/admin/catalogo/entregar", "POST", { orderId: order.data.orderId, metodoPago: "EFECTIVO" }, staffCookie)).status, 409)
  const afterDelivery = await call(site, "/api/gateway/purchases", "GET", undefined, customerCookie)
  assert.ok(afterDelivery.data.purchases.some(p => p.origen === "WEB"))

  const claim = await call(site, "/api/gateway/claims", "POST", { numeroRecibo: anonymousSale.id }, customerCookie)
  assert.equal(claim.status, 200, JSON.stringify(claim.data))
  const resolved = await call(source, "/api/admin/catalogo", "PATCH", { action: "claim-resolve", claimId: claim.data.claim.id, aprobar: true, reciboYDocumentoComprobados: true }, staffCookie)
  assert.equal(resolved.status, 200, JSON.stringify(resolved.data))
  assert.ok((await call(site, "/api/gateway/purchases", "GET", undefined, customerCookie)).data.purchases.some(p => p.recibo === anonymousSale.id))

  const newCookie = await requestLogin(newCedula, newEmail, "Cliente nuevo")
  const newMe = await call(site, "/api/gateway/me", "GET", undefined, newCookie)
  assert.equal(newMe.data.identidadVerificada, false)
  assert.deepEqual((await call(site, "/api/gateway/purchases", "GET", undefined, newCookie)).data.purchases, [])
  const accounts = await prisma.cuentaCatalogo.findMany({ where: { correo: newEmail } })
  const link = await call(source, "/api/admin/catalogo", "PATCH", { action: "link-account", accountId: accounts[0].id, documentoComprobado: true }, staffCookie)
  assert.equal(link.status, 200, JSON.stringify(link.data))

  const storePath = "/api/admin/catalogo/tienda"
  assert.equal((await call(source, storePath)).status, 401)
  assert.equal((await call(source, storePath, "POST", { action: "collection", titulo: "Ocultos", productoIds: [hidden.id], orden: 0, visible: true }, staffCookie)).status, 400)
  assert.equal((await call(source, storePath, "POST", { action: "collection", titulo: "Colección de prueba", productoIds: [product.id], orden: 0, visible: true }, staffCookie)).status, 200)
  const pickup = await call(source, storePath, "POST", { action: "pickup", direccion: "Dirección de prueba", horario: "Lunes a sábado", mapa: "https://example.test/mapa" }, staffCookie)
  assert.equal(pickup.status, 200, JSON.stringify(pickup.data))
  const offer = await call(source, storePath, "POST", { action: "offer", productoId: product.id, presentacion: "UNIDAD", precio: 18, inicio: new Date(Date.now() - 60_000).toISOString(), fin: new Date(Date.now() + 600_000).toISOString() }, staffCookie)
  assert.equal(offer.status, 200, JSON.stringify(offer.data))
  const storefront = (await call(site, "/api/gateway/products")).data
  assert.equal(storefront.products.find(p => p.id === product.id).ofertas.UNIDAD.precio, 18)
  assert.equal(storefront.retiro.direccion, "Dirección de prueba")
  assert.ok(storefront.colecciones.some(c => c.productoIds.includes(product.id)))
  const cart = { nombreRetiro: "Prueba precio", solicitudId: `tienda_${suffix}_abcdefgh`, lineas: [{ idProducto: product.id, tipoUnidad: "UNIDAD", cantidad: 1, precioEsperado: 25 }] }
  const guestSession = await call(site, "/api/gateway/guest")
  assert.ok(guestSession.cookie)
  assert.equal((await call(site, "/api/gateway/orders", "POST", cart, guestSession.cookie)).status, 409)
  cart.lineas[0].precioEsperado = 18
  const retries = await Promise.all([1, 2].map(() => call(site, "/api/gateway/orders", "POST", cart, guestSession.cookie)))
  assert.ok(retries.every(r => [200, 201].includes(r.status) && r.data.total === 18))
  assert.equal(retries[0].data.orderId, retries[1].data.orderId)
  assert.equal((await call(site, "/api/gateway/notifications")).data.orders.length, 0)
  assert.ok((await call(site, "/api/gateway/notifications", "GET", undefined, guestSession.cookie)).data.orders.some(o => o.id === retries[0].data.orderId))
  await prisma.ofertaCatalogo.updateMany({ where: { productoId: product.id }, data: { fin: new Date(Date.now() - 1000) } })
  assert.equal((await call(site, "/api/gateway/orders", "POST", { ...cart, solicitudId: cart.solicitudId + "_expired" }, guestSession.cookie)).status, 409)
  assert.equal((await call(site, "/api/gateway/products")).data.products.find(p => p.id === product.id).ofertas.UNIDAD, undefined)

  const review = { productoId: product.id, estrellas: 5, comentario: "Reseña de una compra verificada" }
  assert.equal((await call(site, "/api/gateway/reviews", "POST", review, newCookie)).status, 403)
  assert.equal((await call(site, "/api/gateway/reviews", "POST", review, customerCookie)).status, 201)
  assert.equal((await call(site, "/api/gateway/reviews/" + product.id)).data.reviews.length, 0)
  const moderation = (await call(source, storePath, "GET", undefined, staffCookie)).data.resenas.find(r => r.comentario === review.comentario)
  assert.ok(moderation)
  assert.equal((await call(source, storePath, "POST", { action: "review", id: moderation.id, estado: "APROBADA" }, staffCookie)).status, 200)
  assert.equal((await call(site, "/api/gateway/reviews/" + product.id)).data.reviews[0].estrellas, 5)

  const empty = await prisma.producto.create({ data: { nombre: `Reposición de prueba ${suffix}`, idCategoria: category.id, precioCompra: 10, precioVenta: 25, publicadoWeb: true, ventaLibreWeb: true } })
  const notice = { productoId: empty.id, presentacion: "UNIDAD" }
  assert.equal((await call(site, "/api/gateway/restock", "POST", notice, passwordLogin.cookie)).status, 403)
  assert.equal((await call(site, "/api/gateway/restock", "POST", notice, customerCookie)).status, 201)
  await prisma.lote.create({ data: { idProducto: empty.id, codigoLote: `REP-${suffix}`, stockInicial: 6, stockActual: 6, costoCompra: 10 } })
  await prisma.producto.update({ where: { id: empty.id }, data: { stockActual: 6 } })
  if (process.env.TEST_CATALOG_CRON_SECRET) {
    const before = messages.length
    const run = () => fetch(source + "/api/cron/catalogo-reposicion", { headers: { Authorization: "Bearer " + process.env.TEST_CATALOG_CRON_SECRET } })
    assert.equal((await fetch(source + "/api/cron/catalogo-reposicion")).status, 401)
    assert.equal((await (await run()).json()).enviados, 1)
    assert.equal((await (await run()).json()).enviados, 0)
    assert.equal(messages.length, before + 1)
  }

  const rateKey = `auth:correo:${createHash("sha256").update(signup.correo).digest("hex")}`
  await prisma.intentoAccesoCatalogo.createMany({ data: Array.from({ length: 10 }, () => ({ clave: rateKey })) })
  assert.equal((await call(site, "/api/gateway/auth/login", "POST", { correo: signup.correo, password: signup.password })).status, 429)
  console.log("Catálogo: acceso, privacidad, retiro, reintentos, recibos, colecciones, ofertas vigentes y vencidas, reseñas verificadas y reposición comprobados en base aislada")
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await prisma.$disconnect(); smtp.close() })
