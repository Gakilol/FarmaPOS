import assert from "node:assert/strict"
import { checkToolPermission, resolveRole, getAllowedTools } from "../lib/ia/permissions"
import { detectLocalIntent, getLocalCapabilities } from "../lib/ia/local-assistant"
import { getNavigationModules, getActiveNavigationHref } from "../lib/navigation"
import { conversationAccess } from "../lib/ia/conversation-access"
import { isRolePreviewPage } from "../lib/role-preview"
import { answerPreviewQuestion } from "../lib/ia/preview-assistant"
import { GetAppointmentScheduleSchema } from "../lib/ia/schemas"
import { getAppointmentScheduleRange } from "../lib/ia/appointment-schedule"
import { Prisma } from "@prisma/client"

for (const tool of ["getDashboardSummary", "getLowStockProducts", "getExpiredProducts", "getProductsNearExpiration", "searchProducts", "getProductDetails", "getProductLots", "getTopSellingProducts", "getSalesSummary", "getAuditAlerts", "getInventoryMovements", "createPurchaseDraft", "createInventoryAdjustmentDraft", "getSuggestedPurchaseOrder"] as const) {
  assert.equal(checkToolPermission(tool, "DOCTOR"), false, `DOCTOR no puede consultar ${tool}`)
  assert.equal(checkToolPermission(tool, "ADMIN"), true)
}
for (const tool of ["searchPatients", "getPatientClinicalHistory", "getMostCommonClinicalConditions"] as const) {
  assert.equal(checkToolPermission(tool, "DOCTOR"), true)
  assert.equal(checkToolPermission(tool, "ADMIN"), true)
  assert.equal(checkToolPermission(tool, "EMPLEADO"), false)
  assert.equal(checkToolPermission(tool, "UNKNOWN"), false)
}
assert.equal(getLocalCapabilities("DOCTOR").includes("stock bajo"), false)
assert.equal(getLocalCapabilities("EMPLEADO").includes("historial clínico"), false)
assert.equal(detectLocalIntent("Resumen de ventas entre 2026-10-01 y 2026-10-25").toolName, "getSalesSummary")
assert.equal(detectLocalIntent("Historial clínico del paciente 42").toolName, "getPatientClinicalHistory")
assert.equal(resolveRole("ADMIN"), "ADMIN")
assert.equal(resolveRole("DOCTOR"), "DOCTOR")
assert.equal(resolveRole("EMPLEADO"), "EMPLEADO")
assert.equal(resolveRole("1"), "UNKNOWN")
assert.equal(resolveRole("toString"), "UNKNOWN")
assert.equal(resolveRole("RECEPCIONISTA"), "RECEPCIONISTA")
assert.deepEqual(getNavigationModules("RECEPCIONISTA").flatMap(m => m.links.map(l => l.href)), ["/citas", "/ia"])
assert.deepEqual(getAllowedTools("RECEPCIONISTA"), ["getAppointmentSchedule"])
assert.equal(checkToolPermission("getAppointmentSchedule", "DOCTOR"), true)
assert.equal(checkToolPermission("getAppointmentSchedule", "EMPLEADO"), false)
assert.deepEqual(detectLocalIntent("Citas confirmadas del 2026-11-05").args, { periodo: "hoy", fecha: "2026-11-05", estado: "CONFIRMADA" })
assert.equal(GetAppointmentScheduleSchema.safeParse({ fecha: "2026-02-30" }).success, false)
const schedule = getAppointmentScheduleRange(GetAppointmentScheduleSchema.parse({ fecha: "2026-11-05", periodo: "semana" }))
assert.equal(schedule.start.toISOString(), "2026-11-05T06:00:00.000Z")
assert.equal(schedule.end.toISOString(), "2026-11-12T06:00:00.000Z")
for (const role of ["DOCTOR", "EMPLEADO", "RECEPCIONISTA"] as const) assert.equal(isRolePreviewPage(role, "/ia"), true)
assert.match(answerPreviewQuestion("Busca Suero", "EMPLEADO").text, /Suero oral 500 mL[\s\S]*Datos de demostración/)
assert.match(answerPreviewQuestion("Busca paciente de demostración", "DOCTOR").text, /Paciente de demostración/)
assert.match(answerPreviewQuestion("Citas de hoy", "RECEPCIONISTA").text, /Podólogo de demostración/)
assert.doesNotMatch(answerPreviewQuestion("Citas de hoy", "RECEPCIONISTA").text, /Paciente de demostración|Control de podología/)
assert.match(answerPreviewQuestion("Historial clínico del paciente 42", "RECEPCIONISTA").text, /Acceso restringido/)
assert.match(answerPreviewQuestion("Resumen de ventas", "EMPLEADO").text, /Acceso restringido/)
assert.equal(getNavigationModules("ADMIN").flatMap(m => m.links).some(l => ["/ia/ocr", "/compras/recomendaciones"].includes(l.href)), false)
assert.equal(checkToolPermission("getSalesSummary", "INVALID" as never), false)
assert.equal(getAllowedTools("UNKNOWN").length, 0)
assert.deepEqual(getNavigationModules("ADMIN").map((m) => m.id), ["diario", "podologia", "inventario", "ia", "configuracion"])
assert.deepEqual(getNavigationModules("DOCTOR").map((m) => m.id), ["diario", "podologia", "ia"])
assert.deepEqual(getNavigationModules("EMPLEADO").map((m) => m.id), ["diario", "ia"])
assert.equal(getActiveNavigationHref(getNavigationModules("ADMIN"), "/pacientes/resumen"), "/pacientes/resumen")
assert.equal(getActiveNavigationHref(getNavigationModules("ADMIN"), "/citas"), "/citas")
assert.deepEqual(conversationAccess(8, "EMPLEADO"), { idUsuario: 8, importaciones: { none: {} }, mensajes: { every: { AND: [{ metadata: { path: ["accessRole"], not: Prisma.AnyNull } }, { metadata: { path: ["accessRole"], equals: "EMPLEADO" } }] } } })
assert.deepEqual(conversationAccess(8, "RECEPCIONISTA"), { idUsuario: 8, importaciones: { none: {} }, mensajes: { every: { AND: [{ metadata: { path: ["accessRole"], not: Prisma.AnyNull } }, { metadata: { path: ["accessRole"], equals: "RECEPCIONISTA" } }] } } })
assert.deepEqual(conversationAccess(8, "ADMIN"), { idUsuario: 8 })
assert.deepEqual(conversationAccess(8, "INVALID"), { idUsuario: 8, AND: [{ id: { in: [] } }] })
console.log("IA: aislamiento clínico, permisos y selección de consultas correctos")
