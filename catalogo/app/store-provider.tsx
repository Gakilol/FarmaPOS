"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { available, price, units, type Line, type Product, type StoreData, type Unit } from "@/lib/storefront"

type Selection = { idProducto: number; tipoUnidad: Unit }
const cartKey = "farmapos_cart_live"
const read = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) || "null") } catch { return null }
}

function readLines(key: string): Line[] {
  const data = read(key)
  if (!Array.isArray(data)) return []
  return [...new Map<number, Line>(data.filter(l => l && Number.isSafeInteger(l.idProducto) && l.idProducto > 0 &&
    Number.isInteger(l.cantidad) && l.cantidad > 0 && l.cantidad <= 99 && units.includes(l.tipoUnidad))
    .map(l => [l.idProducto, {
      idProducto: l.idProducto, tipoUnidad: l.tipoUnidad, cantidad: l.cantidad,
      precioVisto: typeof l.precioVisto === "number" && Number.isFinite(l.precioVisto) ? l.precioVisto : undefined,
    }])).values()].slice(0, 20)
}

function readIds(key: string) {
  const data = read(key)
  return Array.isArray(data) ? data.filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 8) as number[] : []
}

type Store = StoreData & {
  loadError: string; ready: boolean; cart: Line[]; saved: Line[]; recent: number[]; compare: Selection[]; feedback: string
  setCart: React.Dispatch<React.SetStateAction<Line[]>>; setSaved: React.Dispatch<React.SetStateAction<Line[]>>
  setCompare: React.Dispatch<React.SetStateAction<Selection[]>>; setFeedback: (message: string) => void
  recordView: (id: number) => void; clearRecent: () => void
  add: (product: Product, unit: Unit, quantity?: number) => void
  refresh: () => Promise<StoreData | null>
}
const Context = createContext<Store | null>(null)

export function StoreProvider({ initial, initialError, children }: { initial: StoreData; initialError: string; children: ReactNode }) {
  const [data, setData] = useState(initial)
  const [loadError, setLoadError] = useState(initialError)
  const [ready, setReady] = useState(false)
  const [cart, setCart] = useState<Line[]>([])
  const [saved, setSaved] = useState<Line[]>([])
  const [recent, setRecent] = useState<number[]>([])
  const [compare, setCompare] = useState<Selection[]>([])
  const [feedback, setFeedback] = useState("")

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCart(readLines(cartKey))
      setSaved(readLines("farmapos_saved"))
      setRecent(readIds("farmapos_recent"))
      setReady(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(cartKey, JSON.stringify(cart))
      localStorage.setItem("farmapos_saved", JSON.stringify(saved))
      localStorage.setItem("farmapos_recent", JSON.stringify(recent))
    } catch { /* The store remains usable with browser storage disabled. */ }
  }, [cart, ready, recent, saved])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(""), 4500)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const recordView = useCallback((id: number) => setRecent(ids => [id, ...ids.filter(x => x !== id)].slice(0, 8)), [])

  function add(product: Product, unit: Unit, quantity = 1) {
    const max = available(product, unit)
    if (!ready || !max || loadError) return
    const existing = cart.find(l => l.idProducto === product.id)
    if (!existing && cart.length >= 20) { setFeedback("Tu carrito admite hasta 20 productos."); return }
    if (existing?.tipoUnidad === unit && existing.cantidad >= max) { setFeedback("Ya tienes la cantidad disponible de " + product.nombre + "."); return }
    setCart(lines => {
      const current = lines.find(l => l.idProducto === product.id)
      const line = { idProducto: product.id, tipoUnidad: unit, cantidad: Math.min(max, (current?.tipoUnidad === unit ? current.cantidad : 0) + quantity), precioVisto: current?.tipoUnidad === unit ? current.precioVisto ?? price(product, unit) : price(product, unit) }
      return current ? lines.map(l => l.idProducto === product.id ? line : l) : [...lines, line]
    })
    setFeedback(existing && existing.tipoUnidad !== unit ? "Presentación actualizada en tu carrito." : product.nombre + " añadido al carrito.")
  }

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/gateway/products", { cache: "no-store" })
      const result = await response.json()
      if (!response.ok || !Array.isArray(result.products)) throw new Error()
      const next: StoreData = { products: result.products, colecciones: result.colecciones ?? [], retiro: result.retiro ?? null }
      setData(next)
      setLoadError("")
      return next
    } catch {
      setData({ products: [], colecciones: [], retiro: null })
      setLoadError("No pudimos consultar los productos de FarmaPOS en este momento.")
      return null
    }
  }, [])

  return <Context.Provider value={{ ...data, loadError, ready, cart, saved, recent, compare, feedback, setCart, setSaved, setCompare, setFeedback, recordView, clearRecent: () => setRecent([]), add, refresh }}>{children}</Context.Provider>
}

export function useStore() {
  const store = useContext(Context)
  if (!store) throw new Error("StoreProvider is missing")
  return store
}
