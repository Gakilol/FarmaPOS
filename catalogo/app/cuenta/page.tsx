"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { available, localDate, money, orderStatus, price, units, type Line as CartLine } from "@/lib/storefront"
import { useStore } from "../store-provider"

type Me = { nombre: string; correo: string; cedula: string; identidadVerificada: boolean; correoVerificado: boolean }
type Line = { idProducto?: number; nombre: string; cantidad: number; presentacion: string; precio: number }
type Order = { id: string; fecha: string; estado: string; total: number; reservadoHasta: string | null; productos: Line[] }
type Purchase = { recibo: number; fecha: string; total: number; origen: string; productos: Line[] }

export default function CuentaPage() {
  const router = useRouter()
  const { cart, ready, setCart, refresh, setFeedback } = useStore()
  const [me, setMe] = useState<Me | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [tab, setTab] = useState<"orders" | "purchases">("orders")
  const [receipt, setReceipt] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all(["me", "orders", "purchases"].map(path => fetch(`/api/gateway/${path}`).then(async r => ({ status: r.status, data: await r.json() })))).then(([profile, orderData, purchaseData]) => {
      if (profile.status === 401) { router.replace("/acceso"); return }
      if (profile.status !== 200 || orderData.status !== 200 || purchaseData.status !== 200) throw new Error("No se pudo cargar tu cuenta")
      setMe(profile.data); setOrders(orderData.data.orders); setPurchases(purchaseData.data.purchases)
    }).catch(e => setError(e instanceof Error ? e.message : "No se pudo cargar tu cuenta")).finally(() => setLoading(false))
  }, [router])

  useEffect(() => {
    if (!me) return
    let active = true
    const refresh = async () => {
      if (document.visibilityState === "hidden") return
      try {
        const response = await fetch("/api/gateway/orders", { cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        if (active) setOrders(data.orders)
      } catch { /* El aviso general informa fallos de actualización. */ }
    }
    const interval = window.setInterval(() => void refresh(), 15000)
    window.addEventListener("focus", refresh)
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", refresh) }
  }, [me])

  async function logout() {
    await fetch("/api/gateway/auth/logout", { method: "POST" })
    window.dispatchEvent(new Event("farmapos-order-created"))
    router.push("/"); router.refresh()
  }

  async function claim(e: React.FormEvent) {
    e.preventDefault(); setError(""); setMessage("")
    const response = await fetch("/api/gateway/claims", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ numeroRecibo: Number(receipt) }) })
    const data = await response.json()
    if (!response.ok) { setError(data.error || "No se pudo enviar"); return }
    setMessage("Solicitud recibida. Lleva el recibo y tu cédula para que el personal compruebe la compra.")
    setReceipt("")
  }

  async function buyAgain(purchase: Purchase) {
    const data = await refresh()
    if (!data) { setMessage("No pudimos consultar precios y existencias. Inténtalo de nuevo."); return }
    const next = new Map(cart.map(item => [item.idProducto, item]))
    let added = 0
    let skipped = 0
    for (const item of purchase.productos) {
      const product = data.products.find(p => p.id === item.idProducto)
      const unit = units.find(u => u === item.presentacion)
      if (!product || !unit || !available(product, unit) || (!next.has(product.id) && next.size >= 20)) { skipped++; continue }
      const prior = next.get(product.id)
      if (prior && prior.tipoUnidad !== unit) { skipped++; continue }
      const previous = prior?.cantidad ?? 0
      const quantity = Math.max(previous, Math.min(available(product, unit), previous + item.cantidad))
      if (quantity - previous < item.cantidad) skipped++
      if (quantity <= previous) continue
      const line: CartLine = { idProducto: product.id, tipoUnidad: unit, cantidad: quantity, precioVisto: prior?.precioVisto ?? price(product, unit) }
      next.set(product.id, line)
      added++
    }
    if (!added) { setMessage("No hay artículos de esta compra que puedas añadir a tu carrito."); return }
    setCart([...next.values()])
    setFeedback(skipped ? "Se añadieron los artículos disponibles. Revisa las cantidades en tu carrito." : "Compra anterior añadida al carrito con precios actuales.")
    router.push("/carrito")
  }

  return <div className="shell page"><p className="eyebrow">Mi cuenta</p><h1>{me ? `Hola, ${me.nombre.split(" ")[0]}` : "Tus pedidos y compras"}</h1><p className="lead">Revisa el estado de tus retiros y las compras asociadas a tu cuenta.</p>
    {loading && <p className="notice">Cargando tu cuenta…</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {me && <><div className="panel"><div className="history-item-top"><div><strong>{me.nombre}</strong><p className="muted">{me.correo} · Cédula terminada en {me.cedula.slice(-4)}</p></div><button className="text-button" onClick={() => void logout()}>Cerrar sesión</button></div>{!me.identidadVerificada && <p className="notice">Tu cuenta está creada. Presenta tu cédula al retirar tu primer pedido para vincular compras presenciales.</p>}</div>
      <div className="tabs" role="tablist" aria-label="Actividad de mi cuenta"><button type="button" role="tab" aria-selected={tab === "orders"} className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>Mis pedidos</button><button type="button" role="tab" aria-selected={tab === "purchases"} className={tab === "purchases" ? "active" : ""} onClick={() => setTab("purchases")}>Mis compras</button></div>
      {tab === "orders" && <div className="panel"><h2>Pedidos para retirar</h2>{orders.length === 0 && <p className="muted">Todavía no tienes pedidos. Busca productos en el catálogo para comenzar.</p>}{orders.map(o => <article className="history-item" key={o.id}><div className="history-item-top"><strong>{new Date(o.fecha).toLocaleDateString("es-NI")}</strong><strong>{money(o.total)}</strong></div><p>Estado: {orderStatus[o.estado] || o.estado}{o.reservadoHasta ? ` · Reserva hasta ${localDate(o.reservadoHasta)}` : ""}</p><ul>{o.productos.map((l, i) => <li key={i}>{l.cantidad} × {l.nombre} · {l.presentacion.toLowerCase()} · {money(l.precio)}</li>)}</ul></article>)}</div>}
      {tab === "purchases" && <div className="panel"><h2>Compras realizadas</h2>{!me.identidadVerificada && <p className="muted">Las compras presenciales aparecerán después de verificar tu cédula en farmacia.</p>}{purchases.length === 0 && <p className="muted">Aún no hay compras vinculadas a tu cuenta.</p>}{purchases.map(p => <article className="history-item" key={p.recibo}><div className="history-item-top"><strong>Recibo #{p.recibo}</strong><strong>{money(p.total)}</strong></div><p>{new Date(p.fecha).toLocaleDateString("es-NI")} · {p.origen === "WEB" ? "Pedido web" : "Mostrador"}</p><ul>{p.productos.map((l, i) => <li key={i}>{l.cantidad} × {l.nombre} · {l.presentacion.toLowerCase()}</li>)}</ul><button type="button" className="button secondary" disabled={!ready} onClick={() => void buyAgain(p)}>Volver a comprar</button></article>)}</div>}
      <div className="panel"><h2>¿Falta una compra presencial?</h2><p className="muted">Si tienes el recibo de una compra anterior, solicita que el personal la vincule después de comprobarlo.</p>{message && <p className="notice success" role="status">{message}</p>}<form onSubmit={e => void claim(e)}><label className="field">Número del recibo<input required type="number" min="1" value={receipt} onChange={e => setReceipt(e.target.value)} placeholder="Ej. 123" /></label><button className="button">Solicitar revisión</button></form></div>
    </>}
  </div>
}
