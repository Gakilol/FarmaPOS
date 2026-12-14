"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { activeOffer, available, factor, localDate, money, presentations, price, regularPrice, unitLabel, type Product, type Unit } from "@/lib/storefront"
import { CatalogIcon } from "./catalog-icon"
import { useStore } from "./store-provider"

export function ProductPhoto({ product, className = "" }: { product: Product; className?: string }) {
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const image = product.imagen === failedImage ? null : product.imagen
  return <div className={"market-photo " + (image ? "" : "market-photo-empty ") + className}>
    {image ? <Image src={image} alt={product.nombre} width={400} height={300} unoptimized onError={() => setFailedImage(image)} />
      : <span className="market-photo-placeholder"><CatalogIcon name="photo" width={26} height={26} /><span>Foto pendiente</span></span>}
  </div>
}

export function PriceTag({ product, unit, showEnd = false }: { product: Product; unit: Unit; showEnd?: boolean }) {
  const offer = activeOffer(product, unit)
  return <div className="market-price">
    <strong>{money(price(product, unit))}</strong><span> / {unitLabel[unit].toLowerCase()}</span>
    {offer && <div><del>{money(regularPrice(product, unit))}</del> <span className="market-pill offer">Oferta</span>{showEnd && <small>Válida hasta {localDate(offer.fin)}</small>}</div>}
  </div>
}

export function PresentationSelect({ product, unit, change }: { product: Product; unit: Unit; change: (u: Unit) => void }) {
  return <select aria-label={"Presentación de " + product.nombre} value={unit} onChange={e => change(e.target.value as Unit)}>
    {presentations(product).map(option => <option key={option} value={option}>{unitLabel[option]}{option !== "UNIDAD" && " · " + factor(product, option) + " unidades"}</option>)}
  </select>
}

export function ProductCard({ product, initialUnit, back, compareEnabled = true }: { product: Product; initialUnit?: Unit; back?: string; compareEnabled?: boolean }) {
  const [selection, setSelection] = useState<{ unit: Unit; initial?: Unit } | null>(null)
  const unit = (selection?.initial === initialUnit ? selection?.unit : undefined) ?? initialUnit ?? presentations(product)[0] ?? "UNIDAD"
  const { add, compare, setCompare, setFeedback, ready } = useStore()
  const active = compare.some(x => x.idProducto === product.id)
  const href = "/producto/" + product.id + (back ? "?volver=" + encodeURIComponent(back) : "")
  const inStock = available(product, unit) > 0
  const rating = product.valoracion
  return <article className="market-product">
    <Link href={href} tabIndex={-1} aria-hidden="true"><ProductPhoto product={product} /></Link>
    <div className="market-product-body">
      <small className="market-label">{product.laboratorio || product.categoria}</small>
      <h3><Link href={href}>{product.nombre}</Link></h3>
      {product.presentacion && <p className="muted">{product.presentacion}</p>}
      {rating && <p className="market-rating"><span aria-hidden="true">★</span> {rating.promedio.toFixed(1)} <span className="muted">({rating.total})</span></p>}
      <div className="market-product-action">
        <PriceTag product={product} unit={unit} />
        <p className={inStock ? "market-instock" : "market-out"}>{inStock ? "Disponible para retiro" : "Agotado"}</p>
        {presentations(product).length > 1 && <PresentationSelect product={product} unit={unit} change={value => {
          setSelection({ unit: value, initial: initialUnit })
          if (active) setCompare(current => current.map(item => item.idProducto === product.id ? { ...item, tipoUnidad: value } : item))
        }} />}
        <button type="button" className="button full" disabled={!inStock || !ready} onClick={() => add(product, unit)}>Añadir al carrito</button>
        {compareEnabled && <label className="market-compare-check"><input type="checkbox" checked={active} onChange={() => {
          if (active) setCompare(current => current.filter(x => x.idProducto !== product.id))
          else if (compare.length < 3) setCompare(current => [...current, { idProducto: product.id, tipoUnidad: unit }])
          else setFeedback("Puedes comparar hasta tres productos.")
        }} /> Comparar</label>}
      </div>
    </div>
  </article>
}

export function ProductShelf({ title, products, href, clear, offers = false }: { title: string; products: Product[]; href?: string; clear?: () => void; offers?: boolean }) {
  if (!products.length) return null
  return <section className="market-shelf">
    <div className="market-section-title"><h2>{title}</h2>{href && <Link href={href}>Ver todo <span aria-hidden="true">›</span></Link>}{clear && <button type="button" className="text-button" onClick={clear}>Borrar historial</button>}</div>
    <div className="market-grid">{products.slice(0, 6).map(p => <ProductCard key={p.id} product={p} initialUnit={offers ? presentations(p).find(u => activeOffer(p, u)) : undefined} compareEnabled={false} />)}</div>
  </section>
}

export function StoreError() {
  const { loadError, refresh } = useStore()
  if (!loadError) return null
  return <div className="notice error" role="alert">{loadError} <button type="button" className="text-button" onClick={() => void refresh()}>Volver a intentar</button></div>
}

export function CompareBar() {
  const { compare, setCompare } = useStore()
  if (!compare.length) return null
  return <aside className="market-compare-bar" aria-label="Productos para comparar"><strong>{compare.length} de 3 para comparar</strong><button type="button" className="text-button" onClick={() => setCompare([])}>Limpiar</button><Link className="button" href="/comparar">Comparar</Link></aside>
}
