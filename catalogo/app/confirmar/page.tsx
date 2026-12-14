"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { available, money, price, unitLabel } from "@/lib/storefront"
import { PickupDetails } from "../pickup-details"
import { StoreError } from "../store-products"
import { useStore } from "../store-provider"

type Confirmation = { orderId: string; nombreRetiro: string; total: number }

export default function CheckoutPage() {
  const { cart, ready, products, retiro, loadError, setCart, refresh } = useStore()
  const [account, setAccount] = useState<string | null>(null)
  const [method, setMethod] = useState("EFECTIVO")
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const submitting = useRef(false)
  const pending = useRef<{ hash: string; id: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/gateway/me", { signal: controller.signal }).then(async r => {
      if (r.ok) setAccount((await r.json()).nombre)
    }).catch(() => {})
    void refresh()
    return () => controller.abort()
  }, [refresh])

  const byId = new Map(products.map(p => [p.id, p]))
  const total = cart.reduce((sum, line) => {
    const p = byId.get(line.idProducto)
    return sum + (p ? price(p, line.tipoUnidad) * line.cantidad : 0)
  }, 0)
  const changed = cart.some(line => {
    const p = byId.get(line.idProducto)
    return !p || available(p, line.tipoUnidad) < line.cantidad || (line.precioVisto !== undefined && line.precioVisto !== price(p, line.tipoUnidad))
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || submitting.current || loadError || changed || !cart.length) return
    const form = new FormData(event.currentTarget)
    submitting.current = true
    setError("")
    setBusy(true)
    try {
      const payload = {
        nombreRetiro: String(form.get("nombreRetiro") || "").trim(), metodoPago: method,
        lineas: cart.map(l => ({ idProducto: l.idProducto, tipoUnidad: l.tipoUnidad, cantidad: l.cantidad, precioEsperado: price(byId.get(l.idProducto)!, l.tipoUnidad) })),
        ...(method === "TARJETA" ? { tarjetaUltimos4: String(form.get("tarjetaUltimos4") || ""), titularTarjeta: String(form.get("titularTarjeta") || "").trim() } : {}),
      }
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload)))
      const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("")
      try { pending.current ??= JSON.parse(sessionStorage.getItem("farmapos_checkout") || "null") } catch { /* Continue with an in-memory retry key. */ }
      if (!pending.current || pending.current.hash !== hash) pending.current = { hash, id: crypto.randomUUID().replaceAll("-", "") }
      try { sessionStorage.setItem("farmapos_checkout", JSON.stringify(pending.current)) } catch { /* Storage is optional. */ }
      const guest = await fetch("/api/gateway/guest", { cache: "no-store" })
      if (!guest.ok) throw new Error("No se pudo iniciar tu solicitud. Inténtalo de nuevo.")
      const response = await fetch("/api/gateway/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, solicitudId: pending.current.id }) })
      const data = await response.json()
      if (!response.ok) {
        if (response.status === 409) void refresh()
        throw new Error(data.error || "No se pudo enviar el pedido")
      }
      pending.current = null
      try { sessionStorage.removeItem("farmapos_checkout") } catch { /* Storage is optional. */ }
      setConfirmation(data)
      setCart([])
      window.dispatchEvent(new Event("farmapos-order-created"))
    } catch (failure) { setError(failure instanceof Error ? failure.message : "No se pudo enviar el pedido") }
    finally { submitting.current = false; setBusy(false) }
  }

  if (confirmation) return <div className="shell market-page"><div className="market-success" role="status"><p className="market-kicker">Solicitud recibida</p><h1>Tu pedido llegó a la farmacia</h1><p>A nombre de {confirmation.nombreRetiro} · {money(confirmation.total)}</p><p className="order-code">{confirmation.orderId}</p><button type="button" className="button secondary" onClick={async () => {
    try { await navigator.clipboard.writeText(confirmation.orderId); setCopied(true) } catch { setCopied(false) }
  }}>{copied ? "Número copiado" : "Copiar número de pedido"}</button><p>Cuando la farmacia confirme el pedido, tendrás 24 horas de reserva.</p><Link className="button" href="/pedidos">Consultar estado</Link><PickupDetails pickup={retiro} /></div></div>

  return <div className="shell market-page"><div className="market-page-heading"><p className="market-kicker">Solicitud de retiro</p><h1>Confirma tu pedido</h1><Link className="market-inline-link" href="/carrito">‹ Volver al carrito</Link></div>
    <StoreError />
    {!ready ? <p>Cargando tu carrito…</p> : !cart.length ? <div className="empty"><p>Agrega productos para solicitar un retiro.</p><Link href="/buscar" className="button">Explorar productos</Link></div> : <div className="market-checkout-layout">
      <form className="market-shelf market-form" onSubmit={submit}>
        <h2>Datos de retiro</h2>
        {account ? <p>Has iniciado sesión como {account}.</p> : <p>Puedes continuar como invitado o <Link className="market-inline-link" href="/acceso?next=checkout">entrar a tu cuenta</Link>.</p>}
        <fieldset disabled={busy}><label className="field">Nombre de quien retira<input name="nombreRetiro" autoComplete="name" required minLength={2} maxLength={120} placeholder={account || "Nombre completo"} /></label>
          <label className="field">¿Cómo pagarás al retirar?<select value={method} onChange={e => setMethod(e.target.value)}><option value="EFECTIVO">Efectivo</option><option value="TARJETA">Tarjeta</option><option value="TRANSFERENCIA">Transferencia</option></select></label>
          {method === "TARJETA" && <fieldset><legend>Referencia de tarjeta (opcional)</legend><label className="field">Últimos 4 dígitos<input name="tarjetaUltimos4" pattern="[0-9]{4}" maxLength={4} inputMode="numeric" /></label><label className="field">Nombre del titular<input name="titularTarjeta" minLength={2} maxLength={120} /></label></fieldset>}
        </fieldset>
        {changed && <p className="notice error">Cambió el precio o la disponibilidad de un artículo. <Link href="/carrito">Revisa el carrito.</Link></p>}
        {error && <p role="alert" className="notice error">{error}</p>}
        <button className="button full" disabled={changed || busy || Boolean(loadError)}>{busy ? "Enviando…" : "Solicitar retiro"}</button>
      </form>
      <aside className="market-order-panel"><h2>Resumen del pedido</h2><ul className="market-summary">{cart.map(l => <li key={l.idProducto}>{l.cantidad} × {byId.get(l.idProducto)?.nombre || "Producto no disponible"} <small>{unitLabel[l.tipoUnidad]}</small></li>)}</ul><div className="cart-total"><span>Total</span><strong>{money(total)}</strong></div><PickupDetails pickup={retiro} /></aside>
    </div>}
  </div>
}
