import type { Pickup } from "@/lib/storefront"

export function PickupDetails({ pickup }: { pickup: Pickup | null }) {
  return <div className="market-pickup-details">
    <h2>Retiro en farmacia</h2>
    {pickup && <><p><strong>Dirección</strong> {pickup.direccion}</p><p><strong>Horario</strong> {pickup.horario}</p>{pickup.mapa?.startsWith("https://") && <a className="market-inline-link" href={pickup.mapa} target="_blank" rel="noreferrer">Cómo llegar ↗</a>}</>}
    <p>Paga en farmacia cuando retires tu pedido.</p>
  </div>
}
