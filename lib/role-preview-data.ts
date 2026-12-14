import type { RolePreview } from "@/lib/role-preview"

export const demoUserId = -1
const patient = {
  id: -2, nombreCompleto: "Paciente de demostración", cedula: null, telefono: null,
  correo: null, direccion: null, sexo: null, fechaNacimiento: null, activo: true, tipoPerfil: "CLINICA",
  consentimientoWhatsApp: false,
}
const professional = { id: -3, nombreCompleto: "Podólogo de demostración" }

export function demoAppointment() {
  const now = new Date().toISOString()
  return {
    id: -1, idCliente: patient.id, idPodologo: professional.id, cliente: patient, podologo: professional,
    fecha: now, duracion: 30, estado: "CONFIRMADA", motivo: "Control de podología", updatedAt: now,
  }
}

export function rolePreviewData(role: RolePreview, pathname: string) {
  if (role === "EMPLEADO") {
    switch (pathname) {
      case "/api/caja": {
        const now = new Date().toISOString()
        return {
          sesiones: [{
            id: -1, idUsuario: demoUserId, estado: "ABIERTA", abiertaEn: now, montoInicial: 500,
            usuario: { nombreCompleto: "Empleado de demostración" }, ventas: [], movimientos: [],
            resumen: { pagos: { EFECTIVO: 0, TARJETA: 0, TRANSFERENCIA: 0 }, totalVendido: 0, ventasCount: 0, montoEsperadoActual: 500 },
          }],
          total: 1, page: 1, pages: 1, ultimaActualizacion: now,
        }
      }
      case "/api/clientes": return [{ ...patient, id: -4, nombreCompleto: "Cliente de demostración", tipoPerfil: "FARMACIA" }]
      case "/api/clientes/by-cedula": return { encontrado: false }
      case "/api/descuentos": return []
      case "/api/ventas/pausadas": return { pausadas: [] }
      default: return undefined
    }
  }

  switch (pathname) {
    case "/api/agenda/pacientes": return [patient]
    case "/api/agenda/podologos": return [professional]
    case "/api/clinica/citas": return [{ ...demoAppointment(), ...(role === "DOCTOR" ? { atencion: null } : {}) }]
  }
  if (role !== "DOCTOR") return undefined

  switch (pathname) {
    case "/api/pacientes":
    case "/api/clientes": return [patient]
    case `/api/pacientes/${patient.id}`: return { ...patient, datosClinicos: null, atenciones: [], recetas: [], examenes: [] }
    case "/api/productos":
    case "/api/clinica/diagnosticos":
    case "/api/clinica/tratamientos":
    case "/api/clinica/atenciones":
    case "/api/clinica/recetas":
    case "/api/clinica/examenes":
    case "/api/servicios-podologia": return []
    default: return undefined
  }
}
