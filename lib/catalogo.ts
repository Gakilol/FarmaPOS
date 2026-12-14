import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/prisma"

export const normalizarCedula = (value: string) => value.toUpperCase().replace(/[^0-9A-Z]/g, "")
export const normalizarCorreo = (value: string) => value.trim().toLowerCase()
export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex")

function secreto() {
  const value = process.env.CATALOGO_API_SECRET
  if (!value || value.length < 32) throw new Error("CATALOGO_API_SECRET no configurado")
  return value
}

export function hashCodigo(id: string, codigo: string) {
  return createHmac("sha256", secreto()).update(`${id}:${codigo}`).digest("hex")
}

export function verificarFirmaCatalogo(request: Request, body: string) {
  try {
    const time = request.headers.get("x-catalogo-time") || ""
    const signature = request.headers.get("x-catalogo-signature") || ""
    if (!/^\d+$/.test(time) || Math.abs(Date.now() - Number(time)) > 300_000) return false
    if (!/^[a-f0-9]{64}$/.test(signature)) return false
    const path = new URL(request.url).pathname
    const data = `${time}\n${request.method}\n${path}\n${body}`
    const expected = createHmac("sha256", secreto()).update(data).digest("hex")
    return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))
  } catch {
    return false
  }
}

export async function cuentaPorSesion(raw: string | null) {
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null
  const sesion = await prisma.sesionCatalogo.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: { cuenta: { include: { cliente: { select: { id: true, nombreCompleto: true, activo: true } } } } },
  })
  if (!sesion || sesion.venceEn <= new Date() || !sesion.cuenta.activa || (sesion.cuenta.cliente && !sesion.cuenta.cliente.activo)) return null
  return sesion.cuenta
}

export async function reservasPorProducto(ids: number[], exceptOrderId?: string) {
  if (!ids.length) return new Map<number, number>()
  const lines = await prisma.pedidoLineaCatalogo.groupBy({
    by: ["idProducto"],
    where: {
      idProducto: { in: ids },
      pedido: {
        estado: { in: ["CONFIRMADO", "LISTO"] },
        reservadoHasta: { gt: new Date() },
        ...(exceptOrderId ? { id: { not: exceptOrderId } } : {}),
      },
    },
    _sum: { unidades: true },
  })
  return new Map(lines.map(line => [line.idProducto, line._sum.unidades || 0]))
}

export async function stockVigente(ids: number[]) {
  const now = new Date()
  const lotes = await prisma.lote.groupBy({
    by: ["idProducto"],
    where: { idProducto: { in: ids }, activo: true, stockActual: { gt: 0 }, OR: [{ fechaVencimiento: null }, { fechaVencimiento: { gt: now } }] },
    _sum: { stockActual: true },
  })
  return new Map(lotes.map(lote => [lote.idProducto, lote._sum.stockActual || 0]))
}

export function cedulasEquivalentes(normalized: string) {
  if (normalized.length !== 14) return [normalized]
  return [normalized, `${normalized.slice(0, 3)}-${normalized.slice(3, 9)}-${normalized.slice(9)}`]
}
