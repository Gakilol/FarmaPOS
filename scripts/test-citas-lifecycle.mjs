import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
const database = new URL(process.env.DATABASE_URL || 'http://invalid')
if (!['127.0.0.1','localhost'].includes(database.hostname) || database.pathname !== '/farmapos_recepcion_test') throw Error('Usa solo farmapos_recepcion_test local')
const base = process.env.TEST_SOURCE_URL || 'http://localhost:3006'
if (!/^http:\/\/localhost:\d+$/.test(base)) throw Error('Solo servidor local')
const prisma = new PrismaClient(), suffix = randomUUID().slice(0,8), password = 'Local-citas-2026!'
let checks = 0
const users = {}
const phone = String(80000000 + parseInt(suffix,16) % 10000000), otherPhone = String(Number(phone)+1)
async function call(path, method='GET', body, role='ADMIN') {
 const res = await fetch(base+path, { method, redirect:'manual', headers: { ...(body ? {'Content-Type':'application/json'} : {}), ...(users[role] ? {Cookie:users[role].cookie} : {}) }, ...(body ? {body:JSON.stringify(body)} : {}) })
 const raw = await res.text(); let data; try { data = JSON.parse(raw) } catch { data = raw }
 return { status:res.status, data, headers:res.headers }
}
async function expect(path, method, body, role, status) {
 const res = await call(path,method,body,role); assert.equal(res.status,status,`${method} ${path}: ${JSON.stringify(res.data).slice(0,350)}`); checks++; return res.data
}
try {
 for (const nombre of ['ADMIN','DOCTOR','RECEPCIONISTA','EMPLEADO']) {
  const role = await prisma.rol.upsert({where:{nombre},update:{},create:{nombre}})
  const user = await prisma.usuario.create({data:{nombreCompleto:`Citas ${nombre} ${suffix}`,correo:`citas-${nombre}-${suffix}@test.invalid`,passwordHash:await bcrypt.hash(password,10),idRol:role.id,esDatoPrueba:true}})
  const res = await call('/api/auth/login','POST',{correo:user.correo,password},'NONE'); assert.equal(res.status,200)
  users[nombre] = {...user,cookie:res.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
 }
 const patient = await expect('/api/agenda/pacientes','POST',{nombreCompleto:`Paciente Citas ${suffix}`,telefono:phone,consentimientoWhatsApp:true},'RECEPCIONISTA',201)
 const other = await expect('/api/agenda/pacientes','POST',{nombreCompleto:`Otro Paciente ${suffix}`,telefono:otherPhone},'RECEPCIONISTA',201)
 const date = new Date(Date.UTC(2035,5,1+Math.floor(Math.random()*26),9,Math.floor(Math.random()*50)))
 const payload = {idCliente:patient.id,idPodologo:users.DOCTOR.id,fecha:date.toISOString(),motivo:'NOTA CLINICA PRIVADA',estado:'PENDIENTE'}
 await expect('/api/clinica/citas','GET',null,'NONE',401)
 await expect('/api/clinica/citas','GET',null,'EMPLEADO',403)
 await expect('/api/clinica/citas','POST',{...payload,fecha:'2035-02-30T09:00:00-06:00'},'ADMIN',400)
 await expect('/api/clinica/citas','POST',{...payload,fecha:'2035-06-01'},'ADMIN',400)
 await expect('/api/clinica/citas','POST',{...payload,duracion:0},'ADMIN',400)
 const raced = await Promise.all([call('/api/clinica/citas','POST',payload,'RECEPCIONISTA'),call('/api/clinica/citas','POST',payload,'RECEPCIONISTA')])
 assert.deepEqual(raced.map(r=>r.status).sort(),[201,409]); checks++
 let cita = raced.find(r=>r.status===201).data
 await expect('/api/clinica/citas','POST',payload,'ADMIN',409)
 const adjacent = await expect('/api/clinica/citas','POST',{...payload,fecha:new Date(+date+1*60000).toISOString()},'ADMIN',201)
 await expect('/api/clinica/citas','PUT',{id:cita.id,estado:'COMPLETADA'},'RECEPCIONISTA',403)
 await expect('/api/clinica/citas','PUT',{id:cita.id,estado:'NO_SHOW'},'ADMIN',400)
 const before = cita.updatedAt
 cita = await expect('/api/clinica/citas','PUT',{id:cita.id,updatedAt:cita.updatedAt,estado:'CONFIRMADA'},'RECEPCIONISTA',200)
 let share = await expect(`/api/clinica/citas/${cita.id}/compartir?tipo=CONFIRMADA`,'GET',null,'RECEPCIONISTA',200)
 assert.ok(share.waUrl.startsWith('https://wa.me/505')); assert.ok(!share.mensaje.includes(payload.motivo)); checks+=2
 const oldPath = new URL(share.calendarUrl).pathname
 const publicPage = await expect(oldPath,'GET',null,'NONE',200)
 assert.ok(publicPage.includes('Tu próxima cita')); assert.ok(!publicPage.includes(patient.nombreCompleto)); checks+=2
 const oldIcs = oldPath.replace('/cita/','/api/cita/')+'/ics'
 const ics = await expect(oldIcs,'GET',null,'NONE',200); assert.ok(ics.includes('BEGIN:VALARM')); checks++
 await expect(`/api/clinica/citas/${cita.id}/compartir`,'GET',null,'EMPLEADO',403)
 await expect(`/api/clinica/citas/${cita.id}/compartir`,'POST',null,'RECEPCIONISTA',200)
 await expect('/api/clinica/citas','PUT',{id:cita.id,updatedAt:before,motivo:'Edición vieja'},'ADMIN',409)
 await expect('/api/clinica/citas','PUT',{id:cita.id,fecha:adjacent.fecha},'ADMIN',409)
 cita = await expect('/api/clinica/citas','PUT',{id:cita.id,updatedAt:cita.updatedAt,fecha:new Date(+date+120*60000).toISOString(),idCliente:other.id,motivo:'Control'},'RECEPCIONISTA',200)
 assert.equal(cita.estado,'REPROGRAMADA'); assert.equal(cita.idCliente,other.id); checks+=2
 await expect(oldIcs,'GET',null,'NONE',404)
 share = await expect(`/api/clinica/citas/${cita.id}/compartir?tipo=REPROGRAMADA`,'GET',null,'RECEPCIONISTA',200)
 assert.equal(share.waUrl,null); checks++
 await expect(`/api/clinica/citas/${cita.id}/compartir?tipo=REPROGRAMADA`,'POST',null,'RECEPCIONISTA',409)
 const newIcs = new URL(share.calendarUrl).pathname.replace('/cita/','/api/cita/')+'/ics'
 cita = await expect('/api/clinica/citas','PUT',{id:cita.id,updatedAt:cita.updatedAt,estado:'CANCELADA'},'RECEPCIONISTA',200)
 await expect(newIcs,'GET',null,'NONE',404)
 await expect('/api/clinica/citas','PUT',{id:cita.id,estado:'PENDIENTE'},'ADMIN',409)
 await expect('/api/clinica/citas','PUT',{id:cita.id,fecha:new Date(+date+240*60000).toISOString()},'ADMIN',409)
 await expect('/api/clinica/citas','PUT',{id:cita.id,motivo:'Nota corregida'},'RECEPCIONISTA',200)
 await expect(`/api/clinica/citas/${cita.id}/compartir?tipo=RECORDATORIO`,'GET',null,'ADMIN',409)
 await expect(`/api/clinica/citas/${cita.id}/compartir?tipo=CANCELADA`,'GET',null,'RECEPCIONISTA',200)
 const soap = {idCita:cita.id,idCliente:cita.idCliente,subjetivo:'Consulta',objetivo:'Examen',analisis:'Valoración',plan:'Seguimiento'}
 await expect('/api/clinica/atenciones','POST',soap,'DOCTOR',409)
 const past = await prisma.cita.create({data:{idCliente:patient.id,fecha:new Date(Date.now()-2*3600000),duracion:30,esDatoPrueba:true}})
 await expect('/api/clinica/atenciones','POST',{...soap,idCita:past.id,idCliente:other.id},'DOCTOR',409)
 await expect('/api/clinica/citas','PUT',{id:past.id,estado:'EN_PROGRESO'},'DOCTOR',200)
 await expect('/api/clinica/atenciones','POST',{...soap,idCita:past.id,idCliente:patient.id},'DOCTOR',201)
 const saved = await prisma.cita.findUnique({where:{id:past.id}}); assert.equal(saved.estado,'COMPLETADA'); checks++
 await expect('/api/clinica/citas','PUT',{id:past.id,idCliente:other.id},'ADMIN',409)
 const missing = await prisma.cita.create({data:{idCliente:patient.id,fecha:new Date(Date.now()-3600000),duracion:30,esDatoPrueba:true}})
 await expect('/api/clinica/citas','PUT',{id:missing.id,estado:'NO_SHOW'},'RECEPCIONISTA',200)
 const soon = await prisma.cita.create({data:{idCliente:patient.id,fecha:new Date(Date.now()+30*60000),duracion:30,esDatoPrueba:true}})
 await expect(`/api/clinica/citas/${soon.id}/compartir?tipo=UNA_HORA`,'GET',null,'RECEPCIONISTA',200)
 const list = await expect('/api/clinica/citas','GET',null,'RECEPCIONISTA',200)
 assert.ok(list.every(c=>!('atencion' in c) && !('correo' in c.cliente))); checks++
 const dashboard = await expect('/api/clinica/dashboard','GET',null,'DOCTOR',200)
 assert.equal(Object.keys(dashboard.distribucionCitas).length,7); checks++
 await expect('/api/recordatorios','GET',null,'DOCTOR',200)
 await expect(`/api/clinica/citas/${adjacent.id}/compartir?revision=stale`,'GET',null,'ADMIN',409)
 await expect(oldIcs.replace(/.$/,'X'),'GET',null,'NONE',401)
 const logs = await prisma.auditoriaLog.count({where:{entidad:'Cita',entidadId:cita.id}}); assert.ok(logs>=4); checks++
 await mkdir('tmp',{recursive:true})
 await writeFile('tmp/citas-lifecycle-fixture.json',JSON.stringify({base,password,users:Object.fromEntries(Object.entries(users).map(([role,u])=>[role,{id:u.id,nombreCompleto:u.nombreCompleto,correo:u.correo,cookie:u.cookie}])),patient,other,cita:adjacent,soonId:soon.id},null,2))
 console.log(`Citas integración: ${checks} comprobaciones OK. Base local, sin envíos externos.`)
} finally { await prisma.$disconnect() }
