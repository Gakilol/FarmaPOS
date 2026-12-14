import { prisma } from "@/lib/prisma"
import { parsePhotoProductId, readCatalogPhoto } from "@/lib/catalogo-fotos"
import { tiendaProductoWhere } from "@/lib/catalogo-tienda"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parsePhotoProductId((await params).id)
  if (id === null) return new Response(null, { status: 404 })
  const product = await prisma.producto.findFirst({
    where: { id, ...tiendaProductoWhere },
    select: { imagenWeb: true },
  })
  return readCatalogPhoto(id, product?.imagenWeb)
}
