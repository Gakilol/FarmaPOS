"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { activeOffer, available, correction, normalize, presentations, price, relevance, unitLabel, units, type Product, type Unit } from "@/lib/storefront"
import { ProductCard, StoreError } from "../store-products"
import { useStore } from "../store-provider"

const pageSize = 18

export default function ResultsPage() {
  const { products, colecciones, loadError } = useStore()
  const params = useSearchParams()
  const [open, setOpen] = useState(false)
  const query = (params.get("q") || "").slice(0, 120)
  const category = params.get("categoria") || ""
  const laboratory = params.get("laboratorio") || ""
  const unit = units.find(u => u === params.get("presentacion"))
  const inStock = params.get("stock") === "1"
  const offers = params.get("ofertas") === "1"
  const order = params.get("orden") || ""
  const collection = colecciones.find(c => String(c.id) === params.get("coleccion"))
  const min = Math.max(0, Number(params.get("desde")) || 0)
  const max = params.get("hasta") ? Math.max(0, Number(params.get("hasta")) || 0) : Infinity
  const productUnit = (p: Product): Unit => unit ?? (offers ? presentations(p).find(u => activeOffer(p, u)) : undefined) ?? presentations(p)[0] ?? "UNIDAD"
  const scope = products.filter(p => !collection || collection.productoIds.includes(p.id))
  const matches = scope.map(p => ({ p, score: relevance(p, query) })).filter(entry => entry.score > 0)
  const categories = [...new Set(matches.map(({ p }) => p.categoria))].sort((a, b) => a.localeCompare(b, "es"))
  const labs = [...new Set(matches.flatMap(({ p }) => p.laboratorio || []))].sort((a, b) => a.localeCompare(b, "es"))
  const results = matches.filter(({ p }) => {
    const selected = productUnit(p)
    const current = price(p, selected)
    return (!category || p.categoria === category) && (!laboratory || p.laboratorio === laboratory) &&
      (!unit || presentations(p).includes(unit)) && (!inStock || available(p, selected) > 0) &&
      (!offers || !!activeOffer(p, selected)) && current >= min && current <= max
  }).sort((a, b) => {
    if (order === "menor") return price(a.p, productUnit(a.p)) - price(b.p, productUnit(b.p))
    if (order === "mayor") return price(b.p, productUnit(b.p)) - price(a.p, productUnit(a.p))
    if (order === "valoracion") return (b.p.valoracion?.promedio || 0) - (a.p.valoracion?.promedio || 0) || b.score - a.score
    if (order === "nombre") return a.p.nombre.localeCompare(b.p.nombre, "es")
    return b.score - a.score
  })
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize))
  const page = Math.max(1, Math.min(pageCount, Math.floor(Number(params.get("pagina")) || 1)))
  const start = (page - 1) * pageSize
  const suggestion = normalize(query) && !matches.length ? correction(scope, query) : ""
  const selection = [
    ["categoria", category], ["laboratorio", laboratory], ["presentacion", unit ? unitLabel[unit] : ""],
    ["stock", inStock ? "Solo disponibles" : ""], ["ofertas", offers ? "En oferta" : ""],
    ["desde", min ? "Desde C$" + min : ""], ["hasta", Number.isFinite(max) ? "Hasta C$" + max : ""],
  ].filter(([, label]) => label)
  const currentHref = "/buscar?" + params.toString()
  const resetHref = "/buscar?" + new URLSearchParams({ ...(query ? { q: query } : {}), ...(collection ? { coleccion: String(collection.id) } : {}) })

  function href(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString())
    next.delete("pagina")
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    return "/buscar?" + next
  }

  function filter(changes: Record<string, string>) {
    window.history.pushState(null, "", href(changes))
  }

  return <div className="shell market-results">
    <div className="market-results-top">
      <div><p className="market-kicker">Catálogo de farmacia</p><h1>{query ? "Resultados para “" + query + "”" : category || collection?.titulo || (offers ? "Ofertas activas" : "Todos los productos")}</h1>
        {!loadError && <p role="status">{results.length ? (start + 1) + "–" + Math.min(start + pageSize, results.length) + " de " + results.length : "0"} resultados</p>}</div>
      <label>Ordenar por <select value={order} onChange={e => filter({ orden: e.target.value })}><option value="">Relevancia</option><option value="menor">Precio menor</option><option value="mayor">Precio mayor</option><option value="valoracion">Mejor valoración</option><option value="nombre">Nombre A–Z</option></select></label>
    </div>
    <StoreError />
    {!loadError && <>
      <button type="button" className="button secondary market-filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Filtros{selection.length > 0 && " (" + selection.length + ")"}</button>
      <div className="market-results-layout">
        <aside className={"market-filters " + (open ? "is-open" : "")} aria-label="Filtros">
          <h2>Filtrar resultados</h2>
          <fieldset><legend>Disponibilidad</legend><label><input type="checkbox" checked={inStock} onChange={() => filter({ stock: inStock ? "" : "1" })} /> Solo disponibles para retiro</label><label><input type="checkbox" checked={offers} onChange={() => filter({ ofertas: offers ? "" : "1" })} /> Solo ofertas</label></fieldset>
          <fieldset><legend>Categoría</legend><select aria-label="Filtrar por categoría" value={category} onChange={e => filter({ categoria: e.target.value })}><option value="">Todas</option>{[...new Set([...categories, ...(category ? [category] : [])])].map(c => <option key={c}>{c}</option>)}</select></fieldset>
          {Boolean(labs.length || laboratory) && <fieldset><legend>Marca o laboratorio</legend><select aria-label="Marca o laboratorio" value={laboratory} onChange={e => filter({ laboratorio: e.target.value })}><option value="">Todos</option>{[...new Set([...labs, ...(laboratory ? [laboratory] : [])])].map(l => <option key={l}>{l}</option>)}</select></fieldset>}
          <fieldset><legend>Presentación</legend><select aria-label="Filtrar por presentación" value={unit ?? ""} onChange={e => filter({ presentacion: e.target.value })}><option value="">Todas</option>{units.map(u => <option value={u} key={u}>{unitLabel[u]}</option>)}</select></fieldset>
          <form key={min + ":" + max} onSubmit={e => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            filter({ desde: String(form.get("desde") || ""), hasta: String(form.get("hasta") || "") })
          }}><fieldset><legend>Precio en córdobas</legend><div className="market-range"><label>Desde<input name="desde" type="number" min="0" step=".01" defaultValue={min || ""} /></label><label>Hasta<input name="hasta" type="number" min="0" step=".01" defaultValue={Number.isFinite(max) ? max : ""} /></label></div><button type="submit" className="button secondary full">Aplicar precio</button></fieldset></form>
        </aside>
        <section aria-label="Resultados de productos">
          {!!selection.length && <div className="market-filter-tags">{selection.map(([key, label]) => <Link scroll={false} key={key} href={href({ [key]: "" })} aria-label={"Quitar filtro " + label}>{label} ×</Link>)}<Link href={resetHref} scroll={false}>Limpiar filtros</Link></div>}
          {suggestion && <p>¿Quisiste decir <Link className="text-button" href={href({ q: suggestion })}>{suggestion}</Link>?</p>}
          {!results.length && <div className="empty"><strong>No encontramos productos.</strong><p>Prueba otro nombre o ajusta los filtros de búsqueda.</p><Link href="/buscar" className="text-button">Ver todos los productos</Link></div>}
          <div className="market-grid results-grid">{results.slice(start, start + pageSize).map(({ p }) => <ProductCard key={p.id} product={p} initialUnit={productUnit(p)} back={currentHref} />)}</div>
          {pageCount > 1 && <nav className="market-pagination" aria-label="Páginas de resultados">{page > 1 && <Link className="button secondary" href={href({ pagina: String(page - 1) })}>Anterior</Link>}<span>Página {page} de {pageCount}</span>{page < pageCount && <Link className="button secondary" href={href({ pagina: String(page + 1) })}>Siguiente</Link>}</nav>}
        </section>
      </div>
    </>}
  </div>
}
