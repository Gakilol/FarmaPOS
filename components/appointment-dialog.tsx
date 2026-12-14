"use client"

import { useRef, useState } from "react"
import useSWR from "swr"
import { ArrowLeft, Loader2, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { appointmentDateFields, ACTIVE_APPOINTMENT_STATUSES, type Appointment, type Podologo } from "@/lib/appointments"
import { getManaguaTodayStr } from "@/lib/timezone"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Patient = { id: number; nombreCompleto: string; telefono: string | null; cedula: string | null }

async function patientsFetcher(url: string): Promise<Patient[]> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(data)) throw new Error(data?.error || "No se pudieron cargar los pacientes")
  return data
}

async function professionalsFetcher(url: string): Promise<Podologo[]> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(data)) throw new Error(data?.error || "No se pudieron cargar los podólogos")
  return data
}

export function AppointmentDialog({ open, onOpenChange, onReserved, appointment, onSaved, initialDate = "", initialTime = "", initialPodologo = "" }: {
  open: boolean
  onOpenChange: (value: boolean) => void
  onReserved: () => Promise<unknown>
  appointment?: Appointment | null
  onSaved?: (cita: Appointment) => void
  initialDate?: string
  initialTime?: string
  initialPodologo?: string
}) {
  const [mode, setMode] = useState<"booking" | "patient">("booking")
  const [query, setQuery] = useState("")
  const { data: patients = [], error, isLoading, mutate } = useSWR<Patient[]>(
    open && mode === "booking" ? `/api/agenda/pacientes?search=${encodeURIComponent(query)}` : null,
    patientsFetcher,
    { keepPreviousData: true },
  )
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(appointment?.cliente ?? null)
  const [date, setDate] = useState(appointment ? appointmentDateFields(appointment.fecha).date : initialDate)
  const [time, setTime] = useState(appointment ? appointmentDateFields(appointment.fecha).time : initialTime)
  const [reason, setReason] = useState(appointment?.motivo ?? "")
  const [podologo, setPodologo] = useState(appointment?.idPodologo ? String(appointment.idPodologo) : initialPodologo)
  const { data: professionals = [], error: professionalsError, isLoading: professionalsLoading, mutate: reloadProfessionals } = useSWR<Podologo[]>(open ? "/api/agenda/podologos" : null, professionalsFetcher)
  const closed = Boolean(appointment && !ACTIVE_APPOINTMENT_STATUSES.includes(appointment.estado))
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [whatsappConsent, setWhatsappConsent] = useState(false)
  const [document, setDocument] = useState("")
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState("")
  const errorRef = useRef<HTMLParagraphElement>(null)
  const patientSelectRef = useRef<HTMLButtonElement>(null)
  // Incluye al paciente recién creado aunque no esté aún en la búsqueda o en sus primeros 100 resultados.
  const options = selectedPatient && !patients.some(p => p.id === selectedPatient.id)
    ? [selectedPatient, ...patients] : patients

  function changeMode(value: typeof mode) {
    setFormError("")
    setMode(value)
  }

  function close(value: boolean) {
    if (busy) return
    if (!value) { setMode("booking"); setFormError("") }
    onOpenChange(value)
  }

  function showError(message: string) {
    setFormError(message)
    requestAnimationFrame(() => errorRef.current?.focus())
  }

  async function savePatient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setFormError("")
    try {
      const response = await fetch("/api/agenda/pacientes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombreCompleto: name.trim(), telefono: phone.trim(), cedula: document.trim(), consentimientoWhatsApp: whatsappConsent }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.id) throw new Error(data?.error || "No se pudo registrar al paciente. Intenta de nuevo.")
      setSelectedPatient(data); setQuery(""); setMode("booking")
      setName(""); setPhone(""); setDocument(""); setWhatsappConsent(false)
      requestAnimationFrame(() => patientSelectRef.current?.focus())
      toast.success("Paciente registrado y seleccionado para la cita")
    } catch (e) { showError(e instanceof Error ? e.message : "No se pudo registrar al paciente") }
    finally { setBusy(false) }
  }

  async function reserve(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !selectedPatient) return
    setBusy(true); setFormError("")
    try {
      const response = await fetch("/api/clinica/citas", {
        method: appointment ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(closed ? { id: appointment!.id, updatedAt: appointment!.updatedAt, motivo: reason.trim() } : { ...(appointment ? { id: appointment.id, updatedAt: appointment.updatedAt } : { estado: "PENDIENTE" }), idCliente: selectedPatient.id, idPodologo: Number(podologo), fecha: `${date}T${time}:00-06:00`, motivo: reason.trim() }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || "No se pudo reservar la cita. Intenta de nuevo.")
      setSelectedPatient(null); setDate(""); setTime(""); setReason(""); setQuery("")
      onOpenChange(false)
      onSaved?.(data)
      toast.success(appointment ? "Cita actualizada" : "Cita reservada")
      try { await onReserved() } catch { toast.error("La cita se guardó, pero no se pudo actualizar la lista. Recarga la página.") }
    } catch (e) { showError(e instanceof Error ? e.message : "No se pudo reservar") }
    finally { setBusy(false) }
  }

  const errorMessage = formError && <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive outline-none">{formError}</p>

  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto bg-card p-0 text-card-foreground sm:max-w-xl">
      <DialogHeader className="border-b px-5 py-5 pr-12 text-left sm:px-6">
        <DialogTitle>{mode === "patient" ? "Registrar paciente" : appointment ? "Editar cita de podología" : "Reservar cita de podología"}</DialogTitle>
        <DialogDescription>{mode === "patient"
          ? "Guarda sus datos de contacto. Después podrás elegir el horario de su cita."
          : "Selecciona al paciente y un horario. Todas las horas son de Nicaragua."}</DialogDescription>
      </DialogHeader>

      {mode === "patient" ? <form key="patient" onSubmit={event => void savePatient(event)}>
        <div className="space-y-4 px-5 py-5 sm:px-6">
          <div className="space-y-2"><Label htmlFor="agenda-patient-name">Nombre completo</Label><Input id="agenda-patient-name" autoFocus required minLength={2} maxLength={120} autoComplete="name" placeholder="Nombre y apellidos" value={name} disabled={busy} onChange={e => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="agenda-patient-phone">Teléfono (opcional)</Label><Input id="agenda-patient-phone" type="tel" autoComplete="tel" minLength={7} maxLength={20} placeholder="Ej. 8888-8888" value={phone} disabled={busy} onChange={e => setPhone(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="agenda-patient-document">Cédula (opcional)</Label><Input id="agenda-patient-document" maxLength={25} placeholder="Número de cédula" value={document} disabled={busy} onChange={e => setDocument(e.target.value)} /></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={whatsappConsent} disabled={busy} onChange={e => setWhatsappConsent(e.target.checked)} />El paciente autoriza recibir avisos de citas por WhatsApp.</label>
          {errorMessage}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 sm:px-6">
          <Button type="button" variant="outline" disabled={busy} onClick={() => changeMode("booking")}><ArrowLeft aria-hidden="true" />Volver a la cita</Button>
          <Button type="submit" disabled={busy || name.trim().length < 2}>{busy && <Loader2 aria-hidden="true" className="animate-spin" />}{busy ? "Guardando…" : "Guardar paciente"}</Button>
        </div>
      </form> : <form key="booking" onSubmit={event => void reserve(event)}>
        <div className="space-y-5 px-5 py-5 sm:px-6">
          <div className="space-y-3">
            <div className="space-y-2"><Label htmlFor="agenda-patient-search">Buscar paciente por nombre o cédula</Label><Input id="agenda-patient-search" placeholder="Escribe para buscar un paciente" autoComplete="off" disabled={busy || closed} value={query} onChange={e => { setQuery(e.target.value); setSelectedPatient(null) }} /></div>
            <div className="space-y-2"><Label htmlFor="agenda-patient-select">Paciente</Label>
              <Select value={selectedPatient ? String(selectedPatient.id) : ""} disabled={busy || closed || (isLoading && !options.length)} onValueChange={value => setSelectedPatient(options.find(p => String(p.id) === value) || null)}>
                <SelectTrigger ref={patientSelectRef} id="agenda-patient-select" className="h-10 w-full bg-card dark:bg-card dark:hover:bg-muted"><SelectValue placeholder={isLoading ? "Cargando pacientes…" : "Selecciona un paciente"} /></SelectTrigger>
                <SelectContent>{options.map(p => <SelectItem key={p.id} value={String(p.id)}>{p.nombreCompleto}{p.cedula ? ` · ${p.cedula}` : ""}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">No se pudieron cargar los pacientes. <button type="button" className="underline" onClick={() => void mutate()}>Reintentar</button></p>
              : !isLoading && !options.length && <p role="status" className="text-sm text-muted-foreground">{query ? "No hay pacientes con esa búsqueda." : "Todavía no hay pacientes registrados."}</p>}
            <Button type="button" variant="outline" disabled={busy || closed} onClick={() => changeMode("patient")}><UserPlus aria-hidden="true" />Registrar nuevo paciente</Button>
          </div>
          <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2">
            <div className="min-w-0 space-y-2"><Label htmlFor="agenda-date">Fecha</Label><Input id="agenda-date" type="date" required min={appointment ? undefined : getManaguaTodayStr()} disabled={busy || closed} value={date} onChange={e => setDate(e.target.value)} /></div>
            <div className="min-w-0 space-y-2"><Label htmlFor="agenda-time">Hora</Label><Input id="agenda-time" type="time" required disabled={busy || closed} value={time} onChange={e => setTime(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="agenda-podologo">Podólogo</Label>
            <Select value={podologo} onValueChange={setPodologo} disabled={busy || closed || professionalsLoading}>
              <SelectTrigger id="agenda-podologo" className="h-10 w-full bg-card dark:bg-card dark:hover:bg-muted"><SelectValue placeholder={professionalsLoading ? "Cargando podólogos…" : "Selecciona un podólogo"} /></SelectTrigger>
              <SelectContent>{appointment?.podologo && !professionals.some(p => p.id === appointment.idPodologo) && <SelectItem value={String(appointment.idPodologo)}>{appointment.podologo.nombreCompleto} (no disponible)</SelectItem>}{professionals.map(p => <SelectItem key={p.id} value={String(p.id)}>{p.nombreCompleto}</SelectItem>)}</SelectContent>
            </Select>
            {professionalsError && <p role="alert" className="text-sm text-destructive">{professionalsError.message} <button type="button" className="underline" onClick={() => void reloadProfessionals()}>Reintentar</button></p>}
            {!professionalsLoading && !professionalsError && professionals.length === 0 && <p role="status" className="text-sm text-muted-foreground">No hay podólogos activos. Solicita al administrador que registre un usuario con rol Doctor.</p>}
          </div>
          {closed && <p className="text-sm text-muted-foreground">Esta cita está cerrada. Puedes corregir sus notas.</p>}
          <div className="space-y-2"><Label htmlFor="agenda-reason">Motivo de la cita (opcional)</Label><Input id="agenda-reason" placeholder="Ej. Primera consulta o seguimiento" value={reason} maxLength={1000} disabled={busy} onChange={e => setReason(e.target.value)} /></div>
          {errorMessage}
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t px-5 py-4 sm:px-6">
          <Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>Cancelar</Button>
          <Button type="submit" disabled={busy || !selectedPatient || !date || !time || (!closed && !podologo)}>{busy && <Loader2 aria-hidden="true" className="animate-spin" />}{busy ? "Guardando…" : appointment ? "Guardar cambios" : "Confirmar reserva"}</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>
}
