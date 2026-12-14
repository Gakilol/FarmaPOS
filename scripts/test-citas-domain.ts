import assert from "node:assert/strict"
import { appointmentDateFields, appointmentMessage, appointmentGoogleUrl, appointmentWhatsAppUrl, appointmentsOverlap, allowedAppointmentTransitions, type Appointment } from "../lib/appointments"
import { isPublicAppointmentRequest } from "../lib/public-routes"
import { agendaDays, agendaWeekStart, matchesAgendaPeriod, shiftAgendaDay } from "../lib/agenda"
import { citaSchema } from "../lib/validations"
const a = { fecha: "2030-10-26T23:45:00-06:00", duracion: 30 }
assert.deepEqual(appointmentDateFields(a.fecha), { date: "2030-10-26", time: "23:45" })
assert.deepEqual(appointmentDateFields("2030-10-27T05:45:00Z"), { date: "2030-10-26", time: "23:45" })
assert.equal(appointmentsOverlap(a, { fecha: "2030-10-27T00:00:00-06:00", duracion: 30 }), true)
assert.equal(appointmentsOverlap(a, { fecha: "2030-10-27T00:15:00-06:00", duracion: 30 }), false)
assert.equal(appointmentsOverlap(a, { fecha: "2030-10-26T23:30:00-06:00", duracion: 60 }), true)
assert.equal(new URL(appointmentGoogleUrl(a)).searchParams.get("dates"), "20301027T054500Z/20301027T054500Z")
assert.equal(appointmentWhatsAppUrl("8888-9999", "Hola"), "https://wa.me/50588889999?text=Hola")
assert.equal(appointmentWhatsAppUrl("+1 (202) 555-0123", "Hola"), "https://wa.me/12025550123?text=Hola")
assert.equal(appointmentWhatsAppUrl("no-number", "Hola"), null)
assert.equal(appointmentWhatsAppUrl("123", "Hola"), null)
assert.deepEqual(allowedAppointmentTransitions("CANCELADA", "ADMIN"), [])
assert.deepEqual(allowedAppointmentTransitions("PENDIENTE", "EMPLEADO"), [])
assert.ok(!allowedAppointmentTransitions("PENDIENTE", "RECEPCIONISTA").includes("COMPLETADA"))
assert.ok(allowedAppointmentTransitions("REPROGRAMADA", "DOCTOR").includes("EN_PROGRESO"))
const cita = { ...a, cliente: { nombreCompleto: "Paciente", telefono: "88889999" }, motivo: "NO PUBLICAR NOTAS" } as unknown as Appointment
for (const tipo of ["CREADA", "CONFIRMADA", "RECORDATORIO", "UNA_HORA", "CANCELADA", "REPROGRAMADA"] as const) {
 const message = appointmentMessage(cita, tipo, "https://example.com/cal")
 assert.ok(message.includes("FarmaPOS")); assert.ok(!message.includes("NO PUBLICAR NOTAS"))
 assert.ok(!message.includes("Duración"))
 assert.equal(message.includes("https://example.com/cal"), tipo !== "CANCELADA")
}
assert.ok(!appointmentMessage(cita, "CREADA").includes("está confirmada"))
const token = "abc.def.ghi"
assert.equal(isPublicAppointmentRequest(`/cita/calendario/${token}`, "GET"), true)
assert.equal(isPublicAppointmentRequest(`/api/cita/calendario/${token}/ics`, "GET"), true)
assert.equal(isPublicAppointmentRequest(`/api/cita/calendario/${token}/ics`, "POST"), false)
assert.equal(isPublicAppointmentRequest(`/cita/calendario/${token}/extra`, "GET"), false)
assert.equal(isPublicAppointmentRequest(`/api/clinica/citas/1/compartir`, "GET"), false)
assert.equal(shiftAgendaDay("2026-12-31", 1), "2027-01-01")
assert.equal(agendaWeekStart("2026-11-01"), "2026-10-26")
assert.deepEqual(agendaDays("2026-10-31", 3), ["2026-10-31", "2026-11-01", "2026-11-02"])
assert.equal(agendaDays("2026-11-01", 7)[6], "2026-11-01")
const night = { ...cita, fecha: "2026-10-28T05:59:00Z", estado: "CONFIRMADA" } as Appointment
assert.equal(matchesAgendaPeriod(night, "HOY", "2026-10-27"), true)
assert.equal(matchesAgendaPeriod(night, "MANANA", "2026-10-27"), false)
assert.equal(matchesAgendaPeriod(night, "FECHA", "2026-10-27"), true)
assert.equal(matchesAgendaPeriod(night, "FECHA", "2026-10-28"), false)
assert.equal(matchesAgendaPeriod({ ...night, estado: "CANCELADA" }, "HISTORIAL", "2026-10-27"), true)
assert.ok(citaSchema.safeParse({ idCliente: 1, idPodologo: 2, fecha: "2030-10-26T15:00:00-06:00" }).success)
assert.ok(!citaSchema.safeParse({ idCliente: 1, fecha: "2030-10-26T15:00:00-06:00" }).success)
assert.ok(!citaSchema.safeParse({ idCliente: 1, idPodologo: 2, fecha: "2030-10-26T15:00:01-06:00" }).success)
assert.ok(!citaSchema.safeParse({ idCliente: 1, idPodologo: 2, fecha: "2030-10-26T15:00:00-06:00", duracion: 60 }).success)
console.log("Citas: hora única, podólogo requerido, fechas de Nicaragua, periodos, estados, mensajes y rutas públicas OK")
