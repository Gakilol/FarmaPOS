import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
const database = new URL(process.env.DATABASE_URL || 'http://invalid')
if (!['localhost','127.0.0.1'].includes(database.hostname) || database.pathname !== '/farmapos_recepcion_test') throw Error('Solo base local farmapos_recepcion_test')
const fixture = JSON.parse(await readFile('tmp/citas-lifecycle-fixture.json','utf8'))
const { base, users, patient } = fixture
if (!/^http:\/\/localhost:\d+$/.test(base)) throw Error('Solo servidor local')
const prisma = new PrismaClient(), suffix = randomUUID().slice(0,8)
let checks = 0
async function request(path, method='GET', body, role='ADMIN') {
 const response = await fetch(base+path,{ method, redirect:'manual', headers:{Cookie:users[role]?.cookie || '',...(body ? {'Content-Type':'application/json'} : {})},...(body ? {body:JSON.stringify(body)} : {}) })
 const text = await response.text(); let data; try { data=JSON.parse(text) } catch { data=text }
 return {status:response.status,data}
}
async function expect(path,method,body,role,status) {
 const result = await request(path,method,body,role)
 assert.equal(result.status,status,`${method} ${path}: ${JSON.stringify(result.data).slice(0,300)}`); checks++
 return result.data
}
try {
 const reference = await prisma.usuario.findUniqueOrThrow({where:{id:users.DOCTOR.id}})
 const doctors=[]
 for (const [index,name] of ['Dra. Lucía · Prueba local','Dr. Mateo · Prueba local'].entries()) doctors.push(await prisma.usuario.create({data:{nombreCompleto:name,correo:`agenda-${index}-${suffix}@test.invalid`,passwordHash:reference.passwordHash,idRol:reference.idRol,esDatoPrueba:true}}))
 const inactive=await prisma.usuario.create({data:{nombreCompleto:'Podólogo inactivo de prueba',correo:`agenda-inactivo-${suffix}@test.invalid`,passwordHash:reference.passwordHash,idRol:reference.idRol,activo:false,esDatoPrueba:true}})
 await expect('/api/agenda/podologos','GET',null,'NONE',401)
 await expect('/api/agenda/podologos','GET',null,'EMPLEADO',403)
 const listed=await expect('/api/agenda/podologos','GET',null,'RECEPCIONISTA',200)
 assert.ok(listed.some(p=>p.id===doctors[0].id)); assert.ok(!listed.some(p=>p.id===inactive.id)); checks+=2
 assert.ok(listed.every(p=>Object.keys(p).sort().join(',')==='id,nombreCompleto')); checks++
 assert.ok(!listed.some(p=>p.id===users.ADMIN.id || p.id===users.RECEPCIONISTA.id)); checks++
 await expect('/api/agenda/podologos','POST',{},'RECEPCIONISTA',403)
 const today=new Date(Date.now()-6*3600000).toISOString().slice(0,10)
 const tomorrow=new Date(`${today}T12:00:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate()+1)
 const day=tomorrow.toISOString().slice(0,10)
 const payload={idCliente:patient.id,idPodologo:doctors[0].id,fecha:`${day}T15:00:00-06:00`,motivo:'Control podológico · prueba local'}
 const {idPodologo,...missing}=payload
 await expect('/api/clinica/citas','POST',missing,'RECEPCIONISTA',400)
 for (const id of [inactive.id,users.ADMIN.id,users.RECEPCIONISTA.id,99999999]) await expect('/api/clinica/citas','POST',{...payload,idPodologo:id},'RECEPCIONISTA',400)
 const both=await Promise.all(doctors.map(d=>request('/api/clinica/citas','POST',{...payload,idPodologo:d.id},'RECEPCIONISTA')))
 assert.deepEqual(both.map(r=>r.status),[201,201]); checks++
 let first=both[0].data; const second=both[1].data
 assert.equal(first.podologo.nombreCompleto,doctors[0].nombreCompleto); assert.equal(first.duracion,0); checks+=2
 await expect('/api/clinica/citas','POST',{...payload,fecha:`${day}T21:00:00Z`},'RECEPCIONISTA',409)
 const minute=await expect('/api/clinica/citas','POST',{...payload,fecha:`${day}T15:01:00-06:00`},'RECEPCIONISTA',201)
 await expect('/api/clinica/citas','PUT',{id:first.id,idPodologo:doctors[1].id},'RECEPCIONISTA',409)
 await expect('/api/clinica/citas','PUT',{id:first.id,idPodologo:inactive.id},'RECEPCIONISTA',400)
 const revision=first.updatedAt
 first=await expect('/api/clinica/citas','PUT',{id:first.id,updatedAt:revision,idPodologo:doctors[1].id,fecha:`${day}T16:00:00-06:00`},'RECEPCIONISTA',200)
 assert.equal(first.estado,'REPROGRAMADA'); assert.equal(first.idPodologo,doctors[1].id); checks+=2
 await expect('/api/clinica/citas','PUT',{id:first.id,updatedAt:revision,motivo:'Conflicto de revisión'},'RECEPCIONISTA',409)
 const list=await expect(`/api/clinica/citas?idPodologo=${doctors[1].id}`,'GET',null,'RECEPCIONISTA',200)
 assert.ok(list.length>=2 && list.every(c=>c.idPodologo===doctors[1].id)); checks++
 const share=await expect(`/api/clinica/citas/${first.id}/compartir?tipo=REPROGRAMADA`,'GET',null,'RECEPCIONISTA',200)
 assert.ok(share.mensaje.includes(doctors[1].nombreCompleto)); assert.ok(!/Duración|16:00.*17:00/.test(share.mensaje)); checks+=2
 const dates=new URL(share.googleCalendarUrl).searchParams.get('dates').split('/')
 assert.equal(dates[0],dates[1]); checks++
 const ics=await expect(new URL(share.calendarUrl).pathname.replace('/cita/','/api/cita/')+'/ics','GET',null,'NONE',200)
 assert.ok(ics.includes('DTSTART:') && !ics.includes('DTEND:') && !ics.includes('DURATION:')); checks++
 await expect('/api/clinica/citas','PUT',{id:second.id,estado:'CANCELADA'},'RECEPCIONISTA',200)
 const replacement=await expect('/api/clinica/citas','POST',{...payload,idPodologo:doctors[1].id},'RECEPCIONISTA',201)
 await expect('/api/clinica/citas','PUT',{id:second.id,idPodologo:doctors[0].id},'RECEPCIONISTA',409)
 await expect('/api/clinica/citas?idPodologo=abc','GET',null,'RECEPCIONISTA',400)
 const stored=await prisma.cita.findUniqueOrThrow({where:{id:replacement.id}})
 assert.equal(stored.fecha.toISOString(),`${day}T21:00:00.000Z`); assert.equal(stored.idPodologo,doctors[1].id); checks+=2
 await writeFile('tmp/agenda-fixture.json',JSON.stringify({...fixture,day,doctors:doctors.map(d=>({id:d.id,nombreCompleto:d.nombreCompleto})),appointment:replacement,minute},null,2))
 console.log(`Agenda por podólogo: ${checks} comprobaciones OK; permisos, persistencia, concurrencia, hora exacta, reprogramación y calendarios sin hora final.`)
} finally { await prisma.$disconnect() }
