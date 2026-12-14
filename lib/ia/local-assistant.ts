import type { IAToolName, ToolResult, UserRole } from "@/lib/ia/types"
import { checkToolPermission } from "./permissions"
import { APPOINTMENT_LABELS, formatAppointmentDate, type AppointmentStatus } from "../appointments"
import type { appointmentScheduleResult } from "./appointment-schedule"

export interface LocalIntent {
  matched: boolean
  toolName?: IAToolName
  args?: Record<string, unknown>
  title: string
  medicalDisclaimer?: boolean
}

export function compactChatHistory(messages: { role: "user" | "assistant"; content: string }[]) {
  const history: typeof messages = []
  let characters = 0
  for (const message of messages.slice(-20).reverse()) {
    const content = message.content.slice(0, message.role === "user" ? 2500 : 20000)
    if (characters + content.length > 60000) break
    history.unshift({ role: message.role, content })
    characters += content.length
  }
  while (history[0]?.role === "assistant") history.shift()
  return history
}

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

function extractDays(text: string, fallback: number, max: number) {
  const match = normalize(text).match(/(\d{1,3})\s*dias?/)
  if (!match) return fallback
  return Math.max(1, Math.min(Number(match[1]), max))
}

function extractDates(text: string) {
  const dates = text.match(/\d{4}-\d{2}-\d{2}/g) ?? []
  return {
    ...(dates[0] ? { fechaInicio: dates[0] } : {}),
    ...(dates[1] ? { fechaFin: dates[1] } : {}),
  }
}

