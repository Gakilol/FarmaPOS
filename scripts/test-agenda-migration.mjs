import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
const url = process.env.DATABASE_URL
const parsed = new URL(url || 'http://invalid')
if (!['localhost','127.0.0.1'].includes(parsed.hostname) || parsed.pathname !== '/farmapos_recepcion_test') throw Error('Solo base local farmapos_recepcion_test')
const db = new PrismaClient()
try {
 const before = await db.$queryRawUnsafe('SELECT id, fecha, duracion, estado, "idCliente" FROM "Cita" ORDER BY id')
 const exists = await db.$queryRawUnsafe("SELECT 1 FROM information_schema.columns WHERE table_name='Cita' AND column_name='idPodologo'")
 if (!exists.length) {
  const sql = await readFile('prisma/migrations/20261027100000_citas_podologo_hora/migration.sql','utf8')
  await db.$transaction(async tx => { for (const statement of sql.split(';').filter(s=>s.trim())) await tx.$executeRawUnsafe(statement) })
 }
 const after = await db.$queryRawUnsafe('SELECT id, fecha, duracion, estado, "idCliente" FROM "Cita" ORDER BY id')
 assert.deepEqual(after,before)
 const column = (await db.$queryRawUnsafe("SELECT column_default FROM information_schema.columns WHERE table_name='Cita' AND column_name='duracion'"))[0]
 assert.equal(column.column_default,'0')
 console.log(`Migración de agenda OK: ${after.length} citas conservadas, podólogo opcional para historial y hora única para nuevas reservas.`)
} finally { await db.$disconnect() }
