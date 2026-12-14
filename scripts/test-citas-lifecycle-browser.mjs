import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const fixture = JSON.parse(await readFile('tmp/citas-lifecycle-fixture.json','utf8'))
if (!/^http:\/\/localhost:\d+$/.test(fixture.base)) throw Error('Solo servidor local')
const browser = await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'})
const errors=[]; let checks=0
await mkdir('outputs/citas-lifecycle',{recursive:true})
try {
 for (const [index,layout] of [{name:'escritorio',width:1440,height:1000},{name:'movil',width:390,height:844},{name:'horizontal',width:812,height:375},{name:'movil-oscuro',width:390,height:844}].entries()) {
  const context = await browser.newContext({viewport:layout,timezoneId:'Asia/Tokyo',locale:'es-NI'})
  await context.addCookies([{name:'token',value:fixture.users.RECEPCIONISTA.cookie.split('=')[1],url:fixture.base}])
  if (layout.name.includes('oscuro')) await context.addInitScript(() => localStorage.setItem('theme','dark'))
  const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message))
  await page.goto(fixture.base+'/citas'); await page.getByRole('heading',{name:'Citas de podología',exact:true}).waitFor()
  await page.getByRole('region',{name:'Citas de la próxima hora'}).waitFor(); checks++
  await page.getByRole('button',{name:'Reservar cita',exact:true}).click()
  let dialog=page.getByRole('dialog')
  await dialog.getByLabel('Buscar paciente por nombre o cédula').fill(fixture.patient.nombreCompleto)
  await dialog.getByRole('combobox',{name:'Paciente',exact:true}).click()
  await page.getByRole('option',{name:fixture.patient.nombreCompleto,exact:true}).click()
  const existing=await (await page.request.get(fixture.base+'/api/clinica/citas')).json()
  const freeDay=new Date('2037-01-01T20:00:00Z')
  while(existing.some(c=>c.fecha.slice(0,10)===freeDay.toISOString().slice(0,10))) freeDay.setUTCDate(freeDay.getUTCDate()+1)
  const date=freeDay.toISOString().slice(0,10)
  const minute=String(Math.floor(Math.random()*60)).padStart(2,'0')
  await dialog.getByLabel('Fecha',{exact:true}).fill(date)
  await dialog.getByLabel('Hora',{exact:true}).fill(`14:${minute}`)
  assert.equal(await dialog.getByLabel('Duración (minutos)').count(),0); checks++
  await dialog.getByRole('combobox',{name:'Podólogo',exact:true}).click()
  await page.getByRole('option',{name:fixture.users.DOCTOR.nombreCompleto,exact:true}).click()
  await dialog.getByLabel('Motivo de la cita (opcional)').fill('Nota interna de prueba visual')
  const createdResponse=page.waitForResponse(r=>r.url().endsWith('/api/clinica/citas') && r.request().method()==='POST')
  await dialog.getByRole('button',{name:'Confirmar reserva'}).click()
  const res=await createdResponse; assert.equal(res.status(),201); const cita=await res.json(); checks++
  assert.equal(cita.fecha,`${date}T20:${minute}:00.000Z`); checks++
  await page.getByRole('heading',{name:'Cita creada correctamente'}).waitFor()
  await dialog.getByRole('button',{name:'Abrir WhatsApp'}).waitFor()
  assert.equal(await dialog.getByRole('button',{name:'Abrir WhatsApp'}).isEnabled(),true)
  assert.equal(await dialog.getByRole('link',{name:'Google Calendar'}).count(),1); checks+=2
  await page.screenshot({path:`outputs/citas-lifecycle/${layout.name}-confirmacion.png`,animations:'disabled'})
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1), "No horizontal overflow inside dialog"); checks++
  const bounds=await dialog.boundingBox(); assert.ok(bounds.x>=0 && bounds.x+bounds.width<=layout.width+1); checks++
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)); checks++
  await dialog.getByRole('button',{name:'Editar cita',exact:true}).click()
  await page.getByRole('heading',{name:'Editar cita de podología'}).waitFor()
  assert.equal(await dialog.getByLabel('Fecha',{exact:true}).inputValue(),date)
  assert.equal(await dialog.getByLabel('Hora',{exact:true}).inputValue(),`14:${minute}`); checks+=2
  await dialog.getByLabel('Hora',{exact:true}).fill(`16:${minute}`)
  assert.equal(await dialog.getByLabel('Duración (minutos)').count(),0); checks++
  await page.screenshot({path:`outputs/citas-lifecycle/${layout.name}-edicion.png`,animations:'disabled'})
  const editedResponse=page.waitForResponse(r=>r.url().endsWith('/api/clinica/citas') && r.request().method()==='PUT')
  await dialog.getByRole('button',{name:'Guardar cambios'}).click()
  const edited=await editedResponse; assert.equal(edited.status(),200); const saved=await edited.json()
  assert.equal(saved.estado,'REPROGRAMADA'); assert.equal(saved.fecha,`${date}T22:${minute}:00.000Z`); checks+=3
  await page.getByRole('heading',{name:'Detalles de la cita'}).waitFor()
  await dialog.getByRole('button',{name:'Ver mensaje y avisos',exact:true}).click()
  await dialog.getByLabel('Mensaje para el paciente').selectOption('RECORDATORIO')
  await dialog.getByText('Te recordamos tu próxima cita de podología.',{exact:false}).waitFor()
  const link=await dialog.getByRole('link',{name:'Descargar calendario'}).getAttribute('href')
  const anonymous=await browser.newContext({viewport:layout})
  const publicPage=await anonymous.newPage(); await publicPage.goto(link.replace('/api/cita/','/cita/').replace(/\/ics$/,''))
  await publicPage.getByRole('heading',{name:'Tu próxima cita'}).waitFor()
  assert.ok(!(await publicPage.locator('body').innerText()).includes(fixture.patient.nombreCompleto)); checks++
  await publicPage.screenshot({path:`outputs/citas-lifecycle/${layout.name}-calendario.png`,animations:'disabled'})
  await anonymous.close()
  await page.screenshot({path:`outputs/citas-lifecycle/${layout.name}-before-cancel.png`,animations:'disabled'})
  page.once('dialog', d=>d.accept())
  await dialog.getByRole('button',{name:'Cancelar cita',exact:true}).click()
  await dialog.getByLabel('Mensaje para el paciente').selectOption('CANCELADA')
  await dialog.getByText('Tu cita de podología ha sido cancelada.',{exact:false}).waitFor(); checks++
  await dialog.getByRole('button',{name:'Editar cita'}).click()
  assert.equal(await dialog.getByLabel('Fecha',{exact:true}).isDisabled(),true)
  assert.equal(await dialog.getByLabel('Motivo de la cita (opcional)').isEnabled(),true); checks+=2
  await context.close()
 }
 // Both clinical entry points use the same creation and editing workflow.
 const context=await browser.newContext({viewport:{width:1440,height:1000}})
 await context.addCookies([{name:'token',value:fixture.users.DOCTOR.cookie.split('=')[1],url:fixture.base}])
 const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message))
 await page.goto(fixture.base+'/clinica?tab=citas')
 await page.getByRole('button',{name:'Programar Cita',exact:true}).click()
 await page.getByRole('heading',{name:'Reservar cita de podología'}).waitFor(); checks++
 await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click()
 await page.getByRole('button',{name:'Ver cita y avisos'}).first().click()
 await page.getByRole('heading',{name:'Detalles de la cita'}).waitFor(); checks++
 await context.close()
 assert.deepEqual(errors,[])
 await writeFile('outputs/citas-lifecycle/browser-results.json',JSON.stringify({checks,errors,layouts:['escritorio','movil','horizontal','movil-oscuro'],timezone:'Asia/Tokyo',externalMessagesSent:0},null,2))
 console.log(`Citas navegador: ${checks} comprobaciones OK; escritorio, móvil y horizontal; fecha independiente de la zona del navegador.`)
} finally { await browser.close() }
