import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const fixture=JSON.parse(await readFile('tmp/citas-lifecycle-fixture.json','utf8'))
const {base,users}=fixture
if(!/^http:\/\/localhost:\d+$/.test(base)) throw Error('Solo servidor local de pruebas')
const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'})
const errors=[]; let checks=0
await mkdir('outputs/citas-ventanas',{recursive:true})
const admin=await browser.newContext()
await admin.addCookies([{name:'token',value:users.RECEPCIONISTA.cookie.split('=')[1],url:base}])
const name=`Paciente de prueba ${Date.now()}`
const created=await admin.request.post(base+'/api/agenda/pacientes',{data:{nombreCompleto:name,telefono:`8${String(Date.now()).slice(-7)}`,consentimientoWhatsApp:true}})
assert.equal(created.status(),201)
const patient=await created.json()
async function bounds(page,dialog) {
 const box=await dialog.boundingBox(),view=page.viewportSize()
 assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=view.width+1 && box.y+box.height<=view.height+1,'Ventana dentro de la pantalla')
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Ventana sin desbordamiento horizontal')
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Página sin desbordamiento horizontal'); checks+=3
}
try {
 let index=0
 for(const theme of ['dark','light']) for(const layout of [{name:'escritorio',width:1440,height:1000},{name:'movil',width:375,height:812,touch:true},{name:'horizontal',width:812,height:375,touch:true}]) {
  const context=await browser.newContext({viewport:layout,hasTouch:!!layout.touch,timezoneId:'Asia/Tokyo',locale:'es-NI',colorScheme:theme,reducedMotion:'reduce'})
  await context.addCookies([{name:'token',value:users.RECEPCIONISTA.cookie.split('=')[1],url:base}])
  await context.addInitScript(value=>{localStorage.setItem('theme',value); Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copied=text}}})},theme)
  const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'/citas')
  await page.getByRole('button',{name:'Reservar cita',exact:true}).click()
  let dialog=page.getByRole('dialog')
  await dialog.getByLabel('Buscar paciente por nombre o cédula').fill(name)
  await dialog.getByRole('combobox',{name:'Paciente',exact:true}).click()
  await page.getByRole('option',{name,exact:true}).click()
  const existing=await (await context.request.get(base+'/api/clinica/citas')).json()
  const date=new Date('2040-02-01T21:00:00Z')
  while(existing.some(c=>c.fecha.slice(0,10)===date.toISOString().slice(0,10))) date.setUTCDate(date.getUTCDate()+1)
  const day=date.toISOString().slice(0,10),hour=index%2 ? '18:00' : '15:00',reason=`Prueba ventana ${Date.now()}-${index++}`
  await dialog.getByLabel('Fecha',{exact:true}).fill(day)
  await dialog.getByLabel('Hora',{exact:true}).fill(hour)
  await dialog.getByRole('combobox',{name:'Podólogo',exact:true}).click()
  await page.getByRole('option',{name:users.DOCTOR.nombreCompleto,exact:true}).click()
  await dialog.getByLabel('Motivo de la cita (opcional)').fill(reason)
  const reserved=page.waitForResponse(r=>r.url().endsWith('/api/clinica/citas') && r.request().method()==='POST')
  await dialog.getByRole('button',{name:'Confirmar reserva',exact:true}).click()
  assert.equal((await reserved).status(),201); checks++
  dialog=page.getByRole('dialog')
  await dialog.getByRole('heading',{name:'Cita creada correctamente',exact:true}).waitFor()
  await dialog.getByRole('group',{name:'Paciente',exact:true}).getByText(name,{exact:true}).waitFor()
  const schedule=await dialog.getByRole('group',{name:'Horario',exact:true}).innerText()
  assert.ok(schedule.includes(index%2 ? '3:00' : '6:00'))
  assert.ok(!/–|—|minutos|duración/i.test(schedule),'Horario sin duración ni intervalo'); checks+=2
  await dialog.getByRole('group',{name:'Podólogo',exact:true}).getByText(users.DOCTOR.nombreCompleto,{exact:true}).waitFor(); checks++
  await dialog.getByRole('link',{name:'Google Calendar',exact:true}).waitFor()
  assert.equal(await dialog.getByRole('button',{name:'Abrir WhatsApp',exact:true}).isEnabled(),true); checks++
  await dialog.getByRole('button',{name:'Copiar información',exact:true}).click()
  assert.ok((await page.evaluate(()=>window.__copied)).includes(name)); checks++
  await dialog.getByRole('button',{name:'Copiar enlace',exact:true}).click()
  assert.ok((await page.evaluate(()=>window.__copied)).includes('/cita/calendario/')); checks++
  await bounds(page,dialog)
  await page.getByText('Copiado',{exact:true}).last().waitFor({state:'hidden'})
  await dialog.evaluate(el=>el.scrollTop=0)
  await dialog.screenshot({path:`outputs/citas-ventanas/confirmacion-${theme}-${layout.name}.png`,animations:'disabled'})
  await dialog.getByRole('button',{name:'Cerrar',exact:true}).click()
  await page.getByLabel('Buscar en las citas').fill(reason)
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByLabel('Fecha de la agenda',{exact:true}).fill(day)
  const calendar=page.getByRole('region',{name:'Calendario de citas',exact:true})
  const entry=calendar.getByRole('button',{name:new RegExp(name)})
  await entry.waitFor()
  assert.equal(await entry.locator('p').count(),2,'Tarjeta compacta de nombre y hora'); checks++
  if(layout.touch) await entry.tap()
  else {
   await entry.click()
   assert.equal(await page.getByRole('dialog').count(),0,'Un clic con ratón no abre los detalles'); checks++
   await entry.dblclick()
  }
  dialog=page.getByRole('dialog')
  await dialog.getByRole('heading',{name:'Detalles de la cita',exact:true}).waitFor(); checks++
  assert.equal(await dialog.getByRole('group',{name:'Horario',exact:true}).innerText(),schedule); checks++
  await bounds(page,dialog)
  await dialog.screenshot({path:`outputs/citas-ventanas/detalles-${theme}-${layout.name}.png`,animations:'disabled'})
  await dialog.getByRole('button',{name:'Preparar recordatorio',exact:true}).click()
  await dialog.getByLabel('Mensaje para el paciente').waitFor()
  assert.equal(await dialog.getByLabel('Mensaje para el paciente').inputValue(),'RECORDATORIO')
  await dialog.getByText('Te recordamos tu próxima cita de podología.',{exact:false}).waitFor(); checks++
  await dialog.getByRole('button',{name:'Editar cita',exact:true}).click()
  await page.getByRole('heading',{name:'Editar cita de podología',exact:true}).waitFor()
  assert.equal(await page.getByRole('dialog').getByLabel('Hora',{exact:true}).inputValue(),hour); checks++
  await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click()
  await entry.focus(); await page.keyboard.press('Enter')
  await page.getByRole('heading',{name:'Detalles de la cita',exact:true}).waitFor(); checks++
  await page.keyboard.press('Escape')
  const focusReturned=await entry.evaluate(el=>new Promise(resolve=>{
   requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(document.activeElement===el)))
  }))
  assert.ok(focusReturned,'El foco vuelve a la cita'); checks++
  await entry.focus(); await page.keyboard.press('Space')
  await page.getByRole('heading',{name:'Detalles de la cita',exact:true}).waitFor(); checks++
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Lista',exact:true}).click()
  const patientButton=page.getByRole('button',{name:`Ver cita de ${name}`,exact:true})
  if(layout.touch) await patientButton.tap(); else await patientButton.dblclick()
  await page.getByRole('heading',{name:'Detalles de la cita',exact:true}).waitFor(); checks++
  await context.close()
 }
 const completedContext=await browser.newContext({viewport:{width:1440,height:1000}})
 await completedContext.addCookies([{name:'token',value:users.RECEPCIONISTA.cookie.split('=')[1],url:base}])
 await completedContext.addInitScript(()=>localStorage.setItem('theme','dark'))
 const completedPage=await completedContext.newPage()
 await completedPage.goto(base+'/citas')
 await completedPage.getByRole('button',{name:'Historial',exact:true}).click()
 await completedPage.getByLabel('Buscar en las citas').fill(fixture.patient.nombreCompleto)
 await completedPage.getByLabel('Estado',{exact:true}).selectOption('COMPLETADA')
 await completedPage.getByRole('button',{name:'Ver cita y avisos',exact:true}).first().click()
 const completedDialog=completedPage.getByRole('dialog')
 await completedDialog.getByText('Completada',{exact:true}).waitFor()
 assert.equal(await completedDialog.getByRole('button',{name:'Abrir WhatsApp',exact:true}).isDisabled(),true)
 assert.equal(await completedDialog.getByRole('button',{name:'Preparar recordatorio',exact:true}).isDisabled(),true)
 assert.equal(await completedDialog.getByRole('button',{name:'Copiar información',exact:true}).isEnabled(),true); checks+=3
 await completedDialog.screenshot({path:'outputs/citas-ventanas/detalles-completada-dark.png',animations:'disabled'})
 await completedContext.close()
 assert.deepEqual(errors,[],'Sin errores de ejecución')
 await writeFile('outputs/citas-ventanas/browser-results.json',JSON.stringify({checks,errors,timezone:'Asia/Tokyo',themes:['dark','light'],layouts:['escritorio','movil','horizontal'],externalMessagesSent:0},null,2))
 console.log(`Ventanas de citas: ${checks} comprobaciones OK; confirmación, hora única, doble clic, toque, teclado, copiar, recordatorio y edición.`)
} finally {await admin.close(); await browser.close()}
