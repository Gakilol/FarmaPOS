import { demoAppointment } from "../role-preview-data"
import type { RolePreview } from "../role-preview"
import { appointmentScheduleResult, getAppointmentScheduleRange } from "./appointment-schedule"
import { detectLocalIntent, formatLocalToolResult, getLocalCapabilities, type LocalIntent } from "./local-assistant"
import { checkToolPermission } from "./permissions"
import { GetAppointmentScheduleSchema, safeParseToolArgs } from "./schemas"
import type { ToolResult } from "./types"

const products = [
  { id: 1, nombre: "Suero oral 500 mL", stockActual: 24, stockMinimo: 10, precioVenta: 55, cantidadVendida: 16 },
  { id: 2, nombre: "Paracetamol 500 mg", stockActual: 5, stockMinimo: 10, precioVenta: 5, cantidadVendida: 12 },
]
const demoPatient = { id: 42, nombreCompleto: "Paciente de demostración", totalConsultas: 0 }

function demoToolResult(intent: LocalIntent): ToolResult<unknown> {
  const source = { fuenteDatos: "Datos de demostración" }
  const success = (data: unknown): ToolResult<unknown> => ({ ok: true, data, meta: source })

  switch (intent.toolName) {
    case "getAppointmentSchedule": {
      const filters = safeParseToolArgs(GetAppointmentScheduleSchema, intent.args)
      if (!filters.success) return { ok: false, error: filters.error, code: "INVALID_PARAMS" }
      const range = getAppointmentScheduleRange(filters.data)
      const cita = demoAppointment()
      const timestamp = Date.parse(cita.fecha)
      const matches = timestamp >= +range.start && timestamp < +range.end && (!filters.data.estado || filters.data.estado === cita.estado)
      return success(appointmentScheduleResult(range, matches ? [cita] : []))
    }
    case "getDashboardSummary":
      return success({ totalProductos: products.length, totalStockUnidades: 29, productosStockBajo: 1, lotesPorVencer: 1, lotesVencidos: 0 })
    case "getLowStockProducts":
      return success(products.filter((product) => product.stockActual <= product.stockMinimo))
    case "searchProducts": {
      const query = String(intent.args?.query ?? "").toLowerCase()
      return success(products.filter((product) => product.nombre.toLowerCase().includes(query)))
    }
    case "getTopSellingProducts":
      return success(products)
    case "getExpiredProducts":
      return success([])
    case "getProductsNearExpiration": {
      const dias = 7
      const fechaVencimiento = new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
      return success(Number(intent.args?.dias) < dias ? [] : [{ nombre: products[1].nombre, lote: { codigoLote: "DEMO-01", fechaVencimiento, diasParaVencer: dias, stockActual: 5 } }])
    }
    case "searchPatients": {
      const query = String(intent.args?.query ?? "").toLowerCase()
      return success(demoPatient.nombreCompleto.toLowerCase().includes(query) ? [demoPatient] : [])
    }
    case "getPatientClinicalHistory":
      return intent.args?.pacienteId === demoPatient.id
        ? success({ paciente: demoPatient, consultas: [] })
        : { ok: false, error: "No se encontró ese paciente de demostración.", code: "NOT_FOUND" }
    case "getMostCommonClinicalConditions":
      return success([])
    default:
      return { ok: false, error: "Esta consulta no tiene un ejemplo en la vista previa.", code: "NOT_FOUND" }
  }
}

export function answerPreviewQuestion(message: string, role: RolePreview) {
  const intent = detectLocalIntent(message)
  const mode = "role_preview"
  if (intent.medicalDisclaimer || !intent.toolName) return { text: getLocalCapabilities(role), toolsUsed: [], mode }
  if (!checkToolPermission(intent.toolName, role)) {
    return { text: "### Acceso restringido\n\nEsta consulta está fuera del alcance del rol en la vista previa.", toolsUsed: [], mode }
  }
  return { text: formatLocalToolResult(intent, demoToolResult(intent), role), toolsUsed: [intent.toolName], mode }
}
