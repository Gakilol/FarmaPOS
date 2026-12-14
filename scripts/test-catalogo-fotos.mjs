import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import vm from "node:vm"
import ts from "typescript"

const require = createRequire(import.meta.url)
const { NextRequest } = require("next/server")
const objects = new Map()
const product = { id: 7, imagenWeb: null, activo: true, publicadoWeb: false, ventaLibreWeb: true, retiradoEn: null }
let role = "ADMIN"
let reads = 0

const blob = {
  async put(path, bytes, options) {
    assert.equal(options.access, "private")
    objects.set(path, { bytes, type: options.contentType })
    return { pathname: path }
  },
  async del(path) { objects.delete(path) },
  async get(path, options) {
    reads++
    assert.equal(options.access, "private")
    assert.ok(path.startsWith("catalogo/fotos/7/"))
    const item = objects.get(path)
    return item ? { statusCode: 200, blob: { contentType: item.type }, stream: item.bytes } : null
  },
}

const prisma = {
  producto: {
    findUnique({ where }) { return where.id === product.id && product.retiradoEn === null ? product : null },
    findFirst({ where }) {
      return where.id === product.id && where.activo === product.activo && where.publicadoWeb === product.publicadoWeb &&
        where.ventaLibreWeb === product.ventaLibreWeb && where.retiradoEn === product.retiradoEn ? product : null
    },
    updateMany({ where, data }) {
      if (where.id !== product.id || where.imagenWeb !== product.imagenWeb || product.retiradoEn !== null) return { count: 0 }
      Object.assign(product, data)
      return { count: 1 }
    },
    async count({ where }) { return where.imagenWeb === product.imagenWeb ? 1 : 0 },
  },
}

const mocks = {
  "@vercel/blob": blob,
  "@/lib/prisma": { prisma },
  "@/lib/auth": { getCurrentUser: async () => role ? { rolNombre: role } : null },
  "@/lib/catalogo": {},
}

function load(file) {
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
  const exports = {}
  vm.runInNewContext(outputText, { exports, require: key => mocks[key] || require(key), Response, URL, File, Buffer, console, process: { env: { BLOB_STORE_ID: "test-store" } } })
  return exports
}

mocks["@/lib/catalogo-fotos"] = load("lib/catalogo-fotos.ts")
mocks["@/lib/catalogo-tienda"] = load("lib/catalogo-tienda.ts")
const admin = load("app/api/admin/catalogo/imagen/route.ts")
const shop = load("app/api/catalogo/foto/[id]/route.ts")
const origin = "http://localhost:3000"
const uploadUrl = origin + "/api/admin/catalogo/imagen"
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=", "base64")

const upload = async (bytes, type = "image/png") => {
  const form = new FormData()
  form.set("productId", "7")
  form.set("file", new File([bytes], "producto.png", { type }))
  return admin.POST(new NextRequest(uploadUrl, { method: "POST", headers: { origin }, body: form }))
}
const publicRead = () => shop.GET(new Request(origin + "/api/catalogo/foto/7"), { params: Promise.resolve({ id: "7" }) })

role = "EMPLEADO"
assert.equal((await upload(png)).status, 403)
role = "ADMIN"
assert.equal((await upload(Buffer.from("archivo incorrecto"))).status, 400)
assert.equal(objects.size, 0)
const saved = await upload(png)
assert.equal(saved.status, 200, await saved.clone().text())
const { url } = await saved.json()
assert.match(url, /^\/api\/admin\/catalogo\/imagen\?productId=7&v=/)
const privatePhoto = await admin.GET(new NextRequest(origin + url))
assert.equal(privatePhoto.status, 200, JSON.stringify({ url, path: product.imagenWeb, reads, objects: [...objects.keys()] }))
assert.equal(privatePhoto.headers.get("Content-Type"), "image/png")
assert.equal((await publicRead()).status, 404)
product.publicadoWeb = true
assert.deepEqual(Buffer.from(await (await publicRead()).arrayBuffer()), png)
const previous = product.imagenWeb
assert.equal((await upload(png)).status, 200)
assert.ok(!objects.has(previous))
assert.equal(objects.size, 1)
product.retiradoEn = new Date()
assert.equal((await publicRead()).status, 404)
assert.equal((await admin.GET(new NextRequest(origin + url))).status, 404)
product.retiradoEn = null
product.imagenWeb = "clinical/exams/1/documento.png"
const initialReads = reads
assert.equal((await publicRead()).status, 404)
assert.equal(reads, initialReads)
console.log("Fotos del catálogo: carga privada, formato, roles, reemplazo y visibilidad verificados")
