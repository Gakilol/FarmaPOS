export const rolePreviews = {
  EMPLEADO: { label: "Empleado", pages: ["/ventas/nueva", "/caja", "/clientes", "/ia"] },
  DOCTOR: { label: "Podólogo", pages: ["/citas", "/clinica", "/pacientes", "/clinica/servicios", "/ia"] },
  RECEPCIONISTA: { label: "Recepcionista", pages: ["/citas", "/ia"] },
} as const

export type RolePreview = keyof typeof rolePreviews

export const rolePreviewEndpoint = "/api/auth/role-preview"
export const rolePreviewAssistantEndpoint = "/api/ia/preview"
export const rolePreviewQuery = "vista-rol"

export function isRolePreview(role: unknown): role is RolePreview {
  return typeof role === "string" && Object.hasOwn(rolePreviews, role)
}

export function isRolePreviewPage(role: RolePreview, pathname: string) {
  return rolePreviews[role].pages.some((page) => page === pathname)
}
