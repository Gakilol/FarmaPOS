"use client"

import { useEffect, useRef } from "react"
import { Plus } from "lucide-react"
import { APPOINTMENT_LABELS, appointmentDateFields, type Appointment } from "@/lib/appointments"
import { agendaDayLabel, agendaTimeLabel } from "@/lib/agenda"
import { AppointmentOpenButton } from "@/components/appointment-open-button"

export function AppointmentAgenda({ days, appointments, now, onSelect, onReserve }: {
  days: string[]; appointments: Appointment[]; now: number
  onSelect: (cita: Appointment) => void
  onReserve?: (day: string, time: string) => void
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const today = appointmentDateFields(new Date(now)).date
  const currentTime = appointmentDateFields(new Date(now)).time
  const currentHour = Number(currentTime.slice(0, 2))
  const appointmentHours = appointments.map(c => Number(appointmentDateFields(c.fecha).time.slice(0, 2)))
  const start = Math.min(6, ...appointmentHours)
  const end = Math.max(20, ...appointmentHours)
  const hours = Array.from({ length: end - start + 1 }, (_, index) => start + index)
  const daysKey = days.join(",")
  useEffect(() => {
    const target = scroll.current?.querySelector<HTMLElement>(`[data-hour="${Math.max(start, Math.min(currentHour, 18))}"]`)
    if (scroll.current && target) scroll.current.scrollTop = Math.max(0, target.offsetTop - 110)
  }, [daysKey, start, currentHour])

  return <section aria-label="Calendario de citas" className="overflow-hidden rounded-xl border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-xs text-muted-foreground"><p>Hora de Nicaragua · Doble clic en el paciente para ver su cita. En móvil, toca una vez.</p><p>Las citas muestran su hora de inicio.</p></div>
    <div ref={scroll} tabIndex={0} aria-label="Agenda por horas; desplázate para ver otros horarios y días" className="relative max-h-[65dvh] min-h-80 scroll-pt-28 scroll-pb-2 overflow-auto">
      <div className="grid" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(160px, 1fr))` }}>
        <div className="sticky left-0 top-0 z-30 border-b border-r bg-card p-3 text-xs text-muted-foreground">Hora</div>
        {days.map(day => <div key={day} className={`sticky top-0 z-20 border-b border-r px-3 py-3 text-center last:border-r-0 ${day === today ? "bg-accent text-accent-foreground" : "bg-card"}`}>
          <p className="text-xs capitalize">{agendaDayLabel(day, { weekday: "long" })}</p><p className="mt-1 text-lg font-semibold">{agendaDayLabel(day, { day: "numeric", month: "short" })}</p>
          <p className="mt-1 text-xs">{appointments.filter(c => appointmentDateFields(c.fecha).date === day).length} citas</p>
        </div>)}
        {hours.map(hour => {
          const hourLabel = `${String(hour).padStart(2, "0")}:00`
          return <div key={hour} data-hour={hour} className="col-span-full grid grid-cols-subgrid">
            <div className="sticky left-0 z-10 border-b border-r bg-card px-2 py-3 text-right text-xs font-medium tabular-nums text-muted-foreground">{hour === 0 ? "12 a. m." : hour < 12 ? `${hour} a. m.` : hour === 12 ? "12 p. m." : `${hour - 12} p. m.`}</div>
            {days.map(day => {
              const items = appointments.filter(c => { const fields = appointmentDateFields(c.fecha); return fields.date === day && Number(fields.time.slice(0, 2)) === hour })
              const future = +new Date(`${day}T${hourLabel}:00-06:00`) > now
              return <div key={day} className={`relative min-h-28 min-w-0 space-y-2 border-b border-r p-2 last:border-r-0 ${day === today ? "bg-primary/[0.025]" : ""}`}>
                {day === today && hour === currentHour && <div aria-label={`Hora actual ${currentTime}`} className="flex items-center gap-1 text-[11px] font-semibold text-destructive"><span>{currentTime}</span><span className="h-px flex-1 bg-destructive" /></div>}
                {items.map(c => <AppointmentOpenButton key={c.id} onOpen={() => onSelect(c)} className={`block min-h-11 w-full rounded-lg border border-primary/25 px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring ${c.estado === "CANCELADA" || c.estado === "NO_SHOW" ? "bg-muted" : "bg-accent/70"}`} label={`${c.cliente.nombreCompleto}, ${agendaTimeLabel(c.fecha)}, ${c.podologo?.nombreCompleto || "Sin asignar"}, ${APPOINTMENT_LABELS[c.estado]}. Abrir detalles de la cita.`}>
                  <p className="truncate text-sm font-semibold">{c.cliente.nombreCompleto}</p><p className="mt-0.5 text-xs font-medium text-muted-foreground">{agendaTimeLabel(c.fecha)}</p>
                </AppointmentOpenButton>)}
                {future && onReserve && <button onClick={() => onReserve(day, hourLabel)} aria-label={`Reservar el ${agendaDayLabel(day)} a las ${hourLabel}`} className="flex min-h-10 w-full items-center justify-center gap-1 rounded-md text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><Plus aria-hidden="true" className="size-3.5" />Reservar</button>}
              </div>
            })}
          </div>
        })}
      </div>
    </div>
    <p className="border-t px-4 py-2 text-xs text-muted-foreground md:hidden">Desliza dentro del calendario para consultar todos los días.</p>
  </section>
}
