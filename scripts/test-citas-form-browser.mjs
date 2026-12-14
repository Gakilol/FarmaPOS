import assert from "node:assert/strict"
import { readFile, mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright")
const fixture = JSON.parse(await readFile("tmp/recepcion-web-fixture.json", "utf8"))
if (!/^http:\/\/localhost:\d+$/.test(fixture.source)) throw new Error("Solo servidor local de pruebas")
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) })
await mkdir("outputs/citas-form", { recursive: true })
const errors = []
let checks = 0
const layouts = [
  { name: "escritorio", width: 1366, height: 768 },
  { name: "movil", width: 375, height: 812 },
  { name: "horizontal", width: 812, height: 375 },
]

async function checkFields(dialog) {
  const fields = await dialog.locator("input:not([type=checkbox]):visible").evaluateAll(inputs => {
    function rgb(color) {
      const canvas = document.createElement("canvas"); canvas.width = 1; canvas.height = 1
      const ctx = canvas.getContext("2d"); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1)
      return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3)
    }
    function luminance(color) { return rgb(color).map(v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0) }
    function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
    return inputs.map(input => { const s = getComputedStyle(input); return { id: input.id, border: contrast(s.borderColor, s.backgroundColor), text: contrast(s.color, s.backgroundColor), height: input.getBoundingClientRect().height } })
  })
  for (const field of fields) {
    assert.ok(field.border >= 3, `${field.id}: contraste del borde ${field.border.toFixed(2)}`)
    assert.ok(field.text >= 4.5, `${field.id}: contraste del texto ${field.text.toFixed(2)}`)
    assert.ok(field.height >= 40, `${field.id}: altura usable`)
    checks += 3
  }
}

async function checkBounds(page, dialog) {
  const rect = await dialog.boundingBox()
  const view = page.viewportSize()
  assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= view.width + 1 && rect.y + rect.height <= view.height + 1, "Diálogo dentro de la pantalla")
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Sin desbordamiento horizontal")
  checks += 2
}

try {
  for (const theme of ["dark", "light"]) for (const layout of layouts) {
    const context = await browser.newContext({ viewport: { width: layout.width, height: layout.height }, colorScheme: theme, reducedMotion: "reduce", timezoneId: "Europe/Madrid" })
    await context.addInitScript(value => localStorage.setItem("theme", value), theme)
    const login = await context.request.post(`${fixture.source}/api/auth/login`, { data: { correo: fixture.receptionEmail, password: fixture.password } })
    assert.equal(login.status(), 200)
    const page = await context.newPage()
    page.on("pageerror", e => errors.push(e.message))
    await page.goto(`${fixture.source}/citas`)
    await page.getByRole("button", { name: "Reservar cita", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Buscar paciente por nombre o cédula", { exact: true }).waitFor()
    await checkFields(dialog); await checkBounds(page, dialog)
    await dialog.screenshot({ path: `outputs/citas-form/reserva-${theme}-${layout.name}.png` })
    await dialog.getByRole("button", { name: "Registrar nuevo paciente", exact: true }).click()
    await dialog.getByRole("heading", { name: "Registrar paciente", exact: true }).waitFor()
    assert.equal(await dialog.getByLabel("Fecha", { exact: true }).count(), 0, "El registro de paciente tiene su propio formulario")
    assert.equal(await dialog.getByRole("button", { name: "Confirmar reserva", exact: true }).count(), 0)
    await checkFields(dialog); await checkBounds(page, dialog)
    checks += 2
    await dialog.screenshot({ path: `outputs/citas-form/paciente-${theme}-${layout.name}.png` })

    if (theme === "dark" && layout.name === "escritorio") {
      const name = `Paciente formulario ${Date.now()}`
      const document = `FORM-${Date.now()}`
      await dialog.getByLabel("Nombre completo", { exact: true }).fill(name)
      await dialog.getByLabel("Cédula (opcional)").fill(document)
      const saved = page.waitForResponse(r => r.url().endsWith("/api/agenda/pacientes") && r.request().method() === "POST")
      // Enter debe guardar al paciente sin exigir primero la fecha de una cita.
      await dialog.getByLabel("Nombre completo", { exact: true }).press("Enter")
      const response = await saved; assert.equal(response.status(), 201)
      const patient = await response.json()
      const selection = dialog.getByRole("combobox", { name: "Paciente", exact: true })
      await selection.getByText(name).waitFor({ timeout: 3000 })
      const day = new Date(Date.now() + 12 * 24 * 60 * 60_000).toISOString().slice(0, 10)
      await dialog.getByLabel("Fecha", { exact: true }).fill(day)
      await dialog.getByLabel("Hora", { exact: true }).fill(`11:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}`)
      const reason = `Seguimiento formulario ${Date.now()}`
      await dialog.getByRole("combobox", { name: "Podólogo", exact: true }).click()
      await page.getByRole("option").first().click()
      await dialog.getByLabel("Motivo de la cita (opcional)").fill(reason)
      // Volver de un alta cancelada debe conservar paciente, fecha y hora de la reserva.
      await dialog.getByRole("button", { name: "Registrar nuevo paciente", exact: true }).click()
      await dialog.getByLabel("Nombre completo", { exact: true }).fill("Otro paciente")
      await dialog.getByLabel("Cédula (opcional)").fill(document)
      await dialog.getByRole("button", { name: "Guardar paciente", exact: true }).click()
      await dialog.getByRole("alert").waitFor()
      assert.equal(await dialog.getByLabel("Nombre completo", { exact: true }).inputValue(), "Otro paciente")
      await dialog.getByRole("button", { name: "Volver a la cita", exact: true }).click()
      assert.equal(await dialog.getByLabel("Fecha", { exact: true }).inputValue(), day)
      await selection.getByText(name).waitFor()
      const reserved = page.waitForResponse(r => r.url().endsWith("/api/clinica/citas") && r.request().method() === "POST")
      await dialog.getByRole("button", { name: "Confirmar reserva", exact: true }).click()
      const appointment = await reserved
      assert.equal(appointment.status(), 201)
      const data = await appointment.json()
      assert.equal(data.idCliente, patient.id)
      assert.equal(new Date(data.fecha).getUTCHours(), 17)
      await page.getByRole("dialog").getByText(reason, { exact: true }).waitFor()
      checks += 8
    } else {
      await dialog.getByRole("button", { name: "Volver a la cita", exact: true }).click()
      await page.keyboard.press("Escape")
      await page.getByRole("button", { name: "Reservar cita", exact: true }).waitFor({ state: "visible" })
    }
    await context.close()
  }
  assert.deepEqual(errors, [], "Sin errores de ejecución")
  console.log(`OK: ${checks} comprobaciones del formulario; contraste, modos claro/oscuro, escritorio/móvil/horizontal, alta con Enter, selección inmediata, errores y reserva real`)
} finally { await browser.close() }
