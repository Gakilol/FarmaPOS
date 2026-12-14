import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const fixture=JSON.parse(await readFile('tmp/agenda-fixture.json','utf8'))
if (!/^http:\/\/localhost:\d+$/.test(fixture.base)) throw Error('Solo servidor local')
const {base,users,day,doctors,patient}=fixture
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'})
const errors=[]; let checks=0
await mkdir('outputs/agenda',{recursive:true})
const admin=await browser.newContext()
await admin.addCookies([{name:'token',value:users.ADMIN.cookie.split('=')[1],url:base}])
// Libera exclusivamente la reserva visual de un intento anterior en este fixture local.
for (const cita of await (await admin.request.get(base+'/api/clinica/citas')).json()) {
 if (cita.idPodologo===doctors[0].id && cita.idCliente===patient.id && cita.fecha===`${day}T21:00:00.000Z` && !cita.motivo && ['PENDIENTE','CONFIRMADA','REPROGRAMADA'].includes(cita.estado)) await admin.request.put(base+'/api/clinica/citas',{data:{id:cita.id,estado:'CANCELADA'}})
}
const suffix=Date.now()
const serviceName=`Valoración podológica · Prueba ${suffix}`
const inactiveName=`Seguimiento · Prueba ${suffix}`
const serviceIds=[]
for (const [nombre,activo] of [[serviceName,true],[inactiveName,false]]) {
 const response=await admin.request.post(base+'/api/servicios-podologia',{data:{nombre,descripcion:'Tratamiento de prueba para validar el catálogo',precio:'350',duracion:'30',activo}})
 assert.equal(response.status(),201); serviceIds.push((await response.json()).id); checks++
}
async function bounds(page) {
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Sin desbordamiento de página'); checks++
}
async function checkDialog(page) {
 const dialog=page.getByRole('dialog')
 const rect=await dialog.boundingBox(), viewport=page.viewportSize()
 assert.ok(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=viewport.width+1 && rect.y+rect.height<=viewport.height+1); checks++
 assert.equal(await dialog.getByLabel('Duración (minutos)').count(),0); checks++
 assert.equal(await dialog.getByLabel('Hora de fin').count(),0); checks++
 return dialog
}
try {
 for (const theme of ['dark','light']) for (const layout of [{name:'escritorio',width:1440,height:1000},{name:'movil',width:375,height:812},{name:'horizontal',width:812,height:375}]) {
  const context=await browser.newContext({viewport:layout,timezoneId:'Asia/Tokyo',locale:'es-NI',colorScheme:theme,reducedMotion:'reduce'})
  await context.addInitScript(value=>localStorage.setItem('theme',value),theme)
  await context.addCookies([{name:'token',value:users.DOCTOR.cookie.split('=')[1],url:base}])
  const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'/citas')
  await page.getByRole('heading',{name:'Citas de podología',exact:true}).waitFor()
  await page.getByRole('button',{name:'Mi agenda',exact:true}).click()
  assert.equal(await page.getByLabel('Podólogo',{exact:true}).inputValue(),String(users.DOCTOR.id)); checks++
  await page.getByRole('button',{name:'Todos los podólogos',exact:true}).click()
  await page.getByLabel('Podólogo',{exact:true}).selectOption(String(doctors[1].id))
  await page.getByLabel('Buscar en las citas').fill(patient.nombreCompleto)
  await page.getByRole('button',{name:'Todas',exact:true}).click()
  await bounds(page)
  await page.screenshot({path:`outputs/agenda/lista-${theme}-${layout.name}.png`,fullPage:true,animations:'disabled'})
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByLabel('Fecha de la agenda',{exact:true}).fill(day)
  const calendar=page.getByRole('region',{name:'Calendario de citas',exact:true})
  await calendar.waitFor()
  const scroll=calendar.getByLabel('Agenda por horas; desplázate para ver otros horarios y días')
  await scroll.evaluate(el=>{ const row=el.querySelector('[data-hour="15"]'); el.scrollTop=row.offsetTop-110 })
  assert.equal(await calendar.getByRole('button',{name:new RegExp(patient.nombreCompleto)}).count(),3); checks++
  await bounds(page)
  await page.screenshot({path:`outputs/agenda/calendario-${theme}-${layout.name}.png`,fullPage:true,animations:'disabled'})
  await page.getByRole('button',{name:'Día',exact:true}).click()
  await page.getByRole('button',{name:'Semana',exact:true}).click()
  await bounds(page)
  await page.getByRole('button',{name:'3 días',exact:true}).click()
  const reserve=calendar.getByRole('button',{name:new RegExp(`Reservar el .* a las 15:00`)}).first()
  await reserve.click()
  let dialog=await checkDialog(page)
  assert.equal(await dialog.getByLabel('Fecha',{exact:true}).inputValue(),day)
  assert.equal(await dialog.getByLabel('Hora',{exact:true}).inputValue(),'15:00')
  await dialog.getByRole('combobox',{name:'Podólogo',exact:true}).getByText(doctors[1].nombreCompleto,{exact:true}).waitFor(); checks+=3
  await dialog.getByRole('button',{name:'Registrar nuevo paciente',exact:true}).click()
  await dialog.getByRole('button',{name:'Volver a la cita',exact:true}).click()
  assert.equal(await dialog.getByLabel('Hora',{exact:true}).inputValue(),'15:00'); checks++
  if (theme==='dark' && layout.name==='escritorio') {
   await dialog.getByLabel('Buscar paciente por nombre o cédula').fill(patient.nombreCompleto)
   await dialog.getByRole('combobox',{name:'Paciente',exact:true}).click()
   await page.getByRole('option',{name:patient.nombreCompleto,exact:true}).click()
   await dialog.getByRole('button',{name:'Confirmar reserva'}).click()
   await dialog.getByRole('alert').getByText('El podólogo ya tiene una cita a esa hora.',{exact:false}).waitFor()
   assert.equal(await dialog.getByLabel('Hora',{exact:true}).inputValue(),'15:00'); checks++
   await dialog.getByRole('combobox',{name:'Podólogo',exact:true}).click()
   await page.getByRole('option',{name:doctors[0].nombreCompleto,exact:true}).click()
   const saved=page.waitForResponse(r=>r.url().endsWith('/api/clinica/citas') && r.request().method()==='POST')
   await dialog.getByRole('button',{name:'Confirmar reserva'}).click()
   const response=await saved; assert.equal(response.status(),201)
   const data=await response.json(); assert.equal(data.fecha,`${day}T21:00:00.000Z`); assert.equal(data.idPodologo,doctors[0].id); checks+=3
   await page.getByRole('heading',{name:'Cita creada correctamente'}).waitFor()
   dialog=page.getByRole('dialog')
   assert.ok(!/Duración:|· \d+ minutos/.test(await dialog.innerText())); checks++
   await page.screenshot({path:'outputs/agenda/reserva-hora-unica.png',animations:'disabled'})
   await dialog.getByRole('button',{name:'Cerrar',exact:true}).click()
  } else await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()

  await page.goto(base+'/clinica/servicios')
  await page.getByRole('heading',{name:'Catálogo de servicios',exact:true}).waitFor()
  await page.getByLabel('Buscar servicio',{exact:true}).fill(String(suffix))
  await page.getByRole('article',{name:serviceName,exact:true}).waitFor()
  await page.getByRole('article',{name:inactiveName,exact:true}).waitFor(); checks+=2
  await bounds(page)
  await page.screenshot({path:`outputs/agenda/servicios-${theme}-${layout.name}.png`,fullPage:true,animations:'disabled'})
  await page.getByRole('button',{name:/^Activos/}).click()
  assert.equal(await page.getByRole('article').count(),1); checks++
  await page.getByRole('button',{name:/^Inactivos/}).click()
  assert.equal(await page.getByRole('article').count(),1); checks++
  await page.getByRole('button',{name:/^Todos/}).click()
  await page.getByRole('button',{name:'Tabla',exact:true}).click()
  await page.getByRole('cell',{name:serviceName,exact:true}).waitFor(); checks++
  await bounds(page)
  await page.getByRole('button',{name:'Tarjetas',exact:true}).click()
  await page.getByRole('article',{name:serviceName,exact:true}).getByRole('button',{name:'Editar',exact:true}).click()
  dialog=page.getByRole('dialog')
  await dialog.getByLabel('Nombre del servicio',{exact:true}).waitFor()
  await bounds(page)
  if (theme==='dark' && layout.name==='escritorio') {
   await dialog.getByLabel('Precio (C$)').fill('475')
   const saved=page.waitForResponse(r=>r.url().endsWith(`/api/servicios-podologia/${serviceIds[0]}`) && r.request().method()==='PUT')
   await dialog.getByRole('button',{name:'Actualizar',exact:true}).click()
   assert.equal((await saved).status(),200); checks++
   const persisted=await (await context.request.get(base+`/api/servicios-podologia/${serviceIds[0]}`)).json()
   assert.equal(Number(persisted.precio),475); checks++
   page.once('dialog',d=>d.accept())
   await page.getByRole('button',{name:`Desactivar ${serviceName}`,exact:true}).click()
   await page.getByRole('article',{name:serviceName,exact:true}).getByText('Inactivo',{exact:true}).waitFor()
   page.once('dialog',d=>d.accept())
   await page.getByRole('button',{name:`Reactivar ${serviceName}`,exact:true}).click()
   await page.getByRole('article',{name:serviceName,exact:true}).getByText('Activo',{exact:true}).waitFor(); checks+=2
  } else await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
  await context.close()
 }
 assert.deepEqual(errors,[],'Sin errores de ejecución')
 await writeFile('outputs/agenda/browser-results.json',JSON.stringify({checks,errors,themes:['dark','light'],layouts:['1440x1000','375x812','812x375'],timezone:'Asia/Tokyo',externalMessagesSent:0},null,2))
 console.log(`Agenda y servicios navegador: ${checks} comprobaciones OK; temas claro/oscuro, escritorio/móvil/horizontal, filtros, vistas, reserva y catálogo.`)
} finally { await admin.close(); await browser.close() }