function extractSearchTerm(text: string) {
  return text
    .replace(/^(?:por favor\s+)?(?:busca|buscar|encuentra|consultar?|producto)\s+/i, "")
    .replace(/\s+en\s+(?:el\s+)?inventario[?.!]*$/i, "")
    .replace(/[<>;'"`\\]/g, "")
    .replace(/[?.!]+$/g, "")
    .trim()
}

export function resolveLocalFollowup(messages: { role: string; content: string }[]) {
  const latest = messages[messages.length - 1]?.content ?? ""
  const page = normalize(latest).match(/^(?:dame |muestra |muestrame |la )?(?:la )?pagina\s+(\d+)(?:\s+de esta consulta)?[.!?]*$/)
  if (!page) return latest
  for (let index = messages.length - 2; index >= 0; index--) {
    const previous = messages[index]
    if (previous.role !== "user") continue
    const intent = detectLocalIntent(previous.content)
    if (["searchProducts", "getProductsNearExpiration"].includes(intent.toolName ?? "")) {
      return `${previous.content.replace(/\bpagina\s+\d+\b/gi, "")} pagina ${page[1]}`
    }
  }
  return latest
}

export function detectLocalIntent(message: string): LocalIntent {
  const text = normalize(message)
  const page = Math.max(1, Math.min(Number(text.match(/\bpagina\s+(\d+)\b/)?.[1] ?? 1), 10000))
  const listing = { limit: 30, offset: (page - 1) * 30 }

  if (!text) return { matched: false, title: "Ayuda" }

  if (/\b(diagnostico|recetar|dosis|que debo tomar|tratamiento para)\b/.test(text)) {
    return {
      matched: true,
      title: "Orientación segura",
      medicalDisclaimer: true,
    }
  }

  if (/\b(ayuda|opciones|que puedes hacer|capacidades)\b/.test(text)) {
    return { matched: true, title: "Capacidades disponibles" }
  }

  const patientHistory = text.match(/\bhistorial\s+(?:clinico\s+)?(?:del?\s+)?paciente\s*#?\s*(\d+)\b/)
  if (patientHistory) {
    return { matched: true, toolName: "getPatientClinicalHistory", args: { pacienteId: Number(patientHistory[1]) }, title: "Historial clínico del paciente" }
  }

  if (/\b(resumen de ventas|ventas del|ventas entre|reporte de ventas)\b/.test(text)) {
    return { matched: true, toolName: "getSalesSummary", args: extractDates(message), title: "Resumen de ventas" }
  }

  if (/\b(citas?|agenda|reservas?)\b/.test(text)) {
    const estados: [RegExp, AppointmentStatus][] = [
      [/\bconfirmadas?\b/, "CONFIRMADA"], [/\bpendientes?\b/, "PENDIENTE"],
      [/\bcanceladas?\b/, "CANCELADA"], [/\bcompletadas?\b/, "COMPLETADA"], [/\breprogramadas?\b/, "REPROGRAMADA"],
    ]
    const estado = estados.find(([pattern]) => pattern.test(text))?.[1]
    const fecha = extractDates(message).fechaInicio
    const periodo = /\bsemana\b/.test(text) ? "semana" : /\bmanana\b/.test(text) ? "manana" : "hoy"
    return { matched: true, toolName: "getAppointmentSchedule", args: { periodo, fecha, estado }, title: "Agenda de podología" }
  }

  if (/\b(resumen|dashboard|estado general|panorama)\b/.test(text)) {
    return { matched: true, toolName: "getDashboardSummary", args: {}, title: "Resumen operativo" }
  }

  if (/\b(stock bajo|bajo stock|reabastecer|sin existencias)\b/.test(text)) {
    return { matched: true, toolName: "getLowStockProducts", args: { limit: 15, offset: 0 }, title: "Productos con stock bajo" }
  }

  const expiryBefore = text.match(/\bantes\s+(?:del?\s+)?(\d{4}(?:-\d{2}-\d{2})?)\b/)
  if (expiryBefore && /\b(venc\w*|caduc\w*)\b/.test(text)) {
    const fechaAntes = expiryBefore[1].length === 4 ? `${expiryBefore[1]}-01-01` : expiryBefore[1]
    return { matched: true, toolName: "getProductsNearExpiration", args: { fechaAntes, ...listing }, title: `Lotes que vencen antes de ${fechaAntes}` }
  }

  if (/\b(vencidos|caducados|ya vencieron)\b/.test(text)) {
    return { matched: true, toolName: "getExpiredProducts", args: { limit: 15, offset: 0 }, title: "Lotes vencidos" }
  }

  if (/\b(por vencer|proximos? a vencer|vencimiento|caducar|se vencen|vencen)\b/.test(text)) {
    const dias = extractDays(message, 90, 180)
    return { matched: true, toolName: "getProductsNearExpiration", args: { dias, limit: 15, offset: 0 }, title: `Lotes por vencer en ${dias} días` }
  }

  if (/\b(mas vendidos|top de productos|productos top|mayor rotacion)\b/.test(text)) {
    const dias = extractDays(message, 30, 365)
    return { matched: true, toolName: "getTopSellingProducts", args: { dias, limit: 10 }, title: `Productos más vendidos en ${dias} días` }
  }

  if (/\b(auditoria|anomalias|anulaciones inusuales|inconsistencias)\b/.test(text)) {
    const dias = extractDays(message, 7, 90)
    return { matched: true, toolName: "getAuditAlerts", args: { dias, limit: 20 }, title: `Alertas de auditoría de ${dias} días` }
  }

  if (/\b(orden de compra|sugerencia de compra|comprar para reponer|propuesta de compra)\b/.test(text)) {
    const diasAnalisis = Math.max(7, extractDays(message, 30, 365))
    return { matched: true, toolName: "getSuggestedPurchaseOrder", args: { diasAnalisis }, title: "Propuesta explicable de compra" }
  }

  if (/\b(diagnosticos frecuentes|condiciones frecuentes|motivos de consulta)\b/.test(text)) {
    const dias = extractDays(message, 90, 365)
    return { matched: true, toolName: "getMostCommonClinicalConditions", args: { dias, limit: 10 }, title: "Condiciones clínicas frecuentes" }
  }

  if (/^(?:buscar?|encuentra|consultar?)\s+paciente\b/.test(text)) {
    const query = message.replace(/^(?:buscar?|encuentra|consultar?)\s+paciente\s*/i, "").trim()
    return { matched: true, toolName: "searchPatients", args: { query }, title: "Búsqueda de pacientes" }
  }

  const presentation = text.match(/\b(?:presentacion|forma(?: farmaceutica)?)\s+(?:en\s+|de\s+)?([a-z]+)\b/)
    ?? text.match(/\b(jarabe|tabletas?|capsulas?|crema|gel|gotas|solucion|suspension|inyectable)\b/)
  if (presentation && /\b(productos?|inventario|lista\w*|muestra\w*|busca\w*|presentacion)\b/.test(text)) {
    const query = presentation[1].replace(/^(tableta|capsula)s$/, "$1")
    return { matched: true, toolName: "searchProducts", args: { query, ...listing }, title: `Productos: ${query}` }
  }

  if (/\b(inventario|productos|catalogo)\b/.test(text) && /\b(todo\w*|reporte\w*|lista\w*|muestra\w*|ver|dame)\b/.test(text)) {
    return { matched: true, toolName: "searchProducts", args: { query: "", ...listing }, title: "Reporte de inventario" }
  }

  if (/^(?:busca|buscar|encuentra|consultar?|producto)\b/.test(text)) {
    const query = extractSearchTerm(message)
    return { matched: true, toolName: "searchProducts", args: { query, limit: 15, offset: 0 }, title: `Búsqueda de producto: ${query || "sin término"}` }
  }

  return { matched: false, title: "Ayuda" }
}

export function getLocalCapabilities(role: UserRole) {
  const capabilities: [IAToolName, string][] = [
    ["getDashboardSummary", "resumen operativo del sistema"],
    ["getLowStockProducts", "productos con stock bajo"],
    ["getExpiredProducts", "lotes vencidos o próximos a vencer"],
    ["searchProducts", "reporte de inventario y búsqueda por nombre, categoría o presentación"],
    ["getTopSellingProducts", "productos más vendidos"],
    ["getSalesSummary", "ventas, auditoría y propuestas de compra"],
    ["getAppointmentSchedule", "horarios, estados y podólogos de las citas"],
    ["searchPatients", "búsqueda de pacientes e historial clínico"],
    ["getMostCommonClinicalConditions", "estadísticas clínicas"],
  ]
  const base = capabilities.filter(([tool]) => checkToolPermission(tool, role)).map(([, label]) => label)
  if (base.length === 0) return "Tu rol no tiene acceso al asistente. Contacta al administrador."

  return `### Consultas disponibles

Puedo ayudarte con información autorizada del sistema:

${base.map((item) => `- ${item}`).join("\n")}

${role === "RECEPCIONISTA" ? 'Prueba: **“¿Qué citas hay hoy?”**, **“Citas confirmadas de mañana”** o **“Citas del 2026-11-15”**.' : role === "DOCTOR" ? 'Prueba: **“¿Qué citas hay hoy?”**, **“Busca paciente Ana”** o **“Condiciones frecuentes”**.' : 'Prueba: **“¿Qué productos tienen stock bajo?”** o **“Busca Paracetamol en el inventario”**.'}`
}

function money(value: unknown) {
  const amount = Number(value ?? 0)
  return `C$${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`
}

function cell(value: unknown) {
  return String(value ?? "—").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim()
}

function table(headers: string[], rows: unknown[][]) {
  if (rows.length === 0) return "No se encontraron registros para esta consulta."
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n")
}

export function formatLocalToolResult(
  intent: LocalIntent,
  result: ToolResult<unknown>,
  role: UserRole
) {
  if (!result.ok) return `### ${intent.title}\n\nNo pude completar la consulta: ${result.error}`

  const data: any = result.data
  let body = ""

  switch (intent.toolName) {
    case "getDashboardSummary":
      body = table(["Indicador", "Valor"], [
        ["Productos activos", data.totalProductos],
        ["Unidades en inventario", data.totalStockUnidades],
        ["Productos con stock bajo", data.productosStockBajo],
        ["Lotes por vencer", data.lotesPorVencer],
        ["Lotes vencidos", data.lotesVencidos],
        ...(role === "ADMIN" ? [["Ventas de hoy", data.ventasHoy ?? 0], ["Ingresos últimos 30 días", money(data.ingresosMes)]] : []),
      ])
      break
    case "getLowStockProducts":
      body = table(["Producto", "Stock", "Mínimo", "Acción"], (data ?? []).map((p: any) => [p.nombre, p.stockActual, p.stockMinimo ?? "—", p.stockActual === 0 ? "Urgente" : "Reabastecer"]))
      break
    case "getExpiredProducts":
      body = table(["Producto", "Lote", "Vencimiento", "Stock"], (data ?? []).map((p: any) => [p.nombre, p.loteVencido?.codigoLote, p.loteVencido?.fechaVencimiento, p.loteVencido?.stockActual]))
      break
    case "getProductsNearExpiration":
      body = table(["Producto", "Lote", "Vence", "Días", "Stock"], (data ?? []).map((p: any) => [p.nombre, p.lote?.codigoLote, p.lote?.fechaVencimiento, p.lote?.diasParaVencer, p.lote?.stockActual]))
      break
    case "searchProducts":
      body = table(["ID", "Producto", "Presentación", "Stock", "Precio"], (data ?? []).map((p: any) => [p.id, p.nombre, p.formaFarmaceutica ?? "—", p.stockActual, money(p.precioVenta)]))
      break
    case "getTopSellingProducts":
      body = table(["#", "Producto", "Unidades", ...(role === "ADMIN" ? ["Facturado"] : [])], (data ?? []).map((p: any, index: number) => [index + 1, p.nombre, p.cantidadVendida, ...(role === "ADMIN" ? [money(p.totalFacturado)] : [])]))
      break
    case "getSalesSummary": {
      const totals = (data ?? []).reduce((acc: any, day: any) => ({ count: acc.count + Number(day.cantidadFacturas || 0), amount: acc.amount + Number(day.totalMonto || 0) }), { count: 0, amount: 0 })
      body = `**Ventas:** ${totals.count} · **Total:** ${money(totals.amount)}\n\n${table(["Fecha", "Facturas", "Total"], (data ?? []).slice(-15).map((day: any) => [day.fecha, day.cantidadFacturas, money(day.totalMonto)]))}`
      break
    }
    case "getAuditAlerts":
      body = (data ?? []).length === 0 ? "No se detectaron alertas con los criterios actuales." : (data ?? []).map((alert: any) => `- **${cell(alert.tipo)}:** ${cell(alert.descripcion)}`).join("\n")
      break
    case "getSuggestedPurchaseOrder":
      body = `${table(["Producto", "Cantidad", "Proveedor", "Motivo"], (data?.items ?? []).map((item: any) => [item.nombreProducto, item.cantidadSugerida, item.proveedorSugerido ?? "Por definir", item.motivo]))}\n\n> Esta es una propuesta. Requiere revisión y confirmación humana antes de registrar una compra.`
      break
    case "searchPatients":
      body = `${table(["ID", "Paciente", "Cédula", "Consultas", "Última consulta"], (data ?? []).map((p: any) => [p.id, p.nombreCompleto, p.cedula, p.totalConsultas, p.ultimaConsulta]))}\n\n> Información confidencial para uso del personal autorizado.`
      break
    case "getPatientClinicalHistory":
      body = `**Paciente:** ${cell(data.paciente.nombreCompleto)}\n\n**Alergias:** ${cell(data.paciente.alergias || "Sin registro")}\n\n**Antecedentes:** ${cell(data.paciente.antecedentes || "Sin registro")}\n\n${table(["Fecha", "Profesional", "Diagnósticos", "Tratamientos", "Plan"], data.consultas.map((consulta: any) => [consulta.fecha, consulta.doctor, consulta.diagnosticos.join(", "), consulta.tratamientos.join(", "), consulta.plan]))}\n\n> Información clínica confidencial. No sustituye el criterio del profesional de salud.`
      break
    case "getMostCommonClinicalConditions":
      body = `${table(["Condición", "Código", "Frecuencia"], (data ?? []).map((item: any) => [item.nombre, item.codigo, item.frecuencia]))}\n\n> Tendencia estadística; no constituye un diagnóstico médico.`
      break
    case "getAppointmentSchedule": {
      const agenda = result.data as ReturnType<typeof appointmentScheduleResult>
      const fechas = agenda.desde === agenda.hasta ? agenda.desde : `${agenda.desde} a ${agenda.hasta}`
      body = `**Periodo:** ${fechas}\n\n${table(["Fecha y hora", "Estado", "Podólogo"], agenda.citas.map((cita) => [formatAppointmentDate(cita.fecha), APPOINTMENT_LABELS[cita.estado as AppointmentStatus] ?? cita.estado, cita.podologo ?? "Sin asignar"]))}`
      if (agenda.hayMas) body += "\n\nSe muestran las primeras citas. Consulta una fecha concreta para acotar la búsqueda."
      break
    }
    default:
      body = "Consulta completada correctamente."
  }

  const { total, offset = 0, limit } = result.meta ?? {}
  if (typeof total === "number" && limit && Array.isArray(data)) {
    body += `\n\nMostrando ${data.length ? offset + 1 : 0}–${offset + data.length} de ${total} registros.`
    if (offset + data.length < total) body += ` Pide la **página ${Math.floor(offset / limit) + 2}** de esta consulta para continuar.`
  }
  const source = result.meta?.fuenteDatos ? `\n\n---\nDatos consultados: ${result.meta.fuenteDatos}` : ""
  return `### ${intent.title}\n\n${body}${source}`
}
