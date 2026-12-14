"use client"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import useSWR from "swr"
import { CalendarDays, CalendarPlus, Check, CheckCircle2, ChevronDown, Clipboard, Clock3, Copy, Link2, MessageCircle, Pencil, Stethoscope, UserRound, X, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AppointmentDialog } from "@/components/appointment-dialog"
import { AppointmentStatusBadge } from "@/components/appointment-status"
import { agendaDayLabel, agendaTimeLabel } from "@/lib/agenda"
import { appointmentDateFields } from "@/lib/appointments"
import { APPOINTMENT_LABELS, ACTIVE_APPOINTMENT_STATUSES, allowedAppointmentTransitions, formatAppointmentDate, type Appointment, type AppointmentMessage } from "@/lib/appointments"

type ShareInfo = { mensaje: string; waUrl: string | null; calendarUrl: string | null; googleCalendarUrl: string | null; aviso: string; historial: { id: number; createdAt: string; detalles: string | null }[] }
async function fetchShare(url: string): Promise<ShareInfo> {
  const res = await fetch(url, { cache: "no-store" }); const data = await res.json()
  if (!res.ok) throw new Error(data.error || "No se pudo preparar el mensaje")
  return data
}
function AppointmentFact({ label, icon: Icon, children, className = "" }: { label: string; icon: LucideIcon; children: ReactNode; className?: string }) {
  return <div role="group" aria-label={label} className={`flex min-w-0 items-start gap-3 rounded-xl border bg-muted/25 p-4 ${className}`}>
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon aria-hidden="true" className="size-4" /></span>
    <div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{label}</p><div className="mt-1 break-words text-sm font-semibold leading-relaxed">{children}</div></div>
  </div>
}
export function AppointmentDetails({ appointment, created = false, role, readOnly = false, onClose, onUpdated }: {
  appointment: Appointment; created?: boolean; role: string; readOnly?: boolean; onClose: () => void; onUpdated: () => Promise<unknown>
}) {
  const [cita, setCita] = useState(appointment)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer) }, [])
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [opener] = useState(() => typeof document === "undefined" ? null : document.activeElement)
  const defaultMessage = (estado: string): AppointmentMessage => estado === "CANCELADA" ? "CANCELADA" : estado === "REPROGRAMADA" ? "REPROGRAMADA" : estado === "CONFIRMADA" ? "CONFIRMADA" : "CREADA"
  const [messageType, setMessageType] = useState<AppointmentMessage>(defaultMessage(appointment.estado))
  const future = +new Date(cita.fecha) > now
  const active = ACTIVE_APPOINTMENT_STATUSES.includes(cita.estado)
  const canShare = !readOnly && ((active && future) || cita.estado === "CANCELADA")
  const url = `/api/clinica/citas/${cita.id}/compartir?tipo=${messageType}&revision=${encodeURIComponent(cita.updatedAt)}`
  const { data: share, error, isLoading, mutate } = useSWR<ShareInfo>(canShare && !editing ? url : null, fetchShare)
  async function refresh(saved: Appointment) {
    setCita(saved); setMessageType(defaultMessage(saved.estado))
    try { await onUpdated() } catch { toast.error("Se guardó la cita; recarga la lista para ver los cambios.") }
  }
  async function changeStatus(estado: string) {
    if (busy || !window.confirm(`¿Cambiar la cita a «${APPOINTMENT_LABELS[estado as keyof typeof APPOINTMENT_LABELS]}»?`)) return
    setBusy(true)
    try {
      const response = await fetch("/api/clinica/citas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: cita.id, updatedAt: cita.updatedAt, estado }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error)
      await refresh(data); toast.success("Estado actualizado")
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo actualizar") }
    finally { setBusy(false) }
  }
  async function openWhatsApp() {
    if (busy || !share?.waUrl) return
    const popup = window.open("", "_blank")
    if (!popup) { toast.error("Permite abrir WhatsApp en tu navegador"); return }
    popup.opener = null; setBusy(true)
    try {
      const response = await fetch(url, { method: "POST" }); const data = await response.json()
      if (!response.ok || !data.waUrl) throw new Error(data.error || "No se pudo abrir WhatsApp")
      popup.location.href = data.waUrl
      toast.success("Mensaje preparado. Revisa y envía desde WhatsApp.")
      await mutate()
    } catch (e) { popup.close(); toast.error(e instanceof Error ? e.message : "No se pudo abrir WhatsApp") }
    finally { setBusy(false) }
  }
  async function copy(value: string) { try { await navigator.clipboard.writeText(value); toast.success("Copiado") } catch { toast.error("No se pudo copiar") } }
  function closeDetails() {
    onClose()
    requestAnimationFrame(() => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus() })
  }
  const confirmation = created && cita.updatedAt === appointment.updatedAt
  const localInformation = ["FarmaPOS · Cita de podología", `Paciente: ${cita.cliente.nombreCompleto}`, `Fecha y hora: ${formatAppointmentDate(cita.fecha)} (Nicaragua)`, `Podólogo: ${cita.podologo?.nombreCompleto || "Sin asignar"}`, `Estado: ${APPOINTMENT_LABELS[cita.estado]}`].join("\n")
  if (editing) return <AppointmentDialog key={`${cita.id}-${cita.updatedAt}`} open onOpenChange={setEditing} appointment={cita} onSaved={saved => { void refresh(saved) }} onReserved={async () => {}} />
  return <Dialog open onOpenChange={value => { if (!value && !busy) closeDetails() }}><DialogContent showCloseButton={false} className={`max-h-[calc(100dvh-2rem)] grid-cols-1 gap-0 overflow-y-auto bg-card p-0 text-left [&>*]:min-w-0 ${confirmation ? "sm:max-w-xl" : "sm:max-w-3xl"}`}>
    <DialogHeader className="relative border-b px-5 py-5 pr-16 text-left sm:px-6 sm:pr-16">
      <div className="flex items-center gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">{confirmation ? <CheckCircle2 aria-hidden="true" className="size-6" /> : <CalendarDays aria-hidden="true" className="size-6" />}</span><div className="space-y-2"><DialogTitle className="leading-snug">{confirmation ? "Cita creada correctamente" : "Detalles de la cita"}</DialogTitle><AppointmentStatusBadge status={cita.estado} /></div></div>
      <DialogDescription className="sr-only">Datos de la cita y accesos para calendario, avisos y edición. Hora de Nicaragua.</DialogDescription>
      <Button variant="ghost" size="icon" className="absolute right-3 top-4" aria-label="Cerrar ventana" disabled={busy} onClick={closeDetails}><X aria-hidden="true" className="size-4" /></Button>
    </DialogHeader>
    <div className="grid grid-cols-1 gap-3 px-5 py-5 min-[400px]:grid-cols-2 sm:px-6">
      <AppointmentFact label="Paciente" icon={UserRound} className="min-[400px]:col-span-2">{cita.cliente.nombreCompleto}</AppointmentFact>
      <AppointmentFact label="Fecha" icon={CalendarDays}>{agendaDayLabel(appointmentDateFields(cita.fecha).date, {weekday:"long",day:"numeric",month:"long",year:"numeric"})}</AppointmentFact>
      <AppointmentFact label="Horario" icon={Clock3}><p className="text-base text-primary">{agendaTimeLabel(cita.fecha)}</p><p className="mt-0.5 text-xs font-normal text-muted-foreground">Hora de Nicaragua</p></AppointmentFact>
      <AppointmentFact label="Podólogo" icon={Stethoscope} className="min-[400px]:col-span-2">{cita.podologo?.nombreCompleto || "Sin asignar"}</AppointmentFact>
      <AppointmentFact label="Motivo de la cita" icon={Clipboard} className="min-[400px]:col-span-2"><p className="whitespace-pre-wrap font-normal">{cita.motivo || "Sin motivo especificado"}</p></AppointmentFact>
    </div>
    <div className="space-y-3 border-t px-5 py-4 sm:px-6">
      {confirmation && share?.googleCalendarUrl && <Button asChild className="min-h-11 w-full"><a href={share.googleCalendarUrl} target="_blank" rel="noreferrer" aria-label="Google Calendar"><CalendarPlus aria-hidden="true" className="size-4" />Agregar a Google Calendar</a></Button>}
      <div className={`grid gap-2 ${confirmation ? "grid-cols-1" : "sm:grid-cols-2"}`}>
        <Button className="min-h-11" variant={confirmation ? "secondary" : "default"} disabled={busy || !share?.waUrl} onClick={() => void openWhatsApp()}><MessageCircle aria-hidden="true" className="size-4" />Abrir WhatsApp</Button>
      {!confirmation && <Button variant="outline" className="min-h-11" disabled={readOnly || busy || !active || !future} onClick={() => { setMessageType("RECORDATORIO"); setMessageOpen(true) }}><Clock3 aria-hidden="true" className="size-4" />Preparar recordatorio</Button>}
      </div>
      {canShare && <>{isLoading && <p role="status" className="text-xs text-muted-foreground">Preparando los accesos para compartir…</p>}{error && <p role="alert" className="text-sm text-destructive">{error.message} <button className="underline" onClick={() => void mutate()}>Reintentar</button></p>}{share && <p className="text-xs text-muted-foreground">{share.aviso}</p>}</>}
      {!canShare && <p className="text-xs text-muted-foreground">{readOnly ? "Los avisos están deshabilitados en la vista previa." : "Los avisos de reserva y los recordatorios están disponibles para citas activas y futuras."}</p>}
      <div className="grid gap-2 min-[440px]:grid-cols-3">
        <Button variant="outline" className="min-h-11" onClick={() => void copy(share?.mensaje || localInformation)}><Copy aria-hidden="true" className="size-4" />Copiar información</Button>
        <Button variant="outline" className="min-h-11" disabled={!share?.calendarUrl} onClick={() => void copy(share!.calendarUrl!)}><Link2 aria-hidden="true" className="size-4" />Copiar enlace</Button>
        <Button variant="outline" className="min-h-11" disabled={readOnly || busy} onClick={() => setEditing(true)}><Pencil aria-hidden="true" className="size-4" />Editar cita</Button>
      </div>
      {!confirmation && share?.googleCalendarUrl && <div className="flex flex-wrap gap-2"><Button asChild variant="ghost"><a href={share.googleCalendarUrl} target="_blank" rel="noreferrer" aria-label="Google Calendar"><CalendarPlus aria-hidden="true" className="size-4" />Google Calendar</a></Button><Button asChild variant="ghost"><a href={`${share.calendarUrl!.replace('/cita/calendario/', '/api/cita/calendario/')}/ics`}>Descargar calendario</a></Button></div>}
    </div>
    {canShare && <section aria-label="Avisos al paciente" className="border-t px-5 py-3 sm:px-6">
      <button className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-medium" aria-expanded={messageOpen} aria-controls={messageOpen ? "appointment-notices" : undefined} onClick={() => setMessageOpen(value => !value)}>Ver mensaje y avisos<ChevronDown aria-hidden="true" className={`size-4 transition-transform ${messageOpen ? "rotate-180" : ""}`} /></button>
      {messageOpen && <div id="appointment-notices" className="space-y-3 pb-3 pt-2">
        <label className="block text-sm font-medium" htmlFor="appointment-message">Mensaje para el paciente</label>
        <select id="appointment-message" className="min-h-11 w-full rounded-md border border-input bg-background p-2 text-sm" value={messageType} disabled={busy} onChange={e => setMessageType(e.target.value as AppointmentMessage)}>
          {cita.estado === "CANCELADA" ? <option value="CANCELADA">Aviso de cancelación</option> : <><option value="CREADA">Cita creada</option>{cita.estado === "CONFIRMADA" && <option value="CONFIRMADA">Confirmación de cita</option>}{cita.estado === "REPROGRAMADA" && <option value="REPROGRAMADA">Nuevo horario</option>}<option value="RECORDATORIO">Recordatorio de cita</option>{+new Date(cita.fecha) - now <= 3600000 && <option value="UNA_HORA">Recordatorio de la próxima hora</option>}</>}
        </select>
        {share && <><p className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">{share.mensaje}</p>{confirmation && share.calendarUrl && <Button asChild variant="outline"><a href={`${share.calendarUrl.replace('/cita/calendario/', '/api/cita/calendario/')}/ics`}>Descargar calendario</a></Button>}{share.historial.length > 0 && <p className="text-xs text-muted-foreground">Última preparación de WhatsApp: {formatAppointmentDate(share.historial[0].createdAt)}. La apertura no confirma el envío.</p>}</>}
      </div>}
    </section>}
    {!readOnly && !confirmation && allowedAppointmentTransitions(cita.estado, role).length > 0 && <div className="flex flex-wrap gap-2 border-t px-5 py-4 sm:px-6">{allowedAppointmentTransitions(cita.estado, role).filter(s => !future || !["EN_PROGRESO", "COMPLETADA", "NO_SHOW"].includes(s)).map(s => <Button key={s} variant="outline" disabled={busy} onClick={() => void changeStatus(s)}>{s === "CONFIRMADA" ? "Confirmar cita" : s === "CANCELADA" ? "Cancelar cita" : APPOINTMENT_LABELS[s]}</Button>)}</div>}
    <div className="border-t px-5 py-2 sm:px-6"><Button variant="ghost" className="min-h-11 w-full" disabled={busy} onClick={closeDetails}><Check aria-hidden="true" className="size-4" />Cerrar</Button></div>
  </DialogContent></Dialog>
}
