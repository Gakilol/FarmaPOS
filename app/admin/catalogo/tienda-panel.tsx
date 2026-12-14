"use client"

import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"

type Product = { id: number; nombre: string; unidades: string[] }
type Collection = { id: number; titulo: string; productoIds: number[]; orden: number; visible: boolean }
type Offer = { id: number; producto: { nombre: string }; presentacion: string; precio: string; inicio: string; fin: string; activa: boolean }
type Review = { id: number; producto: { nombre: string }; comentario: string; estrellas: number; estado: string }
type Data = { productos: Product[]; colecciones: Collection[]; ofertas: Offer[]; resenas: Review[]; retiro: { direccion: string; horario: string; mapa: string | null } | null }

const field = "mt-1 block w-full rounded-md border bg-background px-3 py-2"
const button = "rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
const secondary = "rounded-md border px-3 py-2 text-sm disabled:opacity-50"
const date = (value: string) => new Date(value).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Managua" })

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 space-y-4 rounded-xl border bg-card p-5"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>
}

export function TiendaPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Collection | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [productId, setProductId] = useState("")
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/admin/catalogo/tienda", { signal: controller.signal, cache: "no-store" }).then(async response => {
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "No se pudo cargar la tienda")
      setData(payload)
      setError("")
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [reload])

  async function save(command: object) {
    setBusy(true)
    try {
      const response = await fetch("/api/admin/catalogo/tienda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "No se pudo guardar")
      toast.success("Cambio guardado")
      setReload(value => value + 1)
      return true
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); return false }
    finally { setBusy(false) }
  }

  if (error) return <p role="alert" className="py-6 text-destructive">{error}</p>
  if (!data) return <p className="py-6 text-muted-foreground">Cargando configuración de tienda…</p>
  const product = data.productos.find(p => String(p.id) === productId)

  async function collection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    if (await save({ action: "collection", id: editing?.id, titulo: form.get("titulo"), orden: Number(form.get("orden")), visible: form.has("visible"), productoIds: selected })) {
      setEditing(null)
      setSelected([])
      formElement.reset()
    }
  }

  return <div className="mt-6 grid gap-5 lg:grid-cols-2">
    <Panel title="Colecciones de la portada">
      <p className="text-sm text-muted-foreground">Selecciona productos publicados. El orden menor se muestra primero en la tienda.</p>
      <form key={editing?.id ?? "new"} className="space-y-3" onSubmit={e => void collection(e)}>
        <label className="block text-sm">Nombre de la colección<input name="titulo" required minLength={2} maxLength={80} defaultValue={editing?.titulo} className={field} /></label>
        <label className="block text-sm">Orden<input type="number" min={0} max={1000} name="orden" defaultValue={editing?.orden ?? 0} className={field} /></label>
        <fieldset className="max-h-52 space-y-1 overflow-auto rounded-md border p-3"><legend className="px-1 text-sm font-medium">Productos publicados ({selected.length}/24)</legend>
          {data.productos.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay productos publicados para seleccionar.</p>}
          {data.productos.map(p => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(p.id)} disabled={selected.length >= 24 && !selected.includes(p.id)} onChange={() => setSelected(items => items.includes(p.id) ? items.filter(id => id !== p.id) : [...items, p.id])} />{p.nombre}</label>)}
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input name="visible" type="checkbox" defaultChecked={editing?.visible ?? true} /> Mostrar en portada</label>
        <button className={button} disabled={busy || !selected.length}>{editing ? "Guardar colección" : "Crear colección"}</button>
        {editing && <button type="button" className={secondary + " ml-2"} onClick={() => { setEditing(null); setSelected([]) }}>Cancelar edición</button>}
      </form>
      {data.colecciones.map(c => <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"><div><strong>{c.titulo}</strong><p className="text-muted-foreground">{c.visible ? "Visible" : "Oculta"} · Orden {c.orden} · {c.productoIds.length} productos</p></div><div className="flex gap-2"><button type="button" className={secondary} onClick={() => { setEditing(c); setSelected(c.productoIds.filter(id => data.productos.some(p => p.id === id))) }}>Editar</button>{c.visible && <button type="button" disabled={busy} className={secondary} onClick={() => void save({ action: "hide-collection", id: c.id })}>Ocultar</button>}</div></div>)}
    </Panel>
    <Panel title="Ofertas por presentación">
      <form className="space-y-3" onSubmit={async e => {
        e.preventDefault()
        const element = e.currentTarget
        const form = new FormData(element)
        if (await save({ action: "offer", productoId: Number(productId), presentacion: form.get("presentacion"), precio: Number(form.get("precio")), inicio: new Date(String(form.get("inicio"))).toISOString(), fin: new Date(String(form.get("fin"))).toISOString() })) {
          setProductId("")
          element.reset()
        }
      }}>
        <label className="block text-sm">Producto<select value={productId} onChange={e => setProductId(e.target.value)} required className={field}><option value="">Elige un producto publicado</option>{data.productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="block text-sm">Presentación<select key={productId} name="presentacion" required className={field}>{product?.unidades.map(u => <option key={u}>{u}</option>)}</select></label>
        <label className="block text-sm">Precio de oferta (C$)<input name="precio" type="number" min=".01" step=".01" required className={field} /></label>
        <div className="grid gap-2 sm:grid-cols-2"><label className="block text-sm">Inicio (hora local)<input name="inicio" type="datetime-local" required className={field} /></label><label className="block text-sm">Fin (hora local)<input name="fin" type="datetime-local" required className={field} /></label></div>
        <button className={button} disabled={busy || !product?.unidades.length}>Programar oferta</button>
      </form>
      {data.ofertas.map(o => <div key={o.id} className="border-t pt-3 text-sm"><strong>{o.producto.nombre} · {o.presentacion} · C${Number(o.precio).toFixed(2)}</strong><p className="text-muted-foreground">{date(o.inicio)} a {date(o.fin)} · {o.activa ? new Date(o.fin) <= new Date() ? "Vencida" : new Date(o.inicio) > new Date() ? "Programada" : "Activa" : "Desactivada"}</p>{o.activa && new Date(o.fin) > new Date() && <button type="button" className={secondary} disabled={busy} onClick={() => void save({ action: "disable-offer", id: o.id })}>Desactivar</button>}</div>)}
    </Panel>
    <Panel title="Moderación de reseñas">
      {!data.resenas.length && <p className="text-sm text-muted-foreground">No hay reseñas pendientes ni publicadas.</p>}
      {data.resenas.map(r => <article key={r.id} className="space-y-2 border-t pt-3 text-sm"><strong>{r.producto.nombre} · {r.estrellas}/5 · {r.estado === "PENDIENTE" ? "Pendiente" : "Publicada"}</strong><p className="break-words">{r.comentario}</p><div className="flex gap-2">{r.estado === "PENDIENTE" && <button type="button" className={button} disabled={busy} onClick={() => void save({ action: "review", id: r.id, estado: "APROBADA" })}>Aprobar</button>}<button type="button" className={secondary} disabled={busy} onClick={() => void save({ action: "review", id: r.id, estado: "RECHAZADA" })}>{r.estado === "PENDIENTE" ? "Rechazar" : "Retirar"}</button></div></article>)}
    </Panel>
    <Panel title="Información de retiro">
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        void save({ action: "pickup", direccion: form.get("direccion"), horario: form.get("horario"), mapa: form.get("mapa") })
      }}>
        <label className="block text-sm">Dirección<input name="direccion" required minLength={3} maxLength={300} defaultValue={data.retiro?.direccion} className={field} /></label>
        <label className="block text-sm">Horario<input name="horario" required minLength={3} maxLength={240} defaultValue={data.retiro?.horario} className={field} /></label>
        <label className="block text-sm">Enlace al mapa<input name="mapa" type="url" maxLength={500} placeholder="https://" defaultValue={data.retiro?.mapa ?? ""} className={field} /></label>
        <button className={button} disabled={busy}>Guardar información</button>
      </form>
    </Panel>
  </div>
}
