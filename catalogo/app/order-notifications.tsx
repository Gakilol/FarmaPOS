"use client"

import { useEffect, useState } from "react"

type OrderStatus = { id: string; estado: string; listoEn: string | null; reservadoHasta: string | null }

/** El servidor resuelve la cuenta o la cookie privada del invitado. */
export default function OrderNotifications() {
  const [orders, setOrders] = useState<OrderStatus[]>([])
  const [dismissed, setDismissed] = useState<string[]>([])
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    let fetching = false
    const controller = new AbortController()
    async function refresh() {
      if (document.visibilityState === "hidden" || fetching) return
      fetching = true
      try {
        const response = await fetch("/api/gateway/notifications", { cache: "no-store", signal: controller.signal })
        if (!response.ok) throw new Error("No se pudo actualizar el estado de los pedidos.")
        const data = await response.json()
        if (active) {
          setOrders(data.orders || []); setError("")
          try {
            const saved: unknown = JSON.parse(localStorage.getItem("farmapos_order_notices_v1") || "[]")
            setDismissed(Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string") : [])
          } catch { setDismissed([]) }
        }
      } catch {
        if (active) setError("No se pudo actualizar el estado de los pedidos. Reintentaremos automáticamente.")
      } finally { fetching = false }
    }
    void refresh()
    const interval = window.setInterval(() => void refresh(), 15000)
    const onRefresh = () => void refresh()
    window.addEventListener("focus", onRefresh)
    window.addEventListener("farmapos-order-created", onRefresh)
    document.addEventListener("visibilitychange", onRefresh)
    return () => {
      active = false; controller.abort(); window.clearInterval(interval)
      window.removeEventListener("focus", onRefresh); window.removeEventListener("farmapos-order-created", onRefresh)
      document.removeEventListener("visibilitychange", onRefresh)
    }
  }, [])

  const ready = orders.filter(o => o.estado === "LISTO" && !dismissed.includes(`${o.id}:${o.listoEn}`))
  function dismiss(o: OrderStatus) {
    const next = [...dismissed, `${o.id}:${o.listoEn}`].slice(-100)
    setDismissed(next)
    try { localStorage.setItem("farmapos_order_notices_v1", JSON.stringify(next)) } catch { /* El aviso también puede cerrarse sin almacenamiento. */ }
  }
  if (!ready.length && !error) return null
  return <section className="shell order-notifications" aria-label="Avisos de tus pedidos">
    {error && <p className="notice" role="status">{error}</p>}
    {ready.map(o => <div className="notice success" key={o.id} role="status" aria-live="polite"><div className="history-item-top"><strong>Tu pedido está listo para entregar</strong><button type="button" className="text-button" aria-label={`Cerrar aviso del pedido ${o.id}`} onClick={() => dismiss(o)}>Entendido</button></div><p className="order-code">Pedido {o.id}</p><p>Puedes pasar a retirarlo a la farmacia.{o.reservadoHasta ? ` Reserva hasta ${new Date(o.reservadoHasta).toLocaleString("es-NI", { timeZone: "America/Managua" })}.` : ""}</p></div>)}
  </section>
}
