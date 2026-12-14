export const units = ["UNIDAD", "BLISTER", "CAJA"] as const
export type Unit = typeof units[number]
export const unitLabel = { UNIDAD: "Unidad", BLISTER: "Blíster", CAJA: "Caja" }
export type Offer = { precio: number; fin: string }
export type Product = {
  id: number; nombre: string; descripcion: string | null; categoria: string; imagen: string | null
  laboratorio?: string | null; presentacion?: string; disponible: number
  precioUnidad: number; precioBlister: number | null; precioCaja: number | null
  unidadesPorBlister: number | null; unidadesPorCaja: number | null
  ofertas?: Partial<Record<Unit, Offer>>
  valoracion?: { promedio: number; total: number }
}
export type Pickup = { direccion: string; horario: string; mapa: string | null }
export type Collection = { id: number; titulo: string; productoIds: number[] }
export type StoreData = { products: Product[]; colecciones: Collection[]; retiro: Pickup | null }
export type Line = { idProducto: number; tipoUnidad: Unit; cantidad: number; precioVisto?: number }
export const money = (value: number) => "C$" + value.toFixed(2)
export const localDate = (value: string) => new Date(value).toLocaleString("es-NI", { timeZone: "America/Managua", dateStyle: "medium", timeStyle: "short" })
export const orderStatus: Record<string, string> = { SOLICITADO: "Solicitado", CONFIRMADO: "Confirmado", LISTO: "Listo para retirar", ENTREGADO: "Retirado", CANCELADO: "Cancelado", EXPIRADO: "Vencido" }
export const factor = (p: Product, unit: Unit) => unit === "UNIDAD" ? 1 : (unit === "BLISTER" ? p.unidadesPorBlister : p.unidadesPorCaja) || 0
export const regularPrice = (p: Product, unit: Unit) => (unit === "UNIDAD" ? p.precioUnidad : unit === "BLISTER" ? p.precioBlister : p.precioCaja) || 0
export function activeOffer(p: Product, unit: Unit) {
  const offer = p.ofertas?.[unit]
  return offer && Date.parse(offer.fin) > Date.now() ? offer : undefined
}
export const price = (p: Product, unit: Unit) => activeOffer(p, unit)?.precio ?? regularPrice(p, unit)
export const presentations = (p: Product) => units.filter(unit => regularPrice(p, unit) > 0 && factor(p, unit) > 0)
export const available = (p: Product, unit: Unit) => factor(p, unit) > 0 && price(p, unit) > 0 ? Math.min(99, Math.floor(p.disponible / factor(p, unit))) : 0

export function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/(\d)\s+(ml|mg|g)\b/g, "$1$2").replace(/\bshampoo\b/g, "champu").replace(/\s+/g, " ").trim()
}

export function relevance(p: Product, query: string) {
  const q = normalize(query)
  if (!q) return 1
  const name = normalize(p.nombre)
  if (name === q) return 5
  if (name.startsWith(q)) return 4
  if (name.includes(q)) return 3
  const packages = presentations(p).map(unit => unitLabel[unit] + " " + factor(p, unit))
  const text = normalize([p.nombre, p.laboratorio, p.presentacion, p.categoria, p.descripcion, ...packages].join(" "))
  return q.split(" ").every(token => text.includes(token)) ? 2 : 0
}

function editDistance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1]
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(a[i] !== b[j])))
    }
    row = next
  }
  return row[b.length]
}

export function correction(products: Product[], query: string) {
  const words = new Set(products.flatMap(p => normalize([p.nombre, p.laboratorio, p.categoria].join(" ")).match(/[a-z]{4,30}/g) || []))
  const normalized = normalize(query)
  const corrected = normalized.split(" ").map(token => {
    if (!/^[a-z]{4,30}$/.test(token) || words.has(token)) return token
    const candidates = [...words].filter(word => Math.abs(word.length - token.length) <= 1 && editDistance(word, token) === 1)
    return candidates.length === 1 ? candidates[0] : token
  }).join(" ")
  return corrected !== normalized && products.some(p => relevance(p, corrected)) ? corrected : ""
}
