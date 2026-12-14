import { get } from "@vercel/blob"

export const photoTypes = ["image/jpeg", "image/png", "image/webp"] as const
export const maxPhotoSize = 3_000_000

export function productPhotoKey(id: number, path: string | null | undefined): path is `catalogo/fotos/${number}/${string}` {
  const prefix = "catalogo/fotos/" + id + "/"
  return !!path?.startsWith(prefix) && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path.slice(prefix.length))
}

export function catalogPhotoUrl(id: number, path: string | null, origin?: string) {
  if (!productPhotoKey(id, path)) return path?.startsWith("https://") ? path : null
  const version = path.split("/").at(-1)
  return origin
    ? new URL("/api/catalogo/foto/" + id + "?v=" + version, origin).href
    : "/api/admin/catalogo/imagen?productId=" + id + "&v=" + version
}

export function photoExtension(bytes: Uint8Array, type: string) {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  if (type === "image/jpeg" && startsWith(0xff, 0xd8, 0xff)) return "jpg"
  if (type === "image/png" && startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png"
  if (type === "image/webp" && startsWith(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp"
  return null
}

export async function readCatalogPhoto(id: number, path: string | null | undefined) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
  if (!productPhotoKey(id, path)) return new Response(null, { status: 404, headers })
  try {
    const photo = await get(path, { access: "private", useCache: false })
    if (!photo || photo.statusCode !== 200 || !photoTypes.some(type => type === photo.blob.contentType)) {
      return new Response(null, { status: 404, headers })
    }
    return new Response(photo.stream, { headers: { ...headers, "Content-Type": photo.blob.contentType } })
  } catch (error) {
    console.error("Lectura de foto del catálogo:", error)
    return new Response(null, { status: 503, headers })
  }
}

export function parsePhotoProductId(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) return null
  const id = Number(value)
  return id > 0 && id <= 2147483647 ? id : null
}
