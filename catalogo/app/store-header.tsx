"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, type FormEvent } from "react"
import { CatalogIcon } from "./catalog-icon"
import { useStore } from "./store-provider"
import { money, price, relevance, unitLabel } from "@/lib/storefront"

export function StoreHeader() {
  const router = useRouter()
  const params = useSearchParams()
  const [input, setInput] = useState<{ value: string; initial: string } | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<{ value: string; initial: string } | null>(null)
  const [show, setShow] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const [openCart, setOpenCart] = useState(false)
  const [openCategories, setOpenCategories] = useState(false)
  const { products, cart, feedback } = useStore()
  const initial = params.get("q") || ""
  const initialCategory = params.get("categoria") || ""
  const query = input?.initial === initial ? input.value : initial
  const category = selectedCategory?.initial === initialCategory ? selectedCategory.value : initialCategory
  const categories = [...new Set(products.map(p => p.categoria))].sort((a, b) => a.localeCompare(b, "es"))
  const suggestions = query.trim().length >= 2 ? [
    ...products.filter(p => !category || p.categoria === category).map(p => ({ name: p.nombre, score: relevance(p, query) })).filter(p => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 5).map(p => ({ value: p.name, category })),
    ...categories.filter(c => !category && c.toLowerCase().includes(query.toLowerCase())).slice(0, 2).map(c => ({ value: "", category: c })),
  ] : []
  const open = show && suggestions.length > 0
  const count = cart.reduce((sum, line) => sum + line.cantidad, 0)

  function navigate(value: string, selected: string) {
    const search = new URLSearchParams()
    if (value.trim()) search.set("q", value.trim())
    if (selected) search.set("categoria", selected)
    setShow(false)
    setHighlight(-1)
    setInput(null)
    setSelectedCategory(null)
    router.push("/buscar?" + search)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    const choice = open ? suggestions[highlight] : undefined
    navigate(choice?.value ?? query, choice?.category ?? category)
  }

  return <header className="market-header">
    <div className="shell market-top">
      <Link href="/" className="brand market-brand" aria-label="FarmaPOS Catálogo, inicio"><span className="brand-mark"><CatalogIcon name="plus" /></span><span>FarmaPOS<small>Catálogo de farmacia</small></span></Link>
      <form role="search" className="market-search" onSubmit={submit} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setShow(false) }}>
        <select aria-label="Categoría de búsqueda" value={category} onChange={e => { setSelectedCategory({ value: e.target.value, initial: initialCategory }); setHighlight(-1) }}><option value="">Todas</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
        <input type="search" role="combobox" aria-label="Busca un producto" aria-expanded={open} aria-controls={open ? "market-suggestions" : undefined} aria-autocomplete="list" aria-activedescendant={open && highlight >= 0 ? "market-suggestion-" + highlight : undefined}
          value={query} placeholder="Busca productos, marcas o presentaciones" maxLength={120} autoComplete="off"
          onFocus={() => setShow(true)} onChange={e => { setInput({ value: e.target.value, initial }); setShow(true); setHighlight(-1) }}
          onKeyDown={e => {
            if (e.key === "Escape") { setShow(false); setHighlight(-1) }
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions.length) {
              e.preventDefault()
              setShow(true)
              setHighlight(current => e.key === "ArrowDown" ? (current + 1) % suggestions.length : current <= 0 ? suggestions.length - 1 : current - 1)
            }
          }} />
        <button type="submit" aria-label="Buscar"><CatalogIcon name="search" /></button>
        {open && <ul id="market-suggestions" role="listbox" aria-label="Sugerencias de búsqueda">{suggestions.map((item, index) => <li key={item.value || item.category} id={"market-suggestion-" + index} role="option" aria-selected={index === highlight} onMouseDown={e => e.preventDefault()} onClick={() => navigate(item.value, item.category)}><CatalogIcon name="search" />{item.value || item.category}{!item.value && <small>Categoría</small>}</li>)}</ul>}
      </form>
      <nav className="market-actions" aria-label="Principal">
        <Link href="/cuenta">Mi cuenta</Link><Link href="/pedidos">Mis pedidos</Link>
        <div className="market-cart" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpenCart(false) }} onKeyDown={e => { if (e.key === "Escape") setOpenCart(false) }}>
          <button type="button" aria-expanded={openCart} onClick={() => setOpenCart(!openCart)}><CatalogIcon name="bag" /><span>Carrito</span><b>{count}</b></button>
          {openCart && <div className="market-popover"><strong>Tu carrito</strong>{cart.length ? <ul>{cart.slice(0, 4).map(l => {
            const p = products.find(x => x.id === l.idProducto)
            return <li key={l.idProducto}>{l.cantidad} × {p?.nombre ?? "Producto no disponible"} <small>{unitLabel[l.tipoUnidad]}{p && " · " + money(price(p, l.tipoUnidad) * l.cantidad)}</small></li>
          })}</ul> : <p>Tu carrito está vacío.</p>}<Link className="button full" href="/carrito" onClick={() => setOpenCart(false)}>Ver carrito</Link></div>}
        </div>
      </nav>
    </div>
    <div className="market-nav"><nav className="shell market-nav-row" aria-label="Categorías">
      <div className="market-category-menu" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpenCategories(false) }} onKeyDown={e => { if (e.key === "Escape") setOpenCategories(false) }}>
        <button type="button" aria-expanded={openCategories} onClick={() => setOpenCategories(!openCategories)}><span aria-hidden="true">☰</span> Todas las categorías</button>
        {openCategories && <div className="market-popover"><Link onClick={() => setOpenCategories(false)} href="/buscar">Todos los productos</Link>{categories.map(c => <Link onClick={() => setOpenCategories(false)} key={c} href={"/buscar?categoria=" + encodeURIComponent(c)}>{c}</Link>)}</div>}
      </div>
      <div className="market-category-links">{categories.slice(0, 7).map(c => <Link key={c} href={"/buscar?categoria=" + encodeURIComponent(c)}>{c}</Link>)}{products.some(p => Object.values(p.ofertas || {}).some(o => Date.parse(o.fin) > Date.now())) && <Link href="/buscar?ofertas=1">Ofertas</Link>}</div>
    </nav></div>
    <div role="status" aria-live="polite" className={feedback ? "market-feedback" : "sr-only"}>{feedback}</div>
  </header>
}
