/* Prueba de integración real. Ejecutar únicamente contra una base local aislada
 * y dos servidores locales con las mismas variables de entorno. */
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

const database = new URL(process.env.DATABASE_URL || "http://invalid")
if (!["localhost", "127.0.0.1"].includes(database.hostname) || database.pathname !== "/farmapos_recepcion_test") throw new Error("Usa exclusivamente la base local farmapos_recepcion_test")
const source = process.env.TEST_SOURCE_URL || "http://localhost:3000"
const site = process.env.TEST_CATALOG_URL || "http://localhost:3001"
for (const url of [source, site]) if (!/^http:\/\/localhost:\d+$/.test(url)) throw new Error("Solo servidores locales")
const prisma = new PrismaClient()
const suffix = randomUUID().slice(0, 8)
const password = "Prueba-Local-2026!"
let checks = 0
function ok(condition, message) { assert.ok(condition, message); checks++ }
async function call(base, path, method = "GET", body, cookie) {
  const response = await fetch(`${base}${path}`, { method, redirect: "manual", headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const text = await response.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  return { status: response.status, data, cookie: response.headers.getSetCookie().map(c => c.split(";")[0]).join("; "), headers: response.headers }
}
async function expect(base, path, method, body, cookie, status) {
  const result = await call(base, path, method, body, cookie)
  assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(result.data).slice(0, 500)}`); checks++
  return result
}
async function main() {
  const users = {}
  for (const nombre of ["ADMIN", "RECEPCIONISTA", "EMPLEADO", "DOCTOR"]) {
    const role = await prisma.rol.upsert({ where: { nombre }, update: {}, create: { nombre } })
    const correo = `${nombre.toLowerCase()}-${suffix}@test.invalid`
    const user = await prisma.usuario.create({ data: { nombreCompleto: `${nombre} local`, correo, passwordHash: await bcrypt.hash(password, 10), idRol: role.id, esDatoPrueba: true } })
    const login = await expect(source, "/api/auth/login", "POST", { correo, password }, null, 200)
    users[nombre] = { ...user, cookie: login.cookie }
  }
  const admin = users.ADMIN.cookie
  const reception = users.RECEPCIONISTA.cookie
  const roles = await expect(source, "/api/usuarios/roles", "GET", null, admin, 200)
  ok(roles.data.some(r => r.nombre === "RECEPCIONISTA"), "Rol seleccionable por su ID real")
  await expect(source, "/api/usuarios/roles", "GET", null, reception, 403)
  const home = await call(source, "/", "GET", null, reception)
  ok(home.headers.get("location")?.endsWith("/citas"), "Recepción inicia en citas")
  for (const path of ["/api/pacientes", "/api/clinica/atenciones", "/api/clinica/recetas", "/api/ventas", "/api/usuarios", "/api/admin/catalogo?section=orders", "/api/reportes", "/api/dashboard/resumen", "/api/clientes", "/api/servicios-podologia"]) await expect(source, path, "GET", null, reception, 403)
  await expect(source, "/api/ia/chat", "POST", { messages: [{ role: "user", content: "Lista pacientes" }] }, reception, 403)
  await expect(source, "/api/clinica/citas", "GET", null, users.EMPLEADO.cookie, 403)
  await expect(source, "/api/agenda/pacientes", "GET", null, users.EMPLEADO.cookie, 403)
  const patient = await expect(source, "/api/agenda/pacientes", "POST", { nombreCompleto: `Paciente agenda ${suffix}`, telefono: `55${Date.now().toString().slice(-6)}`, cedula: `AG-${suffix}` }, reception, 201)
  ok(!("saldoFavor" in patient.data) && !("datosClinicos" in patient.data), "Registro mínimo sin expediente ni finanzas")
  const future = new Date(Date.now() + 5 * 24 * 60 * 60_000).toISOString()
  const payload = { idCliente: patient.data.id, fecha: future, motivo: "Control podológico", estado: "PENDIENTE" }
  const concurrent = await Promise.all([call(source, "/api/clinica/citas", "POST", payload, reception), call(source, "/api/clinica/citas", "POST", payload, reception)])
  assert.deepEqual(concurrent.map(r => r.status).sort(), [201, 409]); checks++
  const appointment = concurrent.find(r => r.status === 201).data
  await expect(source, "/api/clinica/citas", "POST", { ...payload, fecha: "2020-01-01T10:00:00-06:00" }, reception, 400)
  await expect(source, "/api/clinica/citas", "POST", { ...payload, estado: "COMPLETADA" }, reception, 400)
  const appointments = await expect(source, "/api/clinica/citas", "GET", null, reception, 200)
  ok(appointments.data.every(c => !Object.hasOwn(c, "atencion") && !Object.hasOwn(c.cliente, "saldoFavor")), "La agenda no expone recetas, consultas ni saldo")
  await expect(source, "/api/clinica/citas", "PUT", { id: appointment.id, estado: "COMPLETADA" }, reception, 403)
  await expect(source, "/api/clinica/citas", "PUT", { id: appointment.id, estado: "CANCELADA" }, reception, 200)
  await expect(source, "/api/clinica/citas", "PUT", { id: appointment.id, estado: "CANCELADA" }, reception, 409)
  console.log("OK: rol, aislamiento clínico, paciente, reserva concurrente y cancelación")

  const category = await prisma.categoriaProducto.create({ data: { nombre: `Catálogo local ${suffix}` } })
  const product = await prisma.producto.create({ data: { nombre: `Producto local ${suffix}`, idCategoria: category.id, precioCompra: 10, precioVenta: 25, stockActual: 100, publicadoWeb: true, ventaLibreWeb: true } })
  await prisma.lote.create({ data: { idProducto: product.id, codigoLote: `LOCAL-${suffix}`, stockInicial: 100, stockActual: 100, costoCompra: 10, fechaVencimiento: new Date(Date.now() + 365 * 24 * 60 * 60_000) } })
  const orderPayload = { solicitudId: `order_${randomUUID()}`, nombreRetiro: "Ana Retiro", metodoPago: "TARJETA", tarjetaUltimos4: "0042", titularTarjeta: "Ana Pérez", lineas: [{ idProducto: product.id, cantidad: 2, tipoUnidad: "UNIDAD" }] }
  for (const invalid of [
    { tarjetaUltimos4: "4111111111111111" }, { tarjetaUltimos4: "12a4" }, { titularTarjeta: "" },
    { metodoPago: "EFECTIVO" }, { metodoPago: "RETIRO" },
  ]) await expect(site, "/api/gateway/orders", "POST", { ...orderPayload, ...invalid }, null, 400)
  const order = await expect(site, "/api/gateway/orders", "POST", orderPayload, null, 201)
  const guest = order.cookie
  ok(guest.includes("farmapos_catalogo_guest="), "El invitado conserva una cookie de seguimiento")
  ok(order.headers.get("set-cookie").includes("HttpOnly"), "El token no es accesible desde JavaScript")
  const duplicate = await expect(site, "/api/gateway/orders", "POST", orderPayload, guest, 200)
  assert.equal(duplicate.data.orderId, order.data.orderId); checks++
  await expect(site, "/api/gateway/orders", "POST", orderPayload, null, 409)
  const stored = await prisma.pedidoCatalogo.findUnique({ where: { id: order.data.orderId } })
  assert.equal(stored.tarjetaUltimos4, "0042"); assert.equal(stored.titularTarjeta, "Ana Pérez"); assert.equal(stored.metodoPago, "TARJETA"); checks += 3
  const patchOrder = async (action, id = order.data.orderId) => expect(source, "/api/admin/catalogo", "PATCH", { action, orderId: id }, admin, 200)
  await patchOrder("order-confirm"); await patchOrder("order-ready")
  const notice = await expect(site, "/api/gateway/notifications", "GET", null, guest, 200)
  ok(notice.data.orders.some(o => o.id === order.data.orderId && o.estado === "LISTO" && o.listoEn), "El invitado recibe el aviso de listo")
  ok(!JSON.stringify(notice.data).includes("0042") && !JSON.stringify(notice.data).includes("Ana Pérez"), "Los avisos no exponen tarjeta")
  const stranger = await expect(site, "/api/gateway/notifications", "GET", null, null, 200)
  ok(!stranger.data.orders.length, "Otro navegador no ve el pedido")
  const sale = await expect(source, "/api/admin/catalogo/entregar", "POST", { orderId: order.data.orderId, metodoPago: "TARJETA" }, admin, 201)
  assert.equal(sale.data.canalVenta, "WEB"); assert.equal(sale.data.tarjetaUltimos4, "0042"); checks += 2
  await expect(source, "/api/admin/catalogo/entregar", "POST", { orderId: order.data.orderId, metodoPago: "TARJETA" }, admin, 409)
  const afterDelivery = await call(site, "/api/gateway/notifications", "GET", null, guest)
  ok(afterDelivery.data.orders.find(o => o.id === order.data.orderId).estado === "ENTREGADO", "El aviso se retira después de entregar")

  const physical = await expect(source, "/api/ventas", "POST", { metodoPago: "EFECTIVO", detalles: [{ idProducto: product.id, cantidad: 1, precioUnitario: 25, tipoUnidad: "UNIDAD" }], canalVenta: "WEB" }, admin, 201)
  assert.equal(physical.data.canalVenta, "FISICA"); checks++
  const webSales = await expect(source, "/api/ventas?canal=WEB&metodoPago=TARJETA", "GET", null, admin, 200)
  ok(webSales.data.some(v => v.id === sale.data.id) && webSales.data.every(v => v.canalVenta === "WEB" && v.metodoPago === "TARJETA"), "Filtrado real por canal y pago")
  const physicalSales = await expect(source, "/api/ventas?canal=FISICA&metodoPago=EFECTIVO", "GET", null, admin, 200)
  ok(physicalSales.data.some(v => v.id === physical.data.id) && !physicalSales.data.some(v => v.id === sale.data.id), "Mostrador y web se contabilizan por separado")
  const signup = await expect(site, "/api/gateway/auth/register", "POST", { nombre: "Cuenta local", cedula: `1234${Date.now().toString().slice(-10)}`, correo: `catalogo-${suffix}@test.invalid`, password, consentimiento: true }, null, 201)
  const accountOrder = await expect(site, "/api/gateway/orders", "POST", { ...orderPayload, solicitudId: `account_${randomUUID()}`, metodoPago: "TRANSFERENCIA", tarjetaUltimos4: undefined, titularTarjeta: undefined }, signup.cookie, 201)
  await patchOrder("order-confirm", accountOrder.data.orderId); await patchOrder("order-ready", accountOrder.data.orderId)
  const accountNotices = await expect(site, "/api/gateway/notifications", "GET", null, signup.cookie, 200)
  ok(accountNotices.data.orders.some(o => o.id === accountOrder.data.orderId && o.estado === "LISTO"), "Aviso para cuenta autenticada")
  const otherOrder = await expect(site, "/api/gateway/orders", "POST", { ...orderPayload, solicitudId: `other_${randomUUID()}` }, guest, 201)
  await patchOrder("order-confirm", otherOrder.data.orderId)
  const cashDelivery = await expect(source, "/api/admin/catalogo/entregar", "POST", { orderId: otherOrder.data.orderId, metodoPago: "EFECTIVO" }, admin, 201)
  ok(cashDelivery.data.tarjetaUltimos4 === null && cashDelivery.data.titularTarjeta === null, "Cambiar a efectivo elimina la referencia de tarjeta de la venta")
  const stock = await prisma.producto.findUnique({ where: { id: product.id } })
  assert.equal(stock.stockActual, 95); checks++
  await expect(source, "/api/ia/ocr", "POST", {}, admin, 404)
  await expect(source, "/api/compras/recomendaciones", "GET", null, admin, 404)
  await mkdir("tmp", { recursive: true })
  await writeFile("tmp/recepcion-web-fixture.json", JSON.stringify({ source, site, adminEmail: users.ADMIN.correo, receptionEmail: users.RECEPCIONISTA.correo, password, patientId: patient.data.id, productId: product.id, guestCookie: guest, accountCookie: signup.cookie, readyAccountOrder: accountOrder.data.orderId, suffix }))
  console.log(`OK: ${checks} comprobaciones de API y persistencia; tarjeta opcional, invitado/cuenta, aviso listo, cobro único, FEFO y filtros`)
}
try { await main() } finally { await prisma.$disconnect() }
