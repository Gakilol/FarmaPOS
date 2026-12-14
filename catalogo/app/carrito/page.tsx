"use client"

import Link from "next/link"
import { useEffect } from "react"
import { available, money, price, unitLabel, type Line, type Product } from "@/lib/storefront"
import { ProductPhoto, StoreError } from "../store-products"
import { useStore } from "../store-provider"

function validLine(line: Line, product?: Product) {
  return product && available(product, line.tipoUnidad) >= line.cantidad
}

export default function CartPage() {
  const { cart, saved, products, ready, loadError, setCart, setSaved, refresh, setFeedback } = useStore()
  useEffect(() => { void refresh() }, [refresh])
  const byId = new Map(products.map(p => [p.id, p]))
  const total = cart.reduce((sum, l) => sum + (byId.has(l.idProducto) ? price(byId.get(l.idProducto)!, l.tipoUnidad) * l.cantidad : 0), 0)
  const changed = cart.some(l => byId.has(l.idProducto) && l.precioVisto !== undefined && l.precioVisto !== price(byId.get(l.idProducto)!, l.tipoUnidad))
  const invalid = cart.some(l => !validLine(l, byId.get(l.idProducto)))
  function update(line: Line, changes: Partial<Line>) {
    setCart(items => items.map(l => l.idProducto === line.idProducto ? { ...l, ...changes } : l))
  }
  function move(line: Line, restore: boolean) {
    const product = byId.get(line.idProducto)
    if (restore && (!validLine(line, product) || (!cart.some(l => l.idProducto === line.idProducto) && cart.length >= 20))) {
      setFeedback("Revisa la disponibilidad y el límite de 20 productos en tu carrito.")
      return
    }
    const source = restore ? setSaved : setCart
    const target = restore ? setCart : setSaved
    source(items => items.filter(item => item.idProducto !== line.idProducto))
    target(items => [line, ...items.filter(item => item.idProducto !== line.idProducto)].slice(0, 20))
  }

  return <div className="shell market-page"><div className="market-page-heading"><p className="market-kicker">Tu compra</p><h1>Carrito</h1></div>
    <StoreError />
    {!ready ? <p>Cargando tu carrito…</p> : <div className="market-checkout-layout">
      <section className="market-shelf" aria-label="Productos en el carrito">
        {cart.length === 0 && <div className="empty"><p>Tu carrito está vacío.</p><Link className="button" href="/buscar">Explorar productos</Link></div>}
        {cart.map(line => {
          const p = byId.get(line.idProducto)
          const max = p ? available(p, line.tipoUnidad) : 0
          const current = p ? price(p, line.tipoUnidad) : 0
          return <article className="market-cart-line" key={line.idProducto}>
            {p && <ProductPhoto product={p} />}
            <div><h2>{p ? <Link href={"/producto/" + p.id}>{p.nombre}</Link> : "Producto no disponible"}</h2><p>{unitLabel[line.tipoUnidad]}{p && " · " + money(current)}</p>
              {p && line.precioVisto !== undefined && line.precioVisto !== current && <p className="market-out">El precio cambió de {money(line.precioVisto)} a {money(current)}.</p>}
              {(!p || max < line.cantidad) && <p className="market-out">{max > 0 ? "Solo hay " + max + " disponibles. Ajusta la cantidad." : "Esta presentación ya no está disponible."}</p>}
              <div className="market-line-actions">
                {!!max && <label>Cant. <input aria-label={"Cantidad de " + p?.nombre} type="number" min="1" max={max} value={line.cantidad} onChange={e => update(line, { cantidad: Math.max(1, Math.min(max, Number.parseInt(e.target.value) || 1)) })} /></label>}
                <button type="button" className="text-button" onClick={() => move(line, false)}>Guardar para después</button>
                <button type="button" className="text-button" onClick={() => setCart(items => items.filter(l => l.idProducto !== line.idProducto))}>Quitar</button>
              </div>
            </div>{p && <strong>{money(current * line.cantidad)}</strong>}
          </article>
        })}
        {saved.length > 0 && <section className="market-saved"><h2>Guardados para después</h2>{saved.map(l => {
          const p = byId.get(l.idProducto)
          return <div key={l.idProducto}><span>{p?.nombre || "Producto no disponible"} · {unitLabel[l.tipoUnidad]}</span><button type="button" className="text-button" disabled={!validLine(l, p)} onClick={() => move(l, true)}>Mover al carrito</button><button type="button" className="text-button" onClick={() => setSaved(items => items.filter(item => item.idProducto !== l.idProducto))}>Quitar</button></div>
        })}</section>}
      </section>
      <aside className="market-order-panel"><h2>Resumen</h2><p>{cart.reduce((sum, l) => sum + l.cantidad, 0)} artículos</p><div className="cart-total"><span>Subtotal</span><strong>{money(total)}</strong></div>
        {changed && <button type="button" className="button secondary full" onClick={() => setCart(items => items.map(l => ({ ...l, precioVisto: byId.has(l.idProducto) ? price(byId.get(l.idProducto)!, l.tipoUnidad) : l.precioVisto })))}>Aceptar precios actualizados</button>}
        {cart.length > 0 && !invalid && !changed && !loadError ? <Link href="/confirmar" className="button full">Continuar al pedido</Link> : <button className="button full" disabled>Continuar al pedido</button>}
        <p className="muted">Reserva en línea. Paga cuando retires tu pedido.</p>
      </aside>
    </div>}
  </div>
}
