"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { AppointmentDetails } from "@/components/appointment-details"
import { AppointmentOpenButton } from "@/components/appointment-open-button"
import { APPOINTMENT_STATUSES, APPOINTMENT_LABELS, ACTIVE_APPOINTMENT_STATUSES, type Appointment } from "@/lib/appointments"
import { useCurrentUser } from "@/app/hooks/useCurrentUser"
import Link from "next/link"
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus, Search, Stethoscope, UserRound } from "lucide-react"
import { AppointmentAgenda } from "@/components/appointment-agenda"
import { AppointmentStatusBadge } from "@/components/appointment-status"
import { appointmentDateFields, type Podologo } from "@/lib/appointments"
import { agendaDays, agendaDayLabel, agendaTimeLabel, matchesAgendaPeriod, normalizeAgendaSearch, shiftAgendaDay, type AgendaPeriod } from "@/lib/agenda"
import { getManaguaTodayStr } from "@/lib/timezone"
import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { AppointmentDialog } from "@/components/appointment-dialog"

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "No se pudo cargar la agenda")
  return data
}

const periods: { value: AgendaPeriod; label: string }[] = [
  { value: "ACTIVAS", label: "Activas" }, { value: "FECHA", label: "Elegir fecha" },
  { value: "SEMANA", label: "Semana" }, { value: "MES", label: "Mes" }, { value: "HISTORIAL", label: "Historial" }, { value: "TODAS", label: "Todas" },
]
const selectClass = "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"

