import { randomUUID } from "node:crypto"
import { del, put } from "@vercel/blob"
import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { catalogPhotoUrl, maxPhotoSize, parsePhotoProductId, photoExtension, photoTypes, productPhotoKey, readCatalogPhoto } from "@/lib/catalogo-fotos"

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !["ADMIN", "EMPLEADO"].includes(user.rolNombre)) return new Response(null, { status: user ? 403 : 401 })
  const id = parsePhotoProductId(request.nextUrl.searchParams.get("productId"))
  if (id === null) return new Response(null, { status: 404 })
  const product = await prisma.producto.findUnique({ where: { id, retiradoEn: null, esServicio: false }, select: { imagenWeb: true } })
  return readCatalogPhoto(id, product?.imagenWeb)
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || user.rolNombre !== "ADMIN") return NextResponse.json({ error: "Solo administración puede subir fotos" }, { status: user ? 403 : 401 })
  const origin = request.headers.get("origin")
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 })

  const form = await request.formData().catch(() => null)
  const productId = parsePhotoProductId(form?.get("productId"))
  const file = form?.get("file")
  if (productId === null || !(file instanceof File) || !photoTypes.some(type => type === file.type) || file.size > maxPhotoSize || file.size === 0) {
    return NextResponse.json({ error: "Selecciona una imagen JPG, PNG o WebP de hasta 3 MB" }, { status: 400 })
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const extension = photoExtension(bytes, file.type)
  if (!extension) return NextResponse.json({ error: "El contenido del archivo no coincide con su formato de imagen" }, { status: 400 })
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    return NextResponse.json({ error: "El almacenamiento de fotos no está configurado" }, { status: 503 })
  }

  let uploadedPath: string | null = null
  try {
    const product = await prisma.producto.findUnique({
      where: { id: productId, esServicio: false, retiradoEn: null },
      select: { imagenWeb: true },
    })
    if (!product) return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 })
    const previousPath = product.imagenWeb

    const blob = await put("catalogo/fotos/" + productId + "/" + randomUUID() + "." + extension, bytes, {
      access: "private", addRandomSuffix: false, contentType: file.type,
    })
    uploadedPath = blob.pathname
    const update = await prisma.producto.updateMany({
      where: { id: productId, retiradoEn: null, imagenWeb: previousPath },
      data: { imagenWeb: blob.pathname },
    })
    if (update.count !== 1) {
      await del(blob.pathname).catch(error => console.warn("Foto de catálogo no asociada:", error))
      return NextResponse.json({ error: "El producto cambió. Actualiza la lista e inténtalo de nuevo." }, { status: 409 })
    }
    if (productPhotoKey(productId, previousPath)) {
      await del(previousPath).catch(error => console.warn("Foto de catálogo reemplazada:", error))
    }
    return NextResponse.json({ url: catalogPhotoUrl(productId, blob.pathname) })
  } catch (error) {
    if (uploadedPath && await prisma.producto.count({ where: { id: productId, imagenWeb: uploadedPath } }).then(count => count === 0).catch(() => false)) {
      await del(uploadedPath).catch(() => undefined)
    }
    console.error("Imagen catalogo:", error)
    return NextResponse.json({ error: "No se pudo guardar la foto. Vuelve a intentarlo." }, { status: 503 })
  }
}
