import { readAppointmentCalendar } from "@/lib/appointment-calendar"
import { appointmentGoogleUrl, formatAppointmentDate } from "@/lib/appointments"
export const dynamic = "force-dynamic"
export const metadata = { title: "Tu cita — FarmaPOS", robots: { index: false, follow: false }, referrer: "no-referrer" }
export default async function CalendarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const cita = await readAppointmentCalendar(token)
  return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground"><section className="w-full max-w-md space-y-5 rounded-xl border bg-card p-6">
    <p className="text-sm font-semibold text-primary">FarmaPOS · Podología</p>
    {cita ? <><h1 className="text-2xl font-semibold">Tu próxima cita</h1><p>{formatAppointmentDate(cita.fecha)}</p><p className="text-sm text-muted-foreground">Hora de Nicaragua. Preséntate 5 minutos antes.</p>
      <a className="block rounded-md bg-primary p-3 text-center font-medium text-primary-foreground" href={appointmentGoogleUrl(cita)} target="_blank" rel="noreferrer">Agregar a Google Calendar</a>
      <a className="block rounded-md border p-3 text-center" href={`/api/cita/calendario/${encodeURIComponent(token)}/ics`}>Descargar para Apple / Outlook</a>
      <p className="text-xs text-muted-foreground">Si cambia tu horario, solicita el enlace actualizado a la clínica.</p></>
      : <><h1 className="text-2xl font-semibold">Enlace no disponible</h1><p className="text-muted-foreground">La cita cambió, fue cancelada o el enlace venció. Solicita un enlace actualizado a la clínica.</p></>}
  </section></main>
}
