"use client"

import Link from "next/link"
import { activeOffer, normalize, presentations } from "@/lib/storefront"
import { CatalogIcon } from "./catalog-icon"
import { ProductShelf, StoreError } from "./store-products"
import { useStore } from "./store-provider"

function categoryIcon(category: string) {
  const name = normalize(category)
  if (/dermo|cosmet|piel/.test(name)) return "skin"
  if (/cuidado|higiene/.test(name)) return "care"
  if (/inflamatorio|analgesico|antibiotico/.test(name)) return "relief"
  return "category"
}

export default function CatalogClient() {
  const { products, colecciones, loadError, recent, clearRecent } = useStore()
  const byId = new Map(products.map(p => [p.id, p]))
  const categories = [...new Set(products.map(p => p.categoria))]
  const offers = products.filter(p => presentations(p).some(unit => activeOffer(p, unit)))

  return <div className="shell market-home">
    <div className="market-home-lead">
      <section className="market-hero">
        <p className="market-kicker"><span /> Tu farmacia en línea</p>
        <h1>Encuentra lo que necesitas para cuidarte.</h1>
        <p>Explora el catálogo, arma tu pedido y paga al retirarlo en farmacia.</p>
        <Link className="button" href="/buscar">Explorar productos <span aria-hidden="true">›</span></Link>
        <div className="market-hero-mark" aria-hidden="true"><CatalogIcon name="plus" /></div>
      </section>
      <section className="market-featured" aria-label="Compra por categoría">
        {categories.slice(0, 3).map((category, index) =>
          <Link href={"/buscar?categoria=" + encodeURIComponent(category)} key={category} className={"market-feature tone-" + index}>
            <span><small>Compra por categoría</small><strong>{category}</strong></span>
            <span className="market-feature-icon"><CatalogIcon name={categoryIcon(category)} /></span>
            <span className="market-feature-arrow" aria-hidden="true">↗</span>
          </Link>)}
      </section>
    </div>
    <div className="market-pickup-strip">
      <span><CatalogIcon name="search" /> Busca y compara</span><span><CatalogIcon name="bag" /> Solicita tu pedido en línea</span><span><CatalogIcon name="check" /> Paga al retirar en farmacia</span>
    </div>
    <StoreError />
    {!loadError && products.length === 0 && <p className="empty">Todavía no hay productos publicados en FarmaPOS.</p>}
    <ProductShelf title="Ofertas activas" products={offers} href="/buscar?ofertas=1" offers />
    {colecciones.map(c => <ProductShelf key={c.id} title={c.titulo} products={c.productoIds.flatMap(id => byId.get(id) ?? [])} href={"/buscar?coleccion=" + c.id} />)}
    <ProductShelf title="Vistos recientemente" products={recent.flatMap(id => byId.get(id) ?? [])} clear={clearRecent} />
    <ProductShelf title="Explora los productos" products={products} href="/buscar" />
  </div>
}
