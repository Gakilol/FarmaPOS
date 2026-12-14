"use client"

import type React from "react"
import { useState } from "react"
import useSWR from "swr"
import { Sidebar } from "@/components/sidebar"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import { Plus, Edit2, Trash2, Search, Stethoscope, Clock, AlertTriangle, CalendarDays, LayoutGrid, List, Power, Loader2 } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { servicioSchema } from "@/lib/validations"
import { useCurrentUser } from "@/app/hooks/useCurrentUser"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { normalizeAgendaSearch } from "@/lib/agenda"

interface ServicioPodologia {
  id: number
  nombre: string
  descripcion: string | null
  precio: number
  duracion: number | null
  activo: boolean
}

async function loadServicios(url: string): Promise<ServicioPodologia[]> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "No se pudieron cargar los servicios")
  return data
}

export default function ServiciosPodologiaClinicaPage() {
  const { user, loading: authLoading } = useCurrentUser()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("TODOS")
  const [view, setView] = useState<"cards" | "table">("cards")
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const [formData, setFormData] = useState({
    nombre: "",
    descripcion: "",
    precio: "",
    duracion: "",
    activo: true
  })

  const isUserAdmin = user?.rolNombre === "ADMIN"
  const canUserManage = user?.rolNombre === "ADMIN" || user?.rolNombre === "DOCTOR"

  const { data: servicios = [], isLoading: loading, error: loadError, mutate } = useSWR<ServicioPodologia[]>(canUserManage ? "/api/servicios-podologia?estado=todos" : null, loadServicios)
  const fetchServicios = () => mutate().catch(() => undefined)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return

    const validation = servicioSchema.safeParse(formData)
    if (!validation.success) {
      validation.error.issues.forEach((err) => {
        toast.error(err.message)
      })
      return
    }

    setSaving(true)
    try {
      const url = editingId ? `/api/servicios-podologia/${editingId}` : "/api/servicios-podologia"
      const method = editingId ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      })

      const data = await res.json()

      if (res.ok) {
        toast.success(editingId ? "Servicio actualizado" : "Servicio de podología creado con éxito")
        handleCancelForm()
        fetchServicios()
      } else {
        toast.error(data.error || "Error al guardar el servicio")
      }
    } catch (e) {
      console.error(e)
      toast.error("Error de conexión")
    } finally { setSaving(false) }
  }

  const handleEditClick = (s: ServicioPodologia) => {
    setEditingId(s.id)
    setFormData({
      nombre: s.nombre,
      descripcion: s.descripcion || "",
      precio: String(s.precio),
      duracion: s.duracion ? String(s.duracion) : "",
      activo: s.activo
    })
    setShowForm(true)
  }

  const handleCancelForm = () => {
    setFormData({
      nombre: "",
      descripcion: "",
      precio: "",
      duracion: "",
      activo: true
    })
    setEditingId(null)
    setShowForm(false)
  }

  const handleToggleActivo = async (s: ServicioPodologia) => {
    if (busyId !== null) return
    const accion = s.activo ? "desactivar" : "reactivar"
    const ok = window.confirm(`¿Seguro que deseas ${accion} el servicio de podología "${s.nombre}"?`)
    if (!ok) return
    setBusyId(s.id)
    try {
      const res = await fetch(`/api/servicios-podologia/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo: !s.activo })
      })
      if (res.ok) {
        toast.success(`Servicio ${s.activo ? "desactivado" : "reactivado"}`)
        fetchServicios()
      } else {
        const data = await res.json()
        toast.error(data.error || "No se pudo cambiar el estado")
      }
    } catch (e) {
      console.error(e)
      toast.error("Error de conexión")
    } finally { setBusyId(null) }
  }

  const handleDelete = async (s: ServicioPodologia) => {
    if (busyId !== null) return
    const ok = window.confirm(`¿Seguro que deseas desasociar/desactivar el servicio "${s.nombre}"?\nSi tiene consultas relacionadas, se desactivará de forma lógica.`)
    if (!ok) return
    setBusyId(s.id)
    try {
      const res = await fetch(`/api/servicios-podologia/${s.id}`, { method: "DELETE" })
      const data = await res.json()
      if (res.ok) {
        toast.success(data.message || "Servicio eliminado con éxito")
        fetchServicios()
      } else {
        toast.error(data.error || "No se pudo eliminar el servicio")
      }
    } catch (e) {
      console.error(e)
      toast.error("Error de conexión")
    } finally { setBusyId(null) }
  }

  const filteredServicios = servicios.filter(s => (status === "TODOS" || s.activo === (status === "ACTIVOS")) && normalizeAgendaSearch(`${s.nombre} ${s.descripcion || ""}`).includes(normalizeAgendaSearch(search)))
  const activeCount = servicios.filter(s => s.activo).length

  if (authLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar />
        <main className="flex-1 overflow-auto p-8">
          <Skeleton className="h-12 w-full max-w-md mb-8" />
          <Skeleton className="h-40 w-full" />
        </main>
      </div>
    )
  }

  // Verificar rol
  if (!canUserManage) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar />
        <main className="flex-1 flex items-center justify-center p-6">
          <Card className="glass-card max-w-md p-8 text-center border-red-500/20">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4 animate-bounce" />
            <h1 className="text-xl font-bold text-foreground">Acceso Denegado</h1>
            <p className="text-muted-foreground mt-2 text-sm">
              Solo los usuarios con rol de <strong>ADMINISTRADOR</strong> o <strong>DOCTOR/PODÓLOGO</strong> tienen autorización para acceder a la gestión de servicios de podología.
            </p>
          </Card>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl p-4 pt-20 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
                <Stethoscope aria-hidden="true" className="w-7 h-7 text-primary" />
                Catálogo de servicios
              </h1>
              <p className="text-muted-foreground mt-2 text-sm">Podología · {activeCount} activos de {servicios.length} registrados</p>
            </div>
            <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/citas"><CalendarDays aria-hidden="true" className="size-4" />Agenda</Link></Button><Button disabled={Boolean(user?.previewRole)} onClick={() => setShowForm(true)}><Plus aria-hidden="true" className="size-4" />Nuevo servicio</Button></div>
          </div>

          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div aria-label="Estado de los servicios" className="flex flex-wrap gap-2">{[{value:"TODOS",label:"Todos",count:servicios.length},{value:"ACTIVOS",label:"Activos",count:activeCount},{value:"INACTIVOS",label:"Inactivos",count:servicios.length-activeCount}].map(item => <Button key={item.value} variant={status === item.value ? "secondary" : "outline"} aria-pressed={status === item.value} onClick={() => setStatus(item.value)}>{item.label}<span className="text-xs tabular-nums">{item.count}</span></Button>)}</div>
            <div className="flex gap-1 rounded-lg border bg-card p-1" aria-label="Vista de servicios"><Button variant={view === "cards" ? "secondary" : "ghost"} aria-pressed={view === "cards"} onClick={() => setView("cards")}><LayoutGrid aria-hidden="true" className="size-4" />Tarjetas</Button><Button variant={view === "table" ? "secondary" : "ghost"} aria-pressed={view === "table"} onClick={() => setView("table")}><List aria-hidden="true" className="size-4" />Tabla</Button></div>
            <label className="w-full space-y-2 text-sm"><span>Buscar servicio</span><div className="relative"><Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" /><Input placeholder="Nombre o descripción del tratamiento" value={search} onChange={e => setSearch(e.target.value)} className="min-h-11 pl-10 bg-card" /></div></label>
          </div>

          <Dialog open={showForm} onOpenChange={value => { if (!value && !saving) handleCancelForm() }}><DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl"><DialogHeader className="text-left"><DialogTitle>{editingId ? "Editar servicio podológico" : "Nuevo servicio podológico"}</DialogTitle><DialogDescription>Define el tratamiento, precio y duración aproximada del servicio.</DialogDescription></DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <fieldset disabled={saving} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="servicio-nombre" className="block text-sm font-medium mb-1">Nombre del servicio</label>
                    <Input id="servicio-nombre" required value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} placeholder="Ej: Quiropodología completa" />
                  </div>
                  <div>
                    <label htmlFor="servicio-precio" className="block text-sm font-medium mb-1">Precio (C$)</label>
                    <Input id="servicio-precio" required type="number" min="0" step="0.01" value={formData.precio} onChange={(e) => setFormData({ ...formData, precio: e.target.value })} placeholder="Ej: 500" />
                  </div>
                  <div>
                    <label htmlFor="servicio-duracion" className="block text-sm font-medium mb-1">Duración aproximada (opcional)</label>
                    <Input id="servicio-duracion" type="number" min="1" value={formData.duracion} onChange={(e) => setFormData({ ...formData, duracion: e.target.value })} placeholder="Minutos del tratamiento" />
                  </div>
                  <div>
                    <label htmlFor="servicio-descripcion" className="block text-sm font-medium mb-1">Descripción (opcional)</label>
                    <Input id="servicio-descripcion" value={formData.descripcion} onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })} placeholder="Descripción del tratamiento" />
                  </div>
                </fieldset>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}{saving ? "Guardando…" : editingId ? "Actualizar" : "Guardar"}
                  </Button>
                  <Button type="button" variant="outline" disabled={saving} onClick={handleCancelForm}>Cancelar</Button>
                </div>
              </form>
          </DialogContent></Dialog>

          {loadError && <div role="alert" className="mb-6 rounded-xl border bg-card p-5"><p>No se pudieron cargar los servicios de podología.</p><Button variant="outline" className="mt-3" onClick={() => void fetchServicios()}>Reintentar</Button></div>}
          {!loading && !loadError && <p role="status" className="mb-4 text-sm text-muted-foreground">{filteredServicios.length} servicios visibles</p>}
          {!loading && !loadError && filteredServicios.length === 0 && <Card className="gap-3 p-10 text-center"><h2 className="font-semibold">No se encontraron servicios</h2><p className="text-sm text-muted-foreground">Prueba otro nombre o estado.</p><Button variant="outline" className="self-center" onClick={() => { setSearch(""); setStatus("TODOS") }}>Restablecer filtros</Button></Card>}
          {!loading && !loadError && view === "cards" && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{filteredServicios.map(s => <article key={s.id} aria-label={s.nombre} className="flex min-w-0 flex-col rounded-xl border bg-card p-5 transition-colors hover:border-primary/40">
            <div className="flex items-start justify-between gap-3"><h2 className="break-words text-base font-semibold">{s.nombre}</h2><span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${s.activo ? "border-primary/20 bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>{s.activo ? "Activo" : "Inactivo"}</span></div>
            <p className="mt-2 flex-1 break-words text-sm leading-relaxed text-muted-foreground">{s.descripcion || "Servicio de atención podológica"}</p>
            <div className="my-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-3"><p className="font-semibold tabular-nums">C$ {Number(s.precio).toLocaleString("es-NI", {minimumFractionDigits:2,maximumFractionDigits:2})}</p><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock aria-hidden="true" className="size-3.5" />{s.duracion ? `${s.duracion} min aprox.` : "Duración sin definir"}</p></div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-4"><Button variant="outline" className="flex-1" onClick={() => handleEditClick(s)}><Edit2 aria-hidden="true" className="size-4" />Editar</Button><Button variant="outline" size="icon" disabled={busyId !== null} aria-label={`${s.activo ? "Desactivar" : "Reactivar"} ${s.nombre}`} title={s.activo ? "Desactivar" : "Reactivar"} onClick={() => void handleToggleActivo(s)}><Power aria-hidden="true" className="size-4" /></Button>{isUserAdmin && <Button variant="outline" size="icon" disabled={busyId !== null} className="text-destructive" aria-label={`Eliminar ${s.nombre}`} onClick={() => void handleDelete(s)}><Trash2 aria-hidden="true" className="size-4" /></Button>}</div>
          </article>)}</div>}

          {!loadError && (loading || (view === "table" && filteredServicios.length > 0)) && <Card className="overflow-hidden">
            {loading ? (
              <div className="p-8 space-y-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-md" />)}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr>
                      {["Tratamiento", "Descripción", "Precio (C$)", "Duración", "Estado", "Acciones"].map((h) => (
                        <th key={h} className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredServicios.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground text-sm">No se encontraron servicios de podología</td>
                      </tr>
                    )}
                    {filteredServicios.map((s) => (
                      <tr key={s.id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-6 py-4 text-sm font-medium text-foreground">{s.nombre}</td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">{s.descripcion || "—"}</td>
                        <td className="px-6 py-4 text-sm font-semibold text-foreground">C$ {Number(s.precio).toFixed(2)}</td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">
                          {s.duracion ? (
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                              {s.duracion} min
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${s.activo ? "bg-accent text-accent-foreground border border-primary/20" : "bg-muted text-muted-foreground border border-border"}`}>
                            {s.activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => handleEditClick(s)} aria-label={`Editar ${s.nombre}`} className="text-muted-foreground hover:text-foreground" title="Editar"><Edit2 aria-hidden="true" className="w-4 h-4" /></Button>
                            <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => handleToggleActivo(s)} aria-label={`${s.activo ? "Desactivar" : "Reactivar"} ${s.nombre}`} title={s.activo ? "Desactivar" : "Reactivar"}>
                              <Power aria-hidden="true" className="size-4" />
                            </Button>
                            {isUserAdmin && (
                              <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => handleDelete(s)} aria-label={`Eliminar ${s.nombre}`} className="text-destructive" title="Eliminar"><Trash2 aria-hidden="true" className="w-4 h-4" /></Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>}
        </div>
      </main>
    </div>
  )
}
