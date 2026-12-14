import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

// Exercise the real route with isolated substitutes for auth and persistence.
let user = null
let calls = []
let eligible = [{ id: 1 }]
const db = {
  producto: {
    findMany: async args => { calls.push(['find', args]); return eligible },
    updateMany: async args => { calls.push(['update', args]); return { count: eligible.length } },
  },
  auditoriaLog: { create: async args => { calls.push(['audit', args]); return {} } },
}
const modules = {
  'next/server': { NextResponse: { json: (data, options) => ({ data, status: options.status }) } },
  '@/lib/prisma': { prisma: { ...db, $transaction: async callback => callback(db) } },
  '@/lib/auth': { getCurrentUser: async () => user },
  '@/lib/catalogo': {},
}
const source = ts.transpileModule(readFileSync('app/api/admin/catalogo/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const context = { exports: {}, require: key => { assert.ok(key in modules, key); return modules[key] }, console }
vm.runInNewContext(source, context)
const request = body => context.exports.PATCH({ json: async () => body })
const body = { action: 'publication-bulk', productIds: [1, 2, 1], publicadoWeb: true }
assert.equal((await request(body)).status, 401)
user = { id: 4, rolNombre: 'EMPLEADO' }
assert.equal((await request(body)).status, 403)
assert.equal(calls.length, 0)
user = { id: 4, rolNombre: 'ADMIN' }
for (const ids of [[], [0], ['1'], [1.2], Array(501).fill(1)]) assert.equal((await request({ ...body, productIds: ids })).status, 400)
assert.equal(calls.length, 0)
let response = await request(body)
assert.equal(response.status, 200)
assert.equal(response.data.changed, 1)
assert.equal(response.data.skipped, 1)
const where = calls.find(([type]) => type === 'find')[1].where
assert.equal(where.activo, true)
assert.equal(where.ventaLibreWeb, true)
assert.equal(where.esDatoPrueba, false)
assert.equal(where.esServicio, false)
assert.equal(where.categoria.activo, true)
const update = calls.find(([type]) => type === 'update')[1]
assert.equal(update.where.ventaLibreWeb, true)
assert.deepEqual(Object.keys(update.data), ['publicadoWeb'])
assert.equal(calls.filter(([type]) => type === 'audit').length, 1)
calls = []; eligible = []
response = await request(body)
assert.equal(response.data.changed, 0)
assert.equal(calls.some(([type]) => type === 'audit'), false)
calls = []; eligible = [{ id: 1 }]
await request({ ...body, publicadoWeb: false })
assert.equal(calls.find(([type]) => type === 'update')[1].data.publicadoWeb, false)
assert.equal(calls.find(([type]) => type === 'find')[1].where.activo, undefined)
console.log('PASS: bulk publication auth, validation, eligibility, deduplication, audit and hiding')

// Explicit administrator confirmation is the only bulk path that sets both flags.
calls = []; eligible = [{ id: 1 }]
response = await request({ ...body, confirmarVentaLibre: true })
assert.equal(response.status, 200)
let confirmedFind = calls.find(([type]) => type === 'find')[1].where
let confirmedUpdate = calls.find(([type]) => type === 'update')[1]
assert.equal(confirmedFind.ventaLibreWeb, undefined)
assert.equal(confirmedFind.esDatoPrueba, false)
assert.equal(confirmedFind.activo, true)
assert.equal(confirmedUpdate.data.ventaLibreWeb, true)
assert.equal(confirmedUpdate.data.publicadoWeb, true)
assert.equal(confirmedUpdate.where.esDatoPrueba, false)
assert.equal(confirmedUpdate.where.categoria.activo, true)
assert.equal(JSON.parse(calls.find(([type]) => type === 'audit')[1].data.detalles).confirmacionVentaLibre, true)
calls = []
await request({ ...body, confirmarVentaLibre: 'true' })
assert.equal(calls.find(([type]) => type === 'find')[1].where.ventaLibreWeb, true)
// The administrative inventory includes test records, tagged for internal display.
calls = []; eligible = []
await context.exports.GET({ nextUrl: { searchParams: new URLSearchParams({ section: 'products' }) } })
const inventory = calls.find(([type]) => type === 'find')[1]
assert.equal(inventory.where.esServicio, false)
assert.equal(inventory.where.esDatoPrueba, undefined)
assert.equal(inventory.select.esDatoPrueba, true)
assert.equal(inventory.select.categoria.select.nombre, true)
assert.equal(inventory.select.proveedores.select.proveedor.select.nombre, true)
console.log('PASS: explicit confirmation, internal inventory completeness and provider/category metadata')