export default function CitasPage() {
  const { data: citas = [], error, isLoading, mutate } = useSWR<Appointment[]>("/api/clinica/citas", fetcher, { refreshInterval: 30000 })
  const { data: podologos = [], error: podologosError, mutate: reloadPodologos } = useSWR<Podologo[]>("/api/agenda/podologos", fetcher)
  const { user } = useCurrentUser()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("TODAS")
  const [period, setPeriod] = useState<AgendaPeriod>("ACTIVAS")
  const [professional, setProfessional] = useState("TODOS")
  const [view, setView] = useState<"list" | "calendar">("list")
  const [dayCount, setDayCount] = useState(3)
  const [day, setDay] = useState(getManaguaTodayStr)
  const [booking, setBooking] = useState<{ date: string; time: string } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [created, setCreated] = useState(false)
  const [page, setPage] = useState(1)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer) }, [])
  const today = appointmentDateFields(new Date(now)).date
  const days = agendaDays(day, dayCount)
  const query = normalizeAgendaSearch(search)
  const filtered = citas.filter(c => (status === "TODAS" || c.estado === status)
    && (professional === "TODOS" || (professional === "SIN_ASIGNAR" ? !c.idPodologo : String(c.idPodologo) === professional))
    && normalizeAgendaSearch(`${c.cliente.nombreCompleto} ${c.cliente.telefono || ""} ${c.motivo || ""} ${c.podologo?.nombreCompleto || ""}`).includes(query))
  const upcoming = filtered.filter(c => ACTIVE_APPOINTMENT_STATUSES.includes(c.estado) && +new Date(c.fecha) > now && +new Date(c.fecha) - now <= 3600000)
  const shown = filtered.filter(c => view === "calendar" ? days.includes(appointmentDateFields(c.fecha).date) : matchesAgendaPeriod(c, period, period === "FECHA" ? day : today))
    .sort((a, b) => period === "HISTORIAL" && view === "list" ? +new Date(b.fecha) - +new Date(a.fecha) : +new Date(a.fecha) - +new Date(b.fecha))
  const pageCount = Math.max(1, Math.ceil(shown.length / 25))
  const currentPage = Math.min(page, pageCount)
  const pageItems = shown.slice((currentPage - 1) * 25, currentPage * 25)
  const professionals = [...podologos]
  for (const cita of citas) if (cita.podologo && !professionals.some(p => p.id === cita.podologo!.id)) professionals.push(cita.podologo)
  function selectAppointment(cita: Appointment) { setCreated(false); setSelected(cita) }
  function resetFilters() { setSearch(""); setStatus("TODAS"); setPeriod("ACTIVAS"); setProfessional("TODOS"); setPage(1) }

  return <div className="flex min-h-screen bg-background text-foreground"><Sidebar /><main id="main-content" className="min-w-0 flex-1 px-4 pb-12 pt-20 md:p-8"><div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Podología · Agenda</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Citas de podología</h1><p className="mt-2 text-sm text-muted-foreground">Organiza las citas por hora y podólogo. Hora de Nicaragua.</p></div><div className="flex flex-wrap gap-2">{["ADMIN", "DOCTOR"].includes(user?.rolNombre || "") && <Button asChild variant="outline"><Link href="/clinica/servicios"><Stethoscope aria-hidden="true" className="size-4" />Servicios</Link></Button>}<Button disabled={Boolean(user?.previewRole)} onClick={() => setBooking({ date: "", time: "" })}><Plus aria-hidden="true" className="size-4" />Reservar cita</Button></div></header>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-2">
      <div aria-label="Vista de citas" className="flex gap-1"><Button variant={view === "list" ? "secondary" : "ghost"} aria-pressed={view === "list"} onClick={() => setView("list")}><List aria-hidden="true" className="size-4" />Lista</Button><Button variant={view === "calendar" ? "secondary" : "ghost"} aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><CalendarDays aria-hidden="true" className="size-4" />Agenda</Button></div>
      <div aria-label="Alcance de la agenda" className="flex flex-wrap gap-1">{user?.rolNombre === "DOCTOR" && <Button variant={professional === String(user.id) ? "secondary" : "ghost"} aria-pressed={professional === String(user.id)} onClick={() => { setProfessional(String(user.id)); setPage(1) }}><UserRound aria-hidden="true" className="size-4" />Mi agenda</Button>}<Button variant={professional === "TODOS" ? "secondary" : "ghost"} aria-pressed={professional === "TODOS"} onClick={() => { setProfessional("TODOS"); setPage(1) }}>Todos los podólogos</Button></div>
    </div>
    <section aria-label="Filtros de citas" className="rounded-xl border bg-card">
      {view === "list" && <div className="flex flex-wrap gap-1 border-b p-3" aria-label="Periodo de citas">{periods.map(p => <Button key={p.value} variant={period === p.value ? "secondary" : "ghost"} aria-pressed={period === p.value} onClick={() => { setPeriod(p.value); setPage(1) }}>{p.label}</Button>)}</div>}
      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[1fr_200px_240px]">
        <label className="space-y-2 text-sm sm:col-span-2 xl:col-span-1"><span>Buscar en las citas</span><div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input className="min-h-11 pl-9" placeholder="Paciente, teléfono, motivo o podólogo" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></div></label>
        <div className="space-y-2 text-sm"><label htmlFor="citas-estado">Estado</label><select id="citas-estado" className={selectClass} value={status} onChange={e => { setStatus(e.target.value); if (period === "ACTIVAS" && e.target.value !== "TODAS" && !ACTIVE_APPOINTMENT_STATUSES.includes(e.target.value)) setPeriod("TODAS"); setPage(1) }}><option value="TODAS">Todos los estados</option>{APPOINTMENT_STATUSES.map(s => <option key={s} value={s}>{APPOINTMENT_LABELS[s]}</option>)}</select></div>
        <div className="space-y-2 text-sm"><label htmlFor="citas-podologo">Podólogo</label><select id="citas-podologo" className={selectClass} value={professional} onChange={e => { setProfessional(e.target.value); setPage(1) }}><option value="TODOS">Todos los podólogos</option>{professionals.map(p => <option key={p.id} value={String(p.id)}>{p.nombreCompleto}</option>)}<option value="SIN_ASIGNAR">Sin asignar</option></select></div>
      </div>
      {podologosError && <p role="alert" className="px-4 pb-4 text-sm text-destructive">No se pudo cargar el equipo. <button className="underline" onClick={() => void reloadPodologos()}>Reintentar</button></p>}
    </section>
    {upcoming.length > 0 && <section aria-label="Citas de la próxima hora" className="rounded-xl border border-primary/20 bg-accent/40 p-4"><h2 className="text-sm font-semibold">Citas de la próxima hora</h2><div className="mt-3 flex flex-wrap gap-2">{upcoming.map(c => <Button key={c.id} variant="outline" onClick={() => selectAppointment(c)}>{agendaTimeLabel(c.fecha)} · {c.cliente.nombreCompleto}</Button>)}</div></section>}
    {view === "list" && period === "FECHA" && <div className="flex flex-wrap items-end gap-3"><label htmlFor="citas-list-date" className="grid gap-2 text-sm font-medium">Fecha de las citas<Input id="citas-list-date" type="date" value={day} onChange={e => { if (e.target.value) { setDay(e.target.value); setPage(1) } }} /></label><Button variant="outline" onClick={() => { setDay(today); setPage(1) }}>Volver a hoy</Button></div>}
    {view === "calendar" && <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="icon" aria-label="Periodo anterior" onClick={() => setDay(shiftAgendaDay(day, -dayCount))}><ChevronLeft aria-hidden="true" className="size-4" /></Button><Button variant="outline" onClick={() => setDay(today)}>Hoy</Button><Button variant="outline" size="icon" aria-label="Periodo siguiente" onClick={() => setDay(shiftAgendaDay(day, dayCount))}><ChevronRight aria-hidden="true" className="size-4" /></Button><label className="sr-only" htmlFor="agenda-focus-date">Fecha de la agenda</label><Input id="agenda-focus-date" type="date" className="w-auto min-w-0" value={day} onChange={e => { if (e.target.value) setDay(e.target.value) }} /></div>
      <div className="flex gap-1 rounded-lg border bg-card p-1" aria-label="Días visibles">{[{ n: 1, label: "Día" }, { n: 3, label: "3 días" }, { n: 7, label: "Semana" }].map(item => <Button key={item.n} variant={dayCount === item.n ? "secondary" : "ghost"} aria-pressed={dayCount === item.n} onClick={() => setDayCount(item.n)}>{item.label}</Button>)}</div>
      <p className="w-full text-sm font-medium capitalize">{agendaDayLabel(days[0])}{days.length > 1 && ` — ${agendaDayLabel(days[days.length - 1])}`}</p>
    </div>}
    {isLoading && <p role="status" className="rounded-xl border bg-card p-6">Cargando agenda…</p>}{error && <div role="alert" className="rounded-xl border bg-card p-4"><p>{error.message}</p><Button variant="outline" className="mt-2" onClick={() => void mutate()}>Reintentar</Button></div>}
    {!isLoading && !error && <><p className="text-sm text-muted-foreground" role="status">{shown.length} citas visibles · {citas.length} registradas</p>
      {view === "calendar" ? <AppointmentAgenda days={days} appointments={shown} now={now} onSelect={selectAppointment} onReserve={user?.previewRole ? undefined : (date, time) => setBooking({ date, time })} /> : <>
        {shown.length === 0 ? <Card className="items-center gap-3 p-10 text-center"><CalendarDays aria-hidden="true" className="size-8 text-muted-foreground" /><h2 className="font-semibold">No hay citas con estos filtros</h2><p className="text-sm text-muted-foreground">Prueba otro periodo, estado o podólogo.</p><Button variant="outline" onClick={resetFilters}>Restablecer filtros</Button></Card> : <>
          <div className="hidden overflow-hidden rounded-xl border bg-card lg:block"><table className="w-full text-left text-sm"><thead className="border-b bg-muted/50 text-xs text-muted-foreground"><tr>{["Paciente", "Fecha y hora", "Podólogo", "Estado", "Acciones"].map(title => <th key={title} className="px-5 py-4 font-medium">{title}</th>)}</tr></thead><tbody className="divide-y">{pageItems.map(c => <tr key={c.id} className="hover:bg-muted/30"><td className="max-w-72 break-words px-5 py-4"><AppointmentOpenButton label={`Ver cita de ${c.cliente.nombreCompleto}`} onOpen={() => selectAppointment(c)} className="min-h-8 text-left font-semibold hover:text-primary focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">{c.cliente.nombreCompleto}</AppointmentOpenButton><p className="mt-1 text-xs text-muted-foreground">{c.cliente.telefono || "Sin teléfono"}</p>{c.motivo && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.motivo}</p>}</td><td className="px-5 py-4"><p className="font-semibold text-primary">{agendaTimeLabel(c.fecha)}</p><p className="mt-1 text-xs text-muted-foreground">{agendaDayLabel(appointmentDateFields(c.fecha).date, { day: "numeric", month: "short", year: "numeric" })}</p></td><td className="max-w-48 break-words px-5 py-4">{c.podologo?.nombreCompleto || "Sin asignar"}</td><td className="px-5 py-4"><AppointmentStatusBadge status={c.estado} /></td><td className="px-5 py-4"><Button variant="outline" size="sm" onClick={() => selectAppointment(c)}>Ver cita y avisos</Button></td></tr>)}</tbody></table></div>
          <div className="space-y-3 lg:hidden">{pageItems.map(c => <Card key={c.id} className="gap-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-primary">{agendaTimeLabel(c.fecha)}</p><AppointmentStatusBadge status={c.estado} /></div><div><h2 className="break-words font-semibold"><AppointmentOpenButton label={`Ver cita de ${c.cliente.nombreCompleto}`} onOpen={() => selectAppointment(c)} className="min-h-11 text-left hover:text-primary focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">{c.cliente.nombreCompleto}</AppointmentOpenButton></h2><p className="mt-1 text-sm text-muted-foreground">{agendaDayLabel(appointmentDateFields(c.fecha).date)}</p><p className="mt-1 break-words text-sm text-muted-foreground">Podólogo: {c.podologo?.nombreCompleto || "Sin asignar"}</p>{c.motivo && <p className="mt-2 break-words text-sm">{c.motivo}</p>}</div><Button variant="outline" onClick={() => selectAppointment(c)}>Ver cita y avisos</Button></Card>)}</div>
          {pageCount > 1 && <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button><p className="text-sm text-muted-foreground">Página {currentPage} de {pageCount}</p><Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</Button></div>}
        </>}
      </>}
    </>}
    {booking && <AppointmentDialog open onOpenChange={value => { if (!value) setBooking(null) }} initialDate={booking.date} initialTime={booking.time} initialPodologo={/^\d+$/.test(professional) ? professional : ""} onReserved={() => mutate()} onSaved={cita => { setCreated(true); setSelected(cita) }} />}
    {selected && <AppointmentDetails key={`${selected.id}-${selected.updatedAt}`} appointment={selected} created={created} role={user?.rolNombre || ""} readOnly={Boolean(user?.previewRole)} onClose={() => setSelected(null)} onUpdated={() => mutate()} />}
  </div></main></div>
}
