const PUBLIC_PATIENT_PAGE = /^\/paciente\/resumen\/[A-Za-z0-9_-]{43}\/?$/
const PUBLIC_PATIENT_API = /^\/api\/paciente\/resumen\/[A-Za-z0-9_-]{43}\/?$/

export function isPublicPatientRequest(pathname: string, method: string) {
  if (method !== "GET" && method !== "HEAD") return false
  return PUBLIC_PATIENT_PAGE.test(pathname) || PUBLIC_PATIENT_API.test(pathname)
}

const CALENDAR_TOKEN = "[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"
export function isPublicAppointmentRequest(pathname: string, method: string) {
  if (!["GET", "HEAD"].includes(method) || pathname.length > 2048) return false
  return new RegExp(`^/cita/calendario/${CALENDAR_TOKEN}/?$`).test(pathname) || new RegExp(`^/api/cita/calendario/${CALENDAR_TOKEN}/ics/?$`).test(pathname)
}
