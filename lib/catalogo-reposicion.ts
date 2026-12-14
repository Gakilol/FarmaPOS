import { prisma } from "@/lib/prisma"
import { enviarCorreoTransaccional, obtenerEstadoCorreo } from "@/lib/email"
import { disponibilidadCatalogo, precioBase, tiendaProductoWhere, unidadesPorPresentacion } from "@/lib/catalogo-tienda"

export async function procesarAvisosReposicion() {
  if (!obtenerEstadoCorreo().disponible) throw new Error("El correo transaccional no está configurado")
  const vencimiento = new Date(Date.now() - 30 * 60_000)
  const elegible = {
    enviadoEn: null, OR: [{ intentoEn: null }, { intentoEn: { lt: vencimiento } }],
    cuenta: { activa: true, correoVerificadoEn: { not: null } },
    producto: { ...tiendaProductoWhere, stockActual: { gt: 0 } },
  }
  let cursor = 0
  let enviados = 0
  let fallidos = 0
  while (enviados + fallidos < 30) {
    const avisos = await prisma.avisoReposicionCatalogo.findMany({
      where: { ...elegible, id: { gt: cursor } }, orderBy: { id: "asc" }, take: 100,
      include: { cuenta: { select: { correo: true } }, producto: true },
    })
    if (!avisos.length) break
    cursor = avisos[avisos.length - 1].id
    const stock = await disponibilidadCatalogo([...new Map(avisos.map(a => [a.productoId, a.producto])).values()])
    for (const aviso of avisos) {
      if (enviados + fallidos >= 30) break
      const unidades = unidadesPorPresentacion(aviso.producto, aviso.presentacion)
      if (!unidades || (stock.get(aviso.productoId) ?? 0) < unidades || !precioBase(aviso.producto, aviso.presentacion)?.gt(0)) continue
      const intentoEn = new Date()
      const claim = await prisma.avisoReposicionCatalogo.updateMany({ where: { id: aviso.id, ...elegible }, data: { intentoEn } })
      if (!claim.count) continue
      const result = await enviarCorreoTransaccional({
        destinatario: aviso.cuenta.correo, asunto: "Tu aviso de reposición de FarmaPOS",
        mensaje: "Ya hay existencias de " + aviso.producto.nombre + " (" + aviso.presentacion.toLowerCase() + "). Consulta la disponibilidad para retiro en el catálogo de FarmaPOS.",
      })
      if (result.ok) enviados++
      else fallidos++
      await prisma.avisoReposicionCatalogo.updateMany({ where: { id: aviso.id, intentoEn }, data: { enviadoEn: result.ok ? new Date() : null } })
    }
  }
  return { enviados, fallidos }
}
