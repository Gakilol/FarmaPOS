/**
 * lib/ia/permissions.ts
 * Matriz de permisos de herramientas de IA por rol.
 * La validación SIEMPRE ocurre en el backend antes de ejecutar cualquier herramienta.
 * No se confía únicamente en instrucciones del prompt del sistema.
 */

import type { IAToolName, UserRole } from "./types"

// ---------------------------------------------------------------------------
// Mapa de permisos: qué herramientas puede invocar cada rol
// ---------------------------------------------------------------------------

const PERMISOS_POR_ROL: Record<UserRole, Set<IAToolName>> = {
  ADMIN: new Set<IAToolName>([
    "getDashboardSummary",
    "getLowStockProducts",
    "getExpiredProducts",
    "getProductsNearExpiration",
    "searchProducts",
    "getProductDetails",
    "getProductLots",
    "getTopSellingProducts",
    "getSalesSummary",
    "getInventoryMovements",
    "getAuditAlerts",
    "createPurchaseDraft",
    "createInventoryAdjustmentDraft",
    "getSuggestedPurchaseOrder",
    "getAppointmentSchedule",
    // Clínicas
    "searchPatients",
    "getPatientClinicalHistory",
    "getMostCommonClinicalConditions",
  ]),
  DOCTOR: new Set<IAToolName>([
    // El módulo FARMACIA no está autorizado para DOCTOR.
    "searchPatients",
    "getPatientClinicalHistory",
    "getMostCommonClinicalConditions",
    "getAppointmentSchedule",
  ]),
  EMPLEADO: new Set<IAToolName>([
    "getDashboardSummary",
    "getLowStockProducts",
    "getExpiredProducts",
    "getProductsNearExpiration",
    "searchProducts",
    "getProductDetails",
    "getProductLots",
    // getTopSellingProducts: solo en modo sin datos financieros (manejado en tools.ts)
    "getTopSellingProducts",
    // getSalesSummary, getInventoryMovements, getAuditAlerts: DENEGADOS para EMPLEADO
    // createPurchaseDraft, createInventoryAdjustmentDraft, getSuggestedPurchaseOrder: DENEGADOS
    // Herramientas clínicas: DENEGADAS para EMPLEADO
  ]),
  RECEPCIONISTA: new Set<IAToolName>(["getAppointmentSchedule"]),
  UNKNOWN: new Set<IAToolName>([]),
}

// ---------------------------------------------------------------------------
// Herramientas que exponen datos financieros y deben ser filtradas por rol
// ---------------------------------------------------------------------------

export const HERRAMIENTAS_SOLO_ADMIN: Set<IAToolName> = new Set([
  "getSalesSummary",
  "getInventoryMovements",
  "getAuditAlerts",
  "createPurchaseDraft",
  "createInventoryAdjustmentDraft",
  "getSuggestedPurchaseOrder",
])

/**
 * Campos financieros que deben ocultarse para el rol EMPLEADO
 * (manejado dentro de cada función en tools.ts)
 */
export const CAMPOS_FINANCIEROS_OCULTOS_PARA_EMPLEADO = [
  "precioCompra",
  "costoCompra",
  "ingresosMes",
  "ventasHoy",
  "totalFacturado",
  "totalMonto",
] as const

// ---------------------------------------------------------------------------
// Función de verificación de permisos
// ---------------------------------------------------------------------------

/**
 * Verifica si un rol tiene permiso para invocar una herramienta específica.
 * Retorna `true` si está permitido, `false` si debe denegarse.
 */
export function checkToolPermission(toolName: IAToolName, rol: UserRole): boolean {
  const permisos = PERMISOS_POR_ROL[rol]
  return permisos?.has(toolName) ?? false
}

/** El nombre se obtiene de la cuenta vigente, nunca de IDs de seed ni del cliente. */
export function resolveRole(rolNombre: string): UserRole {
  return rolNombre === "ADMIN" || rolNombre === "DOCTOR" || rolNombre === "EMPLEADO" || rolNombre === "RECEPCIONISTA"
    ? rolNombre : "UNKNOWN"
}

export function getAllowedTools(rol: UserRole): IAToolName[] {
  return [...(PERMISOS_POR_ROL[rol] ?? [])]
}

export const IA_ROLE_SCOPE: Record<UserRole, { label: string; description: string; placeholder: string }> = {
  ADMIN: {
    label: "Administración · Acceso completo",
    description: "Inventario, ventas, compras, auditoría y podología. Las importaciones requieren tu confirmación.",
    placeholder: "Consulta ventas, inventario, pacientes o adjunta un Excel…",
  },
  DOCTOR: {
    label: "Podología · Acceso clínico",
    description: "Agenda de podología, pacientes, historial clínico y condiciones frecuentes.",
    placeholder: "Busca un paciente o consulta su historial clínico…",
  },
  EMPLEADO: {
    label: "Empleado · Operación de farmacia",
    description: "Productos, precios de venta, existencias, lotes y rotación. Sin costos, finanzas globales ni datos clínicos.",
    placeholder: "Consulta productos, precios de venta, stock o vencimientos…",
  },
  RECEPCIONISTA: {
    label: "Recepción · Agenda de podología",
    description: "Consulta fechas, horarios, estados y podólogos asignados. Los expedientes clínicos y los datos de farmacia quedan reservados a sus roles.",
    placeholder: "Consulta las citas de hoy, mañana o una fecha…",
  },
  UNKNOWN: { label: "Sin acceso", description: "Tu cuenta no tiene un rol autorizado para el asistente.", placeholder: "Acceso no disponible" },
}

/**
 * Determina si el rol actual debe recibir datos financieros.
 * Un EMPLEADO nunca debe recibir costos de compra, ganancias ni totales de facturación.
 */
export function canViewFinancialData(rol: UserRole): boolean {
  return rol === "ADMIN"
}
