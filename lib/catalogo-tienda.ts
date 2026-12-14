import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { reservasPorProducto, stockVigente } from "@/lib/catalogo"
import { catalogPhotoUrl } from "@/lib/catalogo-fotos"

export const tiendaProductoWhere = {
  activo: true, publicadoWeb: true, ventaLibreWeb: true, esServicio: false, esDatoPrueba: false, retiradoEn: null, categoria: { activo: true },
} satisfies Prisma.ProductoWhereInput

export const tiendaUnidades = ["UNIDAD", "BLISTER", "CAJA"] as const
export type TiendaUnidad = typeof tiendaUnidades[number]

type Precios = { precioVenta: Prisma.Decimal; precioBlister: Prisma.Decimal | null; precioCaja: Prisma.Decimal | null; unidadesPorBlister: number | null; unidadesPorCaja: number | null }
type Oferta = { presentacion: string; precio: Prisma.Decimal; fin: Date }

export function precioBase(producto: Precios, unidad: string) {
  if (unidad === "UNIDAD") return producto.precioVenta
  if (unidad === "BLISTER" && producto.unidadesPorBlister) return producto.precioBlister
  if (unidad === "CAJA" && producto.unidadesPorCaja) return producto.precioCaja
  return null
}

export function unidadesPorPresentacion(producto: Precios, unidad: string) {
  return unidad === "UNIDAD" ? 1 : unidad === "BLISTER" ? producto.unidadesPorBlister : producto.unidadesPorCaja
}

export function mejorOferta(producto: Precios, unidad: string, ofertas: Oferta[]) {
  const base = precioBase(producto, unidad)
  return base ? ofertas.find(o => o.presentacion === unidad && o.precio.lt(base)) : undefined
}

export function consultaOfertas(ahora = new Date()) {
  return { where: { activa: true, inicio: { lte: ahora }, fin: { gt: ahora } }, orderBy: [{ precio: "asc" }, { id: "asc" }] } satisfies Prisma.Producto$ofertasCatalogoArgs
}

export async function disponibilidadCatalogo(productos: { id: number; stockActual: number }[]) {
  const ids = productos.map(p => p.id)
  const [stock, reservas] = await Promise.all([stockVigente(ids), reservasPorProducto(ids)])
  return new Map(productos.map(p => [p.id, Math.max(0, Math.min(p.stockActual, stock.get(p.id) || 0) - (reservas.get(p.id) || 0))]))
}

export async function datosTienda(origin: string) {
  const [productos, colecciones, retiro, resenas] = await Promise.all([
    prisma.producto.findMany({
      where: tiendaProductoWhere,
      select: {
        id: true, nombre: true, descripcion: true, precioVenta: true, precioBlister: true, precioCaja: true,
        unidadesPorBlister: true, unidadesPorCaja: true, imagenWeb: true, stockActual: true,
        laboratorio: true, laboratorioRef: { select: { nombre: true } }, concentracion: true, unidadMedida: true,
        formaPresentacion: true, formaFarmaceutica: { select: { nombre: true } },
        categoria: { select: { nombre: true } }, ofertasCatalogo: consultaOfertas(),
      },
      orderBy: { nombre: "asc" },
    }),
    prisma.coleccionCatalogo.findMany({ where: { visible: true }, orderBy: [{ orden: "asc" }, { id: "asc" }], take: 12 }),
    prisma.retiroCatalogo.findUnique({ where: { id: 1 } }),
    prisma.resenaCatalogo.groupBy({
      by: ["productoId"], where: { estado: "APROBADA", producto: tiendaProductoWhere },
      _avg: { estrellas: true }, _count: { _all: true },
    }),
  ])
  const disponible = await disponibilidadCatalogo(productos)
  const valoraciones = new Map(resenas.map(r => [r.productoId, { promedio: r._avg.estrellas, total: r._count._all }]))
  const ids = new Set(productos.map(p => p.id))
  return {
    products: productos.map(p => ({
      id: p.id, nombre: p.nombre, descripcion: p.descripcion, categoria: p.categoria.nombre,
      laboratorio: p.laboratorioRef?.nombre || p.laboratorio,
      presentacion: [p.formaPresentacion || p.formaFarmaceutica?.nombre, p.concentracion && /^\d+(?:[.,]\d+)?$/.test(p.concentracion.trim()) && p.unidadMedida ? p.concentracion + " " + p.unidadMedida : p.concentracion].filter(Boolean).join(" "),
      imagen: catalogPhotoUrl(p.id, p.imagenWeb, origin), precioUnidad: Number(p.precioVenta),
      precioBlister: p.precioBlister === null ? null : Number(p.precioBlister),
      precioCaja: p.precioCaja === null ? null : Number(p.precioCaja),
      unidadesPorBlister: p.unidadesPorBlister, unidadesPorCaja: p.unidadesPorCaja,
      disponible: disponible.get(p.id) ?? 0, valoracion: valoraciones.get(p.id),
      ofertas: Object.fromEntries(tiendaUnidades.flatMap(unidad => {
        const oferta = mejorOferta(p, unidad, p.ofertasCatalogo)
        return oferta ? [[unidad, { precio: Number(oferta.precio), fin: oferta.fin }]] : []
      })),
    })),
    colecciones: colecciones.map(c => ({ ...c, productoIds: c.productoIds.filter(id => ids.has(id)) })).filter(c => c.productoIds.length),
    retiro: retiro ? { direccion: retiro.direccion, horario: retiro.horario, mapa: retiro.mapa } : null,
  }
}

export function estadoPedido(pedido: { estado: string; reservadoHasta: Date | null }) {
  return ["CONFIRMADO", "LISTO"].includes(pedido.estado) && pedido.reservadoHasta && pedido.reservadoHasta <= new Date() ? "EXPIRADO" : pedido.estado
}

export function comprasDeCuenta(cuenta: { id: string; idCliente: number | null }) {
  return { estado: "COMPLETADA", OR: [{ pedidoCatalogo: { cuentaId: cuenta.id } }, ...(cuenta.idCliente ? [{ idCliente: cuenta.idCliente }] : [])] } satisfies Prisma.VentaWhereInput
}
