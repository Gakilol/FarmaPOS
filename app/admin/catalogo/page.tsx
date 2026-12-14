"use client"

import { useCallback, useEffect, useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { toast } from "sonner"
import Image from "next/image"
import { TiendaPanel } from "./tienda-panel"
import { CatalogoFotoDialog } from "./foto-dialog"
import { ChevronDown, ExternalLink, ImageIcon, Package, RefreshCw, Search, SlidersHorizontal } from "lucide-react"

type Product = { id: number; nombre: string; activo: boolean; precioVenta: number; publicadoWeb: boolean; ventaLibreWeb: boolean; imagenWeb: string | null; esDatoPrueba: boolean; stockActual: number; codigoBarras: string | null; categoria: { id: number; nombre: string; activo: boolean }; proveedores: { proveedor: { id: number; nombre: string } }[] }
type Order = { id: string; fecha: string; estado: string; total: number; reservadoHasta: string | null; cuentaId: string | null; metodoPago: string | null; tarjetaUltimos4: string | null; titularTarjeta: string | null; venta: { id: number; metodoPago: string; estado: string } | null; nombre: string; correo: string; cedula: string; identidadVerificada: boolean; lineas: { nombre: string; cantidad: number; presentacion: string }[] }
type Claim = { id: string; accountId: string; numeroRecibo: number; fecha: string; nombre: string; cedula: string; identidadVerificada: boolean }

const dinero = (value: number) => `C$${value.toFixed(2)}`
const storefrontUrl = process.env.NEXT_PUBLIC_CATALOGO_URL

export default function CatalogoAdminPage() {
  const [tab, setTab] = useState<"orders" | "products" | "claims" | "store">("products")
  const [products, setProducts] = useState<Product[]>([])
  const [canPublish, setCanPublish] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [claims, setClaims] = useState<Claim[]>([])
  const [search, setSearch] = useState("")
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [visibility, setVisibility] = useState("all")
  const [supplier, setSupplier] = useState("all")
  const [category, setCategory] = useState("all")
  const [groupBy, setGroupBy] = useState("supplier")
  const [origin, setOrigin] = useState("all")
  const [orderStatus, setOrderStatus] = useState("all")
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
  const canStage = (p: Product) => p.activo && !p.esDatoPrueba && p.categoria.activo
  const suppliers = [...new Map(products.flatMap(p => p.proveedores.map(x => [String(x.proveedor.id), x.proveedor.nombre] as const))).entries()].sort((a, b) => a[1].localeCompare(b[1], "es"))
  const categories = [...new Map(products.map(p => [String(p.categoria.id), p.categoria.nombre] as const)).entries()].sort((a, b) => a[1].localeCompare(b[1], "es"))
  const shownProducts = products.filter(p => normalize(`${p.nombre} ${p.codigoBarras || ""}`).includes(normalize(search)) &&
    (supplier === "all" || (supplier === "none" ? p.proveedores.length === 0 : p.proveedores.some(x => String(x.proveedor.id) === supplier))) &&
    (category === "all" || String(p.categoria.id) === category) &&
    (origin === "all" || p.esDatoPrueba === (origin === "test")) &&
    (visibility === "all" || (visibility === "published" ? p.publicadoWeb : visibility === "pending" ? !p.ventaLibreWeb : !p.publicadoWeb)))
  const selectableProducts = shownProducts.filter(canStage)
  const selectedProducts = shownProducts.filter(p => selectedIds.includes(p.id))
  const groups = new Map<string, Product[]>()
  for (const product of shownProducts) {
    const sections = groupBy === "supplier" ? (product.proveedores.length ? product.proveedores.filter(x => supplier === "all" || String(x.proveedor.id) === supplier).map(x => x.proveedor.nombre) : ["Sin proveedor asignado"]) : groupBy === "category" ? [product.categoria.nombre] : ["Todos los productos"]
    for (const name of sections) groups.set(name, [...(groups.get(name) || []), product])
  }
  const productGroups = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"))
  const shownOrders = orders.filter(o => (orderStatus === "all" || o.estado === orderStatus) && normalize(`${o.nombre} ${o.cedula} ${o.correo}`).includes(normalize(search)))
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [card, setCard] = useState<Record<string, { tarjetaUltimos4: string; titularTarjeta: string }>>({})
  const [payment, setPayment] = useState<Record<string, string>>({})
  const [loadError, setLoadError] = useState("")

  const reload = useCallback(async (section: typeof tab) => {
    if (section === "store") return
    setLoading(true)
    setLoadError("")
    try {
      const response = await fetch(`/api/admin/catalogo?section=${section}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo cargar")
      if (section === "products") { setProducts(data.products); setCanPublish(data.canPublish) }
      if (section === "orders") { setOrders(data.orders); setCanPublish(data.canPublish) }
      if (section === "claims") setClaims(data.claims)
    } catch (error) { setLoadError(error instanceof Error ? error.message : "No se pudo cargar") }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { const timer = window.setTimeout(() => void reload(tab), 0); return () => window.clearTimeout(timer) }, [tab, reload])

  async function action(key: string, path: string, method: "PATCH" | "POST", body: object) {
    setBusy(key)
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo completar")
      toast.success(typeof data.changed === "number" ? `${data.changed} productos actualizados · ${data.skipped} sin cambios` : "Cambio guardado")
      setSelectedIds([])
      await reload(tab)
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo completar") }
    finally { setBusy(null) }
  }

  return <div className="flex min-h-screen bg-background text-foreground">
    <Sidebar />
    <main className="min-w-0 flex-1 px-5 pb-16 pt-20 md:px-10 md:pt-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">FarmaPOS · Tienda en línea</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Catálogo y pedidos</h1>
            <p className="mt-1 text-sm text-muted-foreground">Gestiona qué se vende en la tienda y prepara los retiros.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" disabled={loading || busy !== null || tab === "store"} onClick={() => void reload(tab)} aria-label="Actualizar"
              className="inline-flex min-h-9 items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted disabled:opacity-50"><RefreshCw aria-hidden="true" className="size-4" />Actualizar</button>
            {storefrontUrl && <a href={storefrontUrl} target="_blank" rel="noreferrer"
              className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground hover:bg-primary/90">Abrir tienda<ExternalLink aria-hidden="true" className="size-4" /></a>}
          </div>
        </header>
        <div className="mt-4 flex flex-wrap gap-1 border-b" role="tablist" aria-label="Gestión del catálogo">
          {([["products", "Productos"], ["orders", "Pedidos"], ["claims", "Recibos"], ["store", "Configurar tienda"]] as const).filter(([id]) => id !== "store" || canPublish).map(([id, label]) =>
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setSearch(""); setSelectedIds([]) }}
              className={"min-h-10 border-b-2 px-3 text-sm font-medium transition-colors " + (tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>)}
        </div>
        {tab === "store" && <TiendaPanel />}
        {loading && tab !== "store" && <p className="py-10 text-sm text-muted-foreground">Cargando…</p>}
        {!loading && loadError && tab !== "store" && <div className="mt-5 rounded-xl border border-destructive/30 bg-card p-4 text-sm" role="alert"><p className="font-medium text-destructive">{loadError}</p><button type="button" onClick={() => void reload(tab)} className="mt-2 text-primary underline">Volver a intentar</button></div>}

        {!loading && !loadError && tab === "products" && <section className="mt-5 space-y-4" aria-label="Productos del catálogo">
          <div className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-52 flex-1 text-sm font-medium">Buscar producto
                <span className="relative mt-1 block">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input value={search} onChange={e => { setSearch(e.target.value); setSelectedIds([]) }} className="min-h-10 w-full rounded-lg border bg-background py-2 pl-9 pr-3" placeholder="Nombre o código de barras" />
                </span>
              </label>
              <label className="text-sm font-medium">Publicación
                <select value={visibility} onChange={e => { setVisibility(e.target.value); setSelectedIds([]) }} className="mt-1 block min-h-10 max-w-full rounded-lg border bg-background px-3">
                  <option value="all">Todos</option><option value="published">Publicados</option><option value="hidden">Sin publicar</option><option value="pending">Venta libre por confirmar</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <details className="min-w-0 flex-1">
                <summary className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-md pr-3 text-sm font-medium text-primary">
                  <SlidersHorizontal aria-hidden="true" className="size-4" /> Más filtros
                </summary>
                <div className="mt-2 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="min-w-0 text-sm">Proveedor<select value={supplier} onChange={e => { setSupplier(e.target.value); setSelectedIds([]) }} className="mt-1 block min-h-10 w-full rounded-md border bg-background px-2"><option value="all">Todos</option><option value="none">Sin proveedor asignado</option>{suppliers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                  <label className="min-w-0 text-sm">Categoría<select value={category} onChange={e => { setCategory(e.target.value); setSelectedIds([]) }} className="mt-1 block min-h-10 w-full rounded-md border bg-background px-2"><option value="all">Todas</option>{categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
                  <label className="min-w-0 text-sm">Registros<select value={origin} onChange={e => { setOrigin(e.target.value); setSelectedIds([]) }} className="mt-1 block min-h-10 w-full rounded-md border bg-background px-2"><option value="all">Todo el inventario</option><option value="real">Productos reales</option><option value="test">Datos de prueba</option></select></label>
                  <label className="min-w-0 text-sm">Agrupar por<select value={groupBy} onChange={e => setGroupBy(e.target.value)} className="mt-1 block min-h-10 w-full rounded-md border bg-background px-2"><option value="supplier">Proveedor</option><option value="category">Categoría</option><option value="none">Sin agrupar</option></select></label>
                </div>
              </details>
              {(search || visibility !== "all" || supplier !== "all" || category !== "all" || origin !== "all") && <button type="button" className="min-h-8 px-2 text-sm text-primary underline-offset-4 hover:underline" onClick={() => { setSearch(""); setVisibility("all"); setSupplier("all"); setCategory("all"); setOrigin("all"); setSelectedIds([]) }}>Limpiar filtros</button>}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" role="status">{shownProducts.length} de {products.length} productos · {products.filter(p => p.publicadoWeb).length} publicados</p>
            {canPublish && selectableProducts.length > 0 && <label className="flex min-h-8 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" disabled={busy !== null} checked={selectedProducts.length === selectableProducts.length}
                ref={el => { if (el) el.indeterminate = selectedProducts.length > 0 && selectedProducts.length < selectableProducts.length }}
                onChange={e => setSelectedIds(e.target.checked ? selectableProducts.map(p => p.id) : [])} />Seleccionar todos los resultados
            </label>}
          </div>
          {canPublish && selectedProducts.length > 0 && <div className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-card p-3 shadow-sm">
            <div className="mr-auto"><p className="text-sm font-semibold">{selectedProducts.length} seleccionados</p><p className="text-xs text-muted-foreground">La venta libre y la publicación se guardan al confirmar.</p></div>
            <button disabled={selectedProducts.length > 500 || busy !== null} onClick={() => {
              if (window.confirm("¿Confirmas que los " + selectedProducts.length + " productos seleccionados son de venta libre y deseas publicarlos?")) {
                void action("bulk", "/api/admin/catalogo", "PATCH", { action: "publication-bulk", productIds: selectedProducts.map(p => p.id), publicadoWeb: true, confirmarVentaLibre: true })
              }
            }} className="min-h-9 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40">Confirmar venta libre y publicar</button>
            <button disabled={selectedProducts.length > 500 || busy !== null} onClick={() => {
              if (window.confirm("¿Ocultar " + selectedProducts.length + " productos del catálogo?")) {
                void action("bulk", "/api/admin/catalogo", "PATCH", { action: "publication-bulk", productIds: selectedProducts.map(p => p.id), publicadoWeb: false })
              }
            }} className="min-h-9 rounded-md border px-3 py-2 text-sm disabled:opacity-40">Ocultar selección</button>
            <button type="button" onClick={() => setSelectedIds([])} className="min-h-9 px-2 text-sm text-muted-foreground hover:underline">Deseleccionar</button>
          </div>}
          {shownProducts.length === 0 && <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed bg-card p-8 text-center">
            <Package className="mb-1 size-8 text-muted-foreground" aria-hidden="true" />
            <h2 className="font-semibold">{products.length ? "No hay coincidencias" : "Todavía no hay productos"}</h2>
            <p className="max-w-sm text-sm text-muted-foreground">{products.length ? "Prueba otro término o cambia los filtros." : "Los productos que registres en inventario aparecerán aquí para agregar fotos y gestionar su publicación."}</p>
            {!products.length && <a href="/productos" className="mt-2 rounded-md border px-3 py-2 text-sm font-medium text-primary hover:bg-muted">Ir a inventario</a>}
          </div>}
          <div className="space-y-4">
            {productGroups.map(([section, sectionProducts]) => <section key={section} className="min-w-0 rounded-2xl border bg-card">
              <h2 className="border-b px-4 py-3 text-sm font-semibold">{section} <span className="ml-1 font-normal text-muted-foreground">· {sectionProducts.length} productos</span></h2>
              <div className="divide-y">{sectionProducts.map(p => {
                const selected = selectedIds.includes(p.id)
                const status = selected ? "Publicación preparada" : p.esDatoPrueba ? "Solo interno" : !p.activo || !p.categoria.activo ? "Inactivo" : p.publicadoWeb ? "Publicado" : "Sin publicar"
                return <article key={p.id} className={"flex min-w-0 flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between " + (selected ? "bg-primary/5" : "")}>
                  <div className="flex min-w-0 items-center gap-3">
                    {canPublish && <input type="checkbox" className="size-4 shrink-0 accent-primary" aria-label={"Seleccionar " + p.nombre} disabled={busy !== null || !canStage(p)} checked={selected} onChange={e => setSelectedIds(ids => e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))} />}
                    <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted/50">
                      {p.imagenWeb ? <Image src={p.imagenWeb} alt="" width={48} height={48} unoptimized className="size-full object-contain" /> : <ImageIcon className="size-5 text-muted-foreground" aria-label="Sin foto" />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold">{p.nombre}</h3>
                      <p className="mt-0.5 text-sm tabular-nums"><span className="font-medium">{dinero(p.precioVenta)}</span> <span className="text-muted-foreground">· Stock {p.stockActual}</span></p>
                      <p className="break-words text-xs text-muted-foreground">{p.categoria.nombre} · {p.proveedores.map(x => x.proveedor.nombre).join(", ") || "Sin proveedor asignado"}</p>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">
                    <span className={"rounded-full px-2.5 py-1 text-xs font-medium " + (p.publicadoWeb && !selected && canStage(p) ? "bg-primary/12 text-primary" : selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{status}</span>
                    {canPublish && <><CatalogoFotoDialog id={p.id} nombre={p.nombre} imagen={p.imagenWeb} disabled={busy !== null} onSaved={url => {
                      setProducts(items => items.map(item => item.id === p.id ? { ...item, imagenWeb: url } : item))
                      toast.success("Foto guardada")
                    }} />
                    <details className="relative open:w-full md:open:w-auto">
                      <summary className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-muted">Publicación <ChevronDown aria-hidden="true" className="size-3.5" /></summary>
                      <div className="mt-1 grid gap-3 rounded-lg border bg-card p-3 text-sm shadow-sm md:absolute md:right-0 md:z-10 md:w-60">
                        <label className="flex items-center gap-2"><input className="size-4 accent-primary" type="checkbox" checked={p.ventaLibreWeb || selected} disabled={busy !== null || selected || p.esDatoPrueba}
                          onChange={e => void action(String(p.id), "/api/admin/catalogo", "PATCH", { action: "publication", productId: p.id, ventaLibreWeb: e.target.checked, publicadoWeb: e.target.checked ? p.publicadoWeb : false })} />Venta libre confirmada</label>
                        <label className="flex items-center gap-2"><input className="size-4 accent-primary" type="checkbox" checked={p.publicadoWeb || selected} disabled={!canStage(p) || !p.ventaLibreWeb || busy !== null || selected}
                          onChange={e => void action(String(p.id), "/api/admin/catalogo", "PATCH", { action: "publication", productId: p.id, ventaLibreWeb: p.ventaLibreWeb, publicadoWeb: e.target.checked })} />Visible en catálogo</label>
                        {!p.ventaLibreWeb && !selected && <p className="text-xs text-muted-foreground">Confirma la venta libre antes de publicar.</p>}
                      </div>
                    </details></>}
                  </div>
                </article>
              })}</div>
            </section>)}
          </div>
        </section>}

        {!loading && !loadError && tab === "orders" && <section className="mt-6 grid gap-3">
          <a href="/ventas/historial?canal=WEB" className="w-fit rounded-md border px-3 py-2 text-sm text-primary hover:bg-muted">Historial de ventas web</a>
          {orders.length === 0 && <p className="rounded-xl border p-8 text-sm text-muted-foreground">Todavía no hay pedidos.</p>}
          <div className="flex flex-wrap gap-3"><input aria-label="Buscar pedido" placeholder="Nombre, cédula o correo" value={search} onChange={e => setSearch(e.target.value)} className="min-w-48 flex-1 rounded-md border bg-background px-3 py-2" /><select aria-label="Estado del pedido" value={orderStatus} onChange={e => setOrderStatus(e.target.value)} className="rounded-md border bg-background px-3 py-2"><option value="all">Todos los estados</option>{["SOLICITADO", "CONFIRMADO", "LISTO", "ENTREGADO", "CANCELADO", "EXPIRADO"].map(s => <option key={s} value={s}>{s.toLowerCase()}</option>)}</select><button className="rounded-md border px-3 py-2" onClick={() => { setSearch(""); setOrderStatus("all") }}>Limpiar</button></div>
          <p role="status" className="text-sm text-muted-foreground">{shownOrders.length} pedidos encontrados</p>
          {shownOrders.map(o => <article key={o.id} className="rounded-xl border bg-card p-5">
            <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">{o.nombre}</h2><p className="text-sm text-muted-foreground">{o.cuentaId ? `${o.cedula} · ${o.correo}` : "Compra sin cuenta"}</p><p className="text-xs text-muted-foreground">Pedido: {o.id}</p></div><div className="text-right"><strong>{dinero(o.total)}</strong><p className="text-sm text-muted-foreground">{o.estado.toLowerCase()} · {new Date(o.fecha).toLocaleString("es-NI")}</p></div></div>
            {o.venta && <p className="text-sm text-muted-foreground">Venta web #{o.venta.id} · {o.venta.metodoPago.toLowerCase()} · {o.venta.estado.toLowerCase()}</p>}<ul className="mt-4 border-t pt-3 text-sm">{o.lineas.map((l, i) => <li key={i} className="py-1">{l.cantidad} × {l.nombre} · {l.presentacion.toLowerCase()}</li>)}</ul>
            {o.reservadoHasta && <p className="mt-2 text-xs text-muted-foreground">Reserva hasta {new Date(o.reservadoHasta).toLocaleString("es-NI")}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {o.estado === "SOLICITADO" && <button disabled={busy !== null} onClick={() => void action(o.id, "/api/admin/catalogo", "PATCH", { action: "order-confirm", orderId: o.id })} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Confirmar y reservar 24 horas</button>}
              {o.estado === "CONFIRMADO" && <button disabled={busy !== null} onClick={() => void action(o.id, "/api/admin/catalogo", "PATCH", { action: "order-ready", orderId: o.id })} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Marcar listo</button>}
              {["CONFIRMADO", "LISTO"].includes(o.estado) && o.cuentaId && !o.identidadVerificada && <button disabled={busy !== null} onClick={() => { if (window.confirm("¿Comprobaste la cédula física del cliente?")) void action(o.id, "/api/admin/catalogo", "PATCH", { action: "link-account", accountId: o.cuentaId, documentoComprobado: true }) }} className="rounded-md border px-3 py-2 text-sm">Verificar cédula</button>}
              {["CONFIRMADO", "LISTO"].includes(o.estado) && <><select aria-label="Método de pago" value={payment[o.id] ?? o.metodoPago ?? ""} onChange={e => setPayment({ ...payment, [o.id]: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm"><option value="">Método de pago</option><option value="EFECTIVO">Efectivo</option><option value="TARJETA">Tarjeta</option><option value="TRANSFERENCIA">Transferencia</option></select>{(payment[o.id] ?? o.metodoPago) === "TARJETA" && <><label className="text-xs">Últimos 4 dígitos (opcional)<input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={card[o.id]?.tarjetaUltimos4 ?? o.tarjetaUltimos4 ?? ""} onChange={e => setCard({ ...card, [o.id]: { tarjetaUltimos4: e.target.value, titularTarjeta: card[o.id]?.titularTarjeta ?? o.titularTarjeta ?? "" } })} className="mt-1 block w-32 rounded-md border bg-background px-3 py-2 text-sm" /></label><label className="text-xs">Titular de la tarjeta (opcional)<input maxLength={120} value={card[o.id]?.titularTarjeta ?? o.titularTarjeta ?? ""} onChange={e => setCard({ ...card, [o.id]: { titularTarjeta: e.target.value, tarjetaUltimos4: card[o.id]?.tarjetaUltimos4 ?? o.tarjetaUltimos4 ?? "" } })} className="mt-1 block rounded-md border bg-background px-3 py-2 text-sm" /></label></>}<button disabled={busy !== null || !(payment[o.id] ?? o.metodoPago)} onClick={() => void action(o.id, "/api/admin/catalogo/entregar", "POST", { orderId: o.id, metodoPago: payment[o.id] ?? o.metodoPago, ...((payment[o.id] ?? o.metodoPago) === "TARJETA" ? (card[o.id] ?? { tarjetaUltimos4: o.tarjetaUltimos4 || "", titularTarjeta: o.titularTarjeta || "" }) : {}) })} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Cobrar y entregar</button></>}
              {["SOLICITADO", "CONFIRMADO", "LISTO"].includes(o.estado) && <button disabled={busy !== null} onClick={() => { if (window.confirm("¿Cancelar este pedido?")) void action(o.id, "/api/admin/catalogo", "PATCH", { action: "order-cancel", orderId: o.id }) }} className="rounded-md border px-3 py-2 text-sm">Cancelar</button>}
            </div>
          </article>)}
        </section>}

        {!loading && !loadError && tab === "claims" && <section className="mt-6 grid gap-3">
          {claims.length === 0 && <p className="rounded-xl border p-8 text-sm text-muted-foreground">No hay recibos pendientes.</p>}
          {claims.map(c => <article key={c.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5"><div><h2 className="font-medium">Recibo #{c.numeroRecibo}</h2><p className="text-sm text-muted-foreground">{c.nombre} · {c.cedula}</p></div><div className="flex gap-2">{!c.identidadVerificada && <button disabled={busy !== null} onClick={() => { if (window.confirm("¿Comprobaste presencialmente la cédula física?")) void action(c.id, "/api/admin/catalogo", "PATCH", { action: "link-account", accountId: c.accountId, documentoComprobado: true }) }} className="rounded-md border px-3 py-2 text-sm">Verificar cédula</button>}{c.identidadVerificada && <button disabled={busy !== null} onClick={() => { if (window.confirm("¿Comprobaste presencialmente la cédula y el recibo original?")) void action(c.id, "/api/admin/catalogo", "PATCH", { action: "claim-resolve", claimId: c.id, aprobar: true, reciboYDocumentoComprobados: true }) }} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Vincular compra</button>}<button disabled={busy !== null} onClick={() => void action(c.id, "/api/admin/catalogo", "PATCH", { action: "claim-resolve", claimId: c.id, aprobar: false, reciboYDocumentoComprobados: true })} className="rounded-md border px-3 py-2 text-sm">Rechazar</button></div></article>)}
        </section>}
      </div>
    </main>
  </div>
}
