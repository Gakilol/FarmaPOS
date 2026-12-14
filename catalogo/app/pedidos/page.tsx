"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { localDate, money, orderStatus } from "@/lib/storefront"
import { PickupDetails } from "../pickup-details"
import { useStore } from "../store-provider"

type Order = { id: string; estado: string; creado?: string; createdAt: string; reservadoHasta: string | null; total?: number }
const steps = ["SOLICITADO", "CONFIRMADO", "LISTO", "ENTREGADO"]

export default function OrdersPage() {
  const { retiro } = useStore()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    async function update() {
      if (document.visibilityState === "hidden") return
      try {
        const response = await fetch("/api/gateway/notifications", { cache: "no-store", signal: controller.signal })
        if (!response.ok) throw new Error()
        setOrders((await response.json()).orders)
        setError("")
      } catch { if (!controller.signal.aborted) setError("No se pudieron actualizar tus pedidos. Reintentaremos en unos segundos.") }
    }
    void update()
    const interval = window.setInterval(() => void update(), 15_000)
    window.addEventListener("focus", update)
    return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener("focus", update) }
  }, [])

  return <div className="shell market-page"><div className="market-page-heading"><p className="market-kicker">Seguimiento</p><h1>Mis pedidos</h1><p>Consulta los retiros de tu cuenta y los pedidos de invitado hechos en este navegador.</p></div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!orders && !error && <p>Cargando tus pedidos…</p>}
    {orders?.length === 0 && <div className="empty"><p>Aquí aparecerán tus solicitudes de retiro.</p><Link href="/acceso" className="button secondary">Entrar a mi cuenta</Link> <Link href="/buscar" className="button">Explorar productos</Link></div>}
    {orders?.map(order => <article key={order.id} className="market-shelf market-order-status">
      <div className="market-section-title"><h2>{orderStatus[order.estado] || order.estado}</h2>{typeof order.total === "number" && <strong>{money(order.total)}</strong>}</div>
      <p>Pedido <span className="order-code">{order.id}</span> · {localDate(order.createdAt)}</p>
      {steps.includes(order.estado) && <ol className="market-timeline">{steps.map((step, index) => <li key={step} aria-current={step === order.estado ? "step" : undefined} className={index <= steps.indexOf(order.estado) ? "reached" : ""}>{orderStatus[step]}</li>)}</ol>}
      {order.reservadoHasta && ["CONFIRMADO", "LISTO"].includes(order.estado) && <p>Reserva hasta {localDate(order.reservadoHasta)}.</p>}
      {order.estado === "LISTO" && <PickupDetails pickup={retiro} />}
      <button className="text-button" type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(order.id); setCopied(order.id) } catch { setCopied("") }
      }}>{copied === order.id ? "Número copiado" : "Copiar número de pedido"}</button>
    </article>)}
  </div>
}
