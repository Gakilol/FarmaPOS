"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
import { available, factor, localDate, presentations, unitLabel, type Unit } from "@/lib/storefront"
import { PriceTag, PresentationSelect, ProductPhoto, ProductShelf, StoreError } from "../../store-products"
import { useStore } from "../../store-provider"

type Review = { id: number; estrellas: number; comentario: string; createdAt: string }

export function ProductDetail({ id, back }: { id: number; back: string }) {
  const { products, loadError, recordView, ready, add } = useStore()
  const product = products.find(p => p.id === id)
  const [choice, setChoice] = useState<Unit | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [reviewError, setReviewError] = useState(false)
  const [message, setMessage] = useState("")
  const [access, setAccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const productId = product?.id

  useEffect(() => {
    if (ready && productId !== undefined) recordView(productId)
  }, [ready, productId, recordView])

  useEffect(() => {
    if (productId === undefined) return
    const controller = new AbortController()
    fetch("/api/gateway/reviews/" + productId, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      setReviews((await response.json()).reviews)
    }).catch(() => { if (!controller.signal.aborted) setReviewError(true) })
    return () => controller.abort()
  }, [productId])

  if (loadError) return <div className="shell market-page"><StoreError /></div>
  if (!product) return <div className="shell market-page"><h1>Producto no disponible</h1><Link href={back} className="button">Volver a los productos</Link></div>
  const options = presentations(product)
  const unit = choice && options.includes(choice) ? choice : options[0] || "UNIDAD"
  const stock = available(product, unit)

  async function submit(path: "restock" | "reviews", body: object) {
    setBusy(true)
    setMessage("")
    setAccess(false)
    try {
      const response = await fetch("/api/gateway/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productoId: id, ...body }) })
      const data = await response.json()
      if (response.status === 401 || (path === "restock" && response.status === 403)) setAccess(true)
      if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud")
      setMessage(path === "restock" ? "Te avisaremos por correo cuando vuelva esta presentación." : "Reseña recibida. Aparecerá cuando se apruebe.")
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo completar la solicitud") }
    finally { setBusy(false) }
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void submit("reviews", { estrellas: Number(form.get("rating")), comentario: String(form.get("comment") || "") })
  }

  return <div className="shell market-page">
    <nav className="market-breadcrumb" aria-label="Ubicación"><Link href={back}>‹ Volver a los resultados</Link><span aria-hidden="true">/</span><Link href={"/buscar?categoria=" + encodeURIComponent(product.categoria)}>{product.categoria}</Link></nav>
    <div className="market-detail">
      <ProductPhoto product={product} className="detail-photo" />
      <section className="market-detail-info">
        <p className="market-kicker">{product.laboratorio || product.categoria}</p><h1>{product.nombre}</h1>
        {product.presentacion && <p className="market-detail-format">{product.presentacion}</p>}
        {product.valoracion && <a href="#resenas" className="market-rating">★ {product.valoracion.promedio.toFixed(1)} · {product.valoracion.total} reseñas</a>}
        <h2>Sobre el producto</h2>
        <p>{product.descripcion || "Consulta las presentaciones disponibles para retiro en farmacia."}</p>
      </section>
      <aside className="market-order-panel" aria-label="Elegir presentación">
        <PriceTag product={product} unit={unit} showEnd />
        <p className={stock ? "market-instock" : "market-out"}>{stock ? "Disponible para retiro" : "Agotado en esta presentación"}</p>
        {!!options.length && <><label className="field">Presentación</label><PresentationSelect product={product} unit={unit} change={value => { setChoice(value); setQuantity(1); setMessage("") }} /></>}
        {unit !== "UNIDAD" && <small>{factor(product, unit)} unidades por {unitLabel[unit].toLowerCase()}</small>}
        {stock > 0 ? <>
          <label className="field">Cantidad<input type="number" min="1" max={stock} value={Math.min(quantity, stock)} onChange={e => setQuantity(Math.max(1, Math.min(stock, Number.parseInt(e.target.value) || 1)))} /></label>
          <button type="button" className="button full" disabled={!ready} onClick={() => add(product, unit, Math.min(quantity, stock))}>Añadir al carrito</button>
          <Link className="market-inline-link" href="/carrito">Ver carrito</Link>
        </> : !!options.length && <button type="button" className="button secondary full" disabled={busy} onClick={() => void submit("restock", { presentacion: unit })}>Avísame cuando vuelva</button>}
        <p className="muted">Paga al retirar en farmacia.</p>
      </aside>
    </div>
    {(message || access) && <div className="notice" role="status">{message} {access && <Link className="text-button" href={"/acceso?next=" + encodeURIComponent("/producto/" + id)}>Entrar o verificar correo</Link>}</div>}
    <section id="resenas" className="market-shelf">
      <div className="market-section-title"><h2>Reseñas de clientes</h2></div>
      {reviewError ? <p>Las reseñas no están disponibles en este momento.</p> : reviews === null ? <p>Cargando reseñas…</p> : reviews.length ? reviews.map(r => <article key={r.id} className="history-item"><strong className="market-rating" aria-label={r.estrellas + " de 5 estrellas"}>{"★".repeat(r.estrellas)}{"☆".repeat(5 - r.estrellas)}</strong><span className="market-review-meta">Compra verificada · {localDate(r.createdAt)}</span><p>{r.comentario}</p></article>) : <p>Aún no hay reseñas publicadas.</p>}
      <details className="market-write-review"><summary>Escribir una reseña de tu compra</summary><form onSubmit={review}><label className="field">Valoración<select required name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} de 5</option>)}</select></label><label className="field">Comentario<textarea name="comment" minLength={5} maxLength={500} rows={3} required /></label><button className="button" disabled={busy}>Enviar reseña</button>{message && <p role="status">{message}</p>}{access && <Link className="text-button" href={"/acceso?next=" + encodeURIComponent("/producto/" + id)}>Entrar a mi cuenta</Link>}</form></details>
    </section>
    <ProductShelf title="También en esta categoría" products={products.filter(p => p.id !== product.id && p.categoria === product.categoria)} href={"/buscar?categoria=" + encodeURIComponent(product.categoria)} />
  </div>
}
