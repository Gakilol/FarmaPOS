"use client"

import type React from "react"
import { useEffect, useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Plus, Edit2, Trash2, Users, Search, Heart } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { clienteSchema } from "@/lib/validations"
import { useCurrentUser } from "@/app/hooks/useCurrentUser"
import { usePersistentState } from "@/hooks/usePersistentState"

interface Cliente {
  id: number
  nombreCompleto: string
  cedula: string | null
  telefono: string | null
  correo: string | null
  direccion: string | null
  activo: boolean
  tipoPerfil: "FARMACIA" | "CLINICA" | "AMBOS"
  canalPreferido: "INTERNO" | "WHATSAPP" | "EMAIL" | "SMS"
  consentimientoWhatsApp: boolean
  consentimientoEmail: boolean
  consentimientoSms: boolean
  puntosFidelidad: number
  nivelFidelidad: "BRONCE" | "PLATA" | "ORO"
  saldoFavor: string
}

export default function ClientesPage() {
  const { user: currentUser } = useCurrentUser()
  const isAuthorized = currentUser?.rolNombre === "ADMIN" || currentUser?.rolNombre === "DOCTOR"

  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = usePersistentState("farmapos:clientes:busqueda", "")
  const [clientStatus, setClientStatus] = useState("all")
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const [formData, setFormData] = useState({
    nombreCompleto: "",
    cedula: "",
    telefono: "",
    correo: "",
    direccion: "",
    tipoPerfil: "FARMACIA" as "FARMACIA" | "CLINICA" | "AMBOS",
    canalPreferido: "INTERNO" as "INTERNO" | "WHATSAPP" | "EMAIL" | "SMS",
    consentimientoWhatsApp: false,
    consentimientoEmail: false,
    consentimientoSms: false,
  })

  useEffect(() => {
    fetchClientes()
  }, [])

  const fetchClientes = async () => {
    try {
      const res = await fetch("/api/clientes?estado=todos")
      const data = await res.json()
      setClientes(data)
    } catch (error) {
      console.error("Error:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const validation = clienteSchema.safeParse(formData);
    
    if (!validation.success) {
      validation.error.issues.forEach((err: any) => {
        toast.error(err.message);
      });
      return;
    }

    try {
      const url = editingId ? `/api/clientes/${editingId}` : "/api/clientes"
      const method = editingId ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      })
      
      const data = await res.json()
      if (res.ok) {
        toast.success(editingId ? "Cliente actualizado" : "Cliente creado exitosamente");
        await fetch(`/api/clientes/${data.id}/preferencias`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ canalPreferido: formData.canalPreferido, consentimientoWhatsApp: formData.consentimientoWhatsApp, consentimientoEmail: formData.consentimientoEmail, consentimientoSms: formData.consentimientoSms }) })
        setFormData({ nombreCompleto: "", cedula: "", telefono: "", correo: "", direccion: "", tipoPerfil: "FARMACIA", canalPreferido: "INTERNO", consentimientoWhatsApp: false, consentimientoEmail: false, consentimientoSms: false })
        setEditingId(null)
        setShowForm(false)
        fetchClientes()
      } else {
        toast.error(data.error || "Error al guardar el cliente");
      }
    } catch (error) { 
      console.error("Error:", error)
      toast.error("Error de conexión");
    }
  }

  const guardarConsentimiento = async () => {
    if (!editingId) return
    const response = await fetch(`/api/clientes/${editingId}/preferencias`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ canalPreferido: formData.canalPreferido, consentimientoWhatsApp: formData.consentimientoWhatsApp, consentimientoEmail: formData.consentimientoEmail, consentimientoSms: formData.consentimientoSms }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(payload.error || "No se pudo guardar el consentimiento")
    toast.success("Consentimiento actualizado")
    fetchClientes()
  }

  const handleOpenCreate = () => {
    setEditingId(null)
    setFormData({ nombreCompleto: "", cedula: "", telefono: "", correo: "", direccion: "", tipoPerfil: "FARMACIA", canalPreferido: "INTERNO", consentimientoWhatsApp: false, consentimientoEmail: false, consentimientoSms: false })
    setShowForm(true)
  }

  const handleEdit = (cliente: Cliente) => {
    setEditingId(cliente.id)
    setFormData({ 
      nombreCompleto: cliente.nombreCompleto, 
      cedula: cliente.cedula || "", 
      telefono: cliente.telefono || "", 
      correo: cliente.correo || "", 
      direccion: cliente.direccion || "",
      tipoPerfil: cliente.tipoPerfil || "FARMACIA"
      ,canalPreferido: cliente.canalPreferido || "INTERNO"
      ,consentimientoWhatsApp: cliente.consentimientoWhatsApp
      ,consentimientoEmail: cliente.consentimientoEmail
      ,consentimientoSms: cliente.consentimientoSms
    })
    setShowForm(true)
  }

  const handleToggleActivo = async (cliente: Cliente) => {
    const accion = cliente.activo ? "desactivar" : "reactivar"
    const ok = window.confirm(`¿Seguro que deseas ${accion} al cliente "${cliente.nombreCompleto}"?`)
    if (!ok) return
    try {
      const res = await fetch(`/api/clientes/${cliente.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo: !cliente.activo })
      })
      if (res.ok) fetchClientes()
    } catch (error) {
      console.error("Error:", error)
    }
  }

  const handleEnableClinicalProfile = async (cliente: Cliente) => {
    const ok = window.confirm(`¿Seguro que deseas habilitar el perfil clínico para el cliente "${cliente.nombreCompleto}"?\nEsto le permitirá registrar antecedentes y atenciones de podología.`)
    if (!ok) return
    try {
      const res = await fetch(`/api/pacientes/${cliente.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombreCompleto: cliente.nombreCompleto,
          cedula: cliente.cedula,
          telefono: cliente.telefono,
          correo: cliente.correo,
          direccion: cliente.direccion,
          tipoPerfil: "AMBOS",
          activo: cliente.activo,
          datosClinicos: {
            antecedentes: "",
            alergias: "",
            observacionesClinicas: "",
            diagnosticoGeneral: ""
          }
        })
      })
      const data = await res.json()
      if (res.ok) {
        toast.success("Perfil clínico habilitado exitosamente");
        fetchClientes()
      } else {
        toast.error(data.error || "Error al habilitar el perfil clínico");
      }
    } catch (error) {
      console.error("Error:", error)
      toast.error("Error de conexión");
    }
  }

  const handleHardDelete = async (cliente: Cliente) => {
    const ok = window.confirm(`¿Seguro que deseas ELIMINAR permanentemente al cliente "${cliente.nombreCompleto}"?\nEsta acción no se puede deshacer.`)
    if (!ok) return
    try {
      const res = await fetch(`/api/clientes/${cliente.id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Cliente eliminado permanentemente");
        fetchClientes();
      } else {
        const data = await res.json();
        toast.error(data.error || "No se pudo eliminar el cliente");
      }
    } catch (error) {
      console.error("Error:", error)
    }
  }

  const filteredClientes = clientes.filter(c => {
    const clean = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    return (clientStatus === "all" || c.activo === (clientStatus === "active")) && clean(`${c.nombreCompleto} ${c.cedula || ""} ${c.telefono || ""} ${c.correo || ""}`).includes(clean(search.trim()))
  })

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <div className="p-4 pt-16 md:p-8 md:pt-8 page-transition">
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
                <Users className="w-8 h-8 text-primary" />
                Clientes
              </h1>
              <p className="text-muted-foreground mt-1">Gestiona la base de datos de clientes de la farmacia</p>
            </div>
            <Button disabled={Boolean(currentUser?.previewRole)} onClick={showForm ? () => setShowForm(false) : handleOpenCreate} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="w-4 h-4 mr-2" />
              {showForm ? "Cancelar" : "Nuevo Cliente"}
            </Button>
          </div>

          {/* Búsqueda */}
          <Card className="glass-card p-4 mb-6">
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
              <Input type="text" placeholder="Nombre, cédula, teléfono o correo..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 bg-muted/30 border-border" />
              <div className="mt-3 flex flex-wrap items-center gap-3"><select aria-label="Estado del cliente" value={clientStatus} onChange={e => setClientStatus(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm"><option value="all">Todos los clientes</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select><Button variant="ghost" size="sm" onClick={() => { setSearch(""); setClientStatus("all") }}>Limpiar filtros</Button><span role="status" className="text-sm text-muted-foreground">{filteredClientes.length} resultados</span></div>
            </div>
          </Card>

          {/* Formulario */}
          {showForm && (
            <Card className="glass-card p-6 mb-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">{editingId ? "Editar Cliente" : "Nuevo Cliente"}</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1">Nombre Completo <span className="text-red-500">*</span></label>
                    <Input required value={formData.nombreCompleto} onChange={(e) => setFormData({ ...formData, nombreCompleto: e.target.value })} className="bg-muted/30 border-border" placeholder="Ej: Juan Carlos Pérez López" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">Cédula <span className="text-red-500">*</span></label>
                    <Input required value={formData.cedula} onChange={(e) => setFormData({ ...formData, cedula: e.target.value })} className="bg-muted/30 border-border" placeholder="Ej: 001-130605-1005A" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">Teléfono <span className="text-red-500">*</span></label>
                    <Input required value={formData.telefono} onChange={(e) => setFormData({ ...formData, telefono: e.target.value })} className="bg-muted/30 border-border" placeholder="Ej: 88881234" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">Correo <span className="text-muted-foreground text-xs font-normal">(Opcional)</span></label>
                    <Input type="email" value={formData.correo} onChange={(e) => setFormData({ ...formData, correo: e.target.value })} className="bg-muted/30 border-border" placeholder="Ej: correo@example.com" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1">Dirección <span className="text-muted-foreground text-xs font-normal">(Opcional)</span></label>
                    <Input value={formData.direccion} onChange={(e) => setFormData({ ...formData, direccion: e.target.value })} className="bg-muted/30 border-border" placeholder="Ej: Bo. San Judas, de la iglesia 2c al sur" />
                  </div>
                </div>
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
                  <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div><p className="text-sm font-semibold text-foreground">Consentimiento de comunicaciones</p><p className="text-xs text-muted-foreground">Registra solo los canales autorizados expresamente por el cliente.</p></div>
                    <select value={formData.canalPreferido} onChange={(event) => setFormData({ ...formData, canalPreferido: event.target.value as typeof formData.canalPreferido })} className="rounded-md border border-border bg-background px-3 py-2 text-sm">
                      <option value="INTERNO">Sin canal preferido</option>
                      <option value="WHATSAPP">WhatsApp</option>
                      <option value="EMAIL">Correo</option>
                      <option value="SMS">SMS</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-foreground">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={formData.consentimientoWhatsApp} onChange={(event) => setFormData({ ...formData, consentimientoWhatsApp: event.target.checked })} /> WhatsApp</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={formData.consentimientoEmail} onChange={(event) => setFormData({ ...formData, consentimientoEmail: event.target.checked })} /> Correo</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={formData.consentimientoSms} onChange={(event) => setFormData({ ...formData, consentimientoSms: event.target.checked })} /> SMS</label>
                  </div>
                  {editingId && <Button type="button" variant="outline" size="sm" onClick={guardarConsentimiento} className="mt-3">Guardar consentimiento</Button>}
                </div>
                <div className="flex gap-2">
                  <Button type="submit" className="bg-primary hover:bg-primary/90 text-primary-foreground">{editingId ? "Actualizar" : "Guardar"}</Button>
                  <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditingId(null) }}>Cancelar</Button>
                </div>
              </form>
            </Card>
          )}

          {/* Tabla */}
          <Card className="glass-card overflow-hidden">
            {loading ? (
              <div className="p-8 space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-md" />)}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr>
                      {["Nombre", "Fidelización", "Cédula", "Teléfono", "Correo", "Estado", "Acciones"].map((h) => (
                        <th key={h} className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredClientes.length === 0 ? (
                      <tr><td colSpan={7} className="px-6 py-12 text-center"><Users className="mx-auto h-9 w-9 text-muted-foreground/50" /><p className="mt-3 font-medium text-foreground">No hay clientes que coincidan</p><p className="mt-1 text-sm text-muted-foreground">Cambia la búsqueda o registra un nuevo cliente.</p><div className="mt-4 flex justify-center gap-2"><Button size="sm" variant="outline" onClick={() => setSearch("")}>Limpiar búsqueda</Button><Button size="sm" onClick={handleOpenCreate}>Nuevo cliente</Button></div></td></tr>
                    ) : filteredClientes.map((cliente) => (
                      <tr key={cliente.id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-6 py-4 text-sm font-medium text-foreground">
                          <div>{cliente.nombreCompleto}</div>
                          <div className="text-[10px] mt-1">
                            {cliente.tipoPerfil === "AMBOS" ? (
                              <span className="text-cyan-500 font-semibold bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">Farmacia + Clínica</span>
                            ) : (
                              <span className="text-emerald-500 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">Solo Farmacia</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cliente.nivelFidelidad === "ORO" ? "border-amber-500/25 bg-amber-500/10 text-amber-400" : cliente.nivelFidelidad === "PLATA" ? "border-blue-500/25 bg-blue-500/10 text-blue-300" : "border-border bg-muted/30 text-muted-foreground"}`}>{cliente.nivelFidelidad} · {cliente.puntosFidelidad} pts</span>
                          {Number(cliente.saldoFavor) > 0 && <p className="mt-1 text-xs font-medium text-emerald-400">Saldo C${Number(cliente.saldoFavor).toFixed(2)}</p>}
                        </td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">{cliente.cedula || "—"}</td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">{cliente.telefono || "—"}</td>
                        <td className="px-6 py-4 text-sm text-muted-foreground">{cliente.correo || "—"}</td>
                        <td className="px-6 py-4 text-sm">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${cliente.activo ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" : "bg-muted text-muted-foreground border border-border"}`}>
                            {cliente.activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => handleEdit(cliente)} className="text-muted-foreground hover:text-foreground" title="Editar"><Edit2 className="w-4 h-4" /></Button>
                            
                            {cliente.tipoPerfil === "FARMACIA" && isAuthorized && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEnableClinicalProfile(cliente)}
                                className="text-cyan-500 hover:text-cyan-400 hover:bg-cyan-500/10"
                                title="Habilitar Perfil Clínico"
                              >
                                <Heart className="w-4 h-4" />
                              </Button>
                            )}

                            <Button size="sm" variant="ghost" onClick={() => handleToggleActivo(cliente)} className="text-amber-500 hover:text-amber-400 hover:bg-amber-500/10" title={cliente.activo ? "Desactivar" : "Reactivar"}>
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path><line x1="12" y1="2" x2="12" y2="12"></line></svg>
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleHardDelete(cliente)} className="text-red-500 hover:text-red-400 hover:bg-red-500/10" title="Eliminar permanentemente"><Trash2 className="w-4 h-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  )
}
