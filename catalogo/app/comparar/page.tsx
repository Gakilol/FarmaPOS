"use client"

import Link from "next/link"
import { available, factor, money, price, unitLabel } from "@/lib/storefront"
import { useStore } from "../store-provider"
import { PriceTag, PresentationSelect, ProductPhoto, StoreError } from "../store-products"

export default function ComparePage() {
  const { products, compare, setCompare, add, loadError, ready } = useStore()
  const selected = compare.flatMap(item => {
    const product = products.find(p => p.id === item.idProducto)
    return product ? [{ product, unit: item.tipoUnidad }] : []
  })
  return <div className="shell market-page">
    <div className="market-page-heading"><p className="market-kicker">Elige tu presentación</p><h1>Compara productos</h1><Link href="/buscar" className="market-inline-link">‹ Buscar productos</Link></div>
    <StoreError />
    {!loadError && (selected.length ? <div className="market-comparison">{selected.map(({ product, unit }) => <article className="market-order-panel" key={product.id}>
      <ProductPhoto product={product} /><h2><Link href={"/producto/" + product.id}>{product.nombre}</Link></h2>
      <p>{product.presentacion || product.categoria}{product.laboratorio && " · " + product.laboratorio}</p>
      <PresentationSelect product={product} unit={unit} change={value => setCompare(current => current.map(item => item.idProducto === product.id ? { ...item, tipoUnidad: value } : item))} />
      <dl><div><dt>Presentación</dt><dd>{unitLabel[unit]} · {factor(product, unit)} unidades</dd></div><div><dt>Precio por unidad</dt><dd>{factor(product, unit) > 0 ? money(price(product, unit) / factor(product, unit)) : "—"}</dd></div></dl>
      <PriceTag product={product} unit={unit} showEnd />
      <p className={available(product, unit) ? "market-instock" : "market-out"}>{available(product, unit) ? "Disponible para retiro" : "Agotado"}</p>
      <button className="button full" type="button" disabled={!ready || !available(product, unit)} onClick={() => add(product, unit)}>Añadir al carrito</button>
      <button className="text-button" type="button" onClick={() => setCompare(items => items.filter(item => item.idProducto !== product.id))}>Quitar de la comparación</button>
    </article>)}</div> : <div className="empty">Marca <strong>Comparar</strong> en los resultados para elegir hasta tres productos.</div>)}
  </div>
}
