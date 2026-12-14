import { randomUUID } from "node:crypto"
import { del as deleteBlob, get as getBlob, put } from "@vercel/blob"
import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { tienePermiso } from "@/lib/permissions"
import { registrarLog } from "@/lib/audit"

const MAX_SIZE = 10 * 1024 * 1024
const CLINICAL_PREFIX = "clinical/exams/"
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
])

function blobStorageConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
}

function hasExpectedSignature(bytes: Uint8Array, mimeType: string) {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)

  switch (mimeType) {
    case "application/pdf":
      return startsWith(0x25, 0x50, 0x44, 0x46)
    case "image/jpeg":
    case "image/jpg":
      return startsWith(0xff, 0xd8, 0xff)
    case "image/png":
      return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
    case "image/webp":
      return startsWith(0x52, 0x49, 0x46, 0x46) &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    case "application/msword":
      return startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return startsWith(0x50, 0x4b, 0x03, 0x04)
    default:
      return false
  }
}

function safeExtension(filename: string) {
  const match = filename.toLowerCase().match(/\.(pdf|jpe?g|png|webp|docx?)$/)
  return match?.[0] ?? ""
}

async function authorize(action: "CREAR" | "DESCARGAR_ARCHIVO" | "ELIMINAR") {
  const user = await getCurrentUser()
  if (!user) return { error: NextResponse.json({ error: "No autorizado" }, { status: 401 }) }

  const usuarioDb = await prisma.usuario.findUnique({ where: { id: user.id }, include: { rol: true } })
  if (!usuarioDb || !usuarioDb.activo) {
    return { error: NextResponse.json({ error: "Usuario inactivo o no encontrado" }, { status: 403 }) }
  }

  const allowed = action === "ELIMINAR"
    ? usuarioDb.rol.nombre === "ADMIN"
    : tienePermiso(usuarioDb.rol.nombre, "EXAMENES", action)
  if (!allowed) return { error: NextResponse.json({ error: "Acceso denegado" }, { status: 403 }) }

  return { user }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let uploadedPath: string | null = null
  try {
    const authorization = await authorize("CREAR")
    if (authorization.error) return authorization.error
    if (!blobStorageConfigured()) {
      return NextResponse.json({ error: "El almacenamiento clínico no está configurado" }, { status: 503 })
    }

    const idExamen = Number.parseInt((await params).id, 10)
    if (!Number.isInteger(idExamen)) return NextResponse.json({ error: "ID de examen inválido" }, { status: 400 })

    const examen = await prisma.examenPaciente.findFirst({ where: { id: idExamen, activo: true } })
    if (!examen) return NextResponse.json({ error: "Examen no encontrado" }, { status: 404 })

    const file = (await request.formData()).get("file") as File | null
    if (!file) return NextResponse.json({ error: "No se proporcionó ningún archivo" }, { status: 400 })
    if (file.size === 0 || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "El archivo debe tener entre 1 byte y 10 MB" }, { status: 400 })
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Tipo de archivo no permitido" }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    if (!hasExpectedSignature(buffer, file.type)) {
      return NextResponse.json({ error: "El contenido del archivo no coincide con su tipo declarado" }, { status: 400 })
    }

    const pathname = `${CLINICAL_PREFIX}${examen.idPaciente}/${randomUUID()}${safeExtension(file.name)}`
    const blob = await put(pathname, buffer, {
      access: "private",
      addRandomSuffix: false,
      contentType: file.type,
      cacheControlMaxAge: 60,
    })
    uploadedPath = blob.pathname

    const oldPath = examen.archivoUrl
    const examenActualizado = await prisma.$transaction(async (tx) => {
      const updated = await tx.examenPaciente.update({
        where: { id: idExamen },
        data: { archivoUrl: blob.pathname, archivoNombre: file.name, archivoTipo: file.type },
      })
      await tx.auditoriaLog.create({
        data: {
          accion: "SUBIR_ARCHIVO_CLINICO",
          entidad: "ExamenPaciente",
          entidadId: idExamen,
          idUsuario: authorization.user!.id,
          modulo: "CLINICA",
          detalles: JSON.stringify({ filename: file.name, size: file.size, idPaciente: examen.idPaciente }),
        },
      })
      return updated
    })

    if (oldPath?.startsWith(CLINICAL_PREFIX)) {
      await deleteBlob(oldPath).catch((error) => {
        console.error("No se pudo eliminar el objeto clínico reemplazado; queda pendiente de reconciliación:", error)
      })
    }

    return NextResponse.json({ message: "Archivo subido con éxito", examen: examenActualizado })
  } catch (error) {
    if (uploadedPath) await deleteBlob(uploadedPath).catch(() => undefined)
    console.error("Error al subir archivo clínico:", error)
    return NextResponse.json({ error: "Error al subir el archivo" }, { status: 500 })
  }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await authorize("DESCARGAR_ARCHIVO")
    if (authorization.error) return authorization.error
    if (!blobStorageConfigured()) {
      return NextResponse.json({ error: "El almacenamiento clínico no está configurado" }, { status: 503 })
    }

    const idExamen = Number.parseInt((await params).id, 10)
    if (!Number.isInteger(idExamen)) return NextResponse.json({ error: "ID de examen inválido" }, { status: 400 })

    const examen = await prisma.examenPaciente.findFirst({ where: { id: idExamen, activo: true } })
    if (!examen?.archivoUrl) return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 })
    if (!examen.archivoUrl.startsWith(CLINICAL_PREFIX)) {
      return NextResponse.json({ error: "El archivo legado debe migrarse al almacenamiento seguro" }, { status: 410 })
    }

    const blob = await getBlob(examen.archivoUrl, { access: "private", useCache: false })
    if (!blob || blob.statusCode !== 200) return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 })

    registrarLog({
      accion: "VER_ARCHIVO_CLINICO",
      entidad: "ExamenPaciente",
      entidadId: idExamen,
      idUsuario: authorization.user!.id,
      modulo: "CLINICA",
      detalles: { filename: examen.archivoNombre, idPaciente: examen.idPaciente },
    })

    const filename = encodeURIComponent(examen.archivoNombre || "archivo")
    const disposition = examen.archivoTipo?.includes("wordprocessingml") || examen.archivoTipo === "application/msword"
      ? "attachment"
      : "inline"
    return new NextResponse(blob.stream, {
      headers: {
        "Content-Type": examen.archivoTipo || blob.blob.contentType || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    console.error("Error al descargar archivo clínico:", error)
    return NextResponse.json({ error: "Error al descargar el archivo" }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await authorize("ELIMINAR")
    if (authorization.error) return authorization.error
    if (!blobStorageConfigured()) {
      return NextResponse.json({ error: "El almacenamiento clínico no está configurado" }, { status: 503 })
    }

    const idExamen = Number.parseInt((await params).id, 10)
    if (!Number.isInteger(idExamen)) return NextResponse.json({ error: "ID de examen inválido" }, { status: 400 })

    const examen = await prisma.examenPaciente.findFirst({ where: { id: idExamen, activo: true } })
    if (!examen?.archivoUrl) {
      return NextResponse.json({ error: "El examen no tiene ningún archivo adjunto" }, { status: 404 })
    }

    const examenActualizado = await prisma.$transaction(async (tx) => {
      const updated = await tx.examenPaciente.update({
        where: { id: idExamen },
        data: { archivoUrl: null, archivoNombre: null, archivoTipo: null },
      })
      await tx.auditoriaLog.create({
        data: {
          accion: "ELIMINAR_ARCHIVO_CLINICO",
          entidad: "ExamenPaciente",
          entidadId: idExamen,
          idUsuario: authorization.user!.id,
          modulo: "CLINICA",
          detalles: JSON.stringify({ filename: examen.archivoNombre, idPaciente: examen.idPaciente }),
        },
      })
      return updated
    })

    if (examen.archivoUrl.startsWith(CLINICAL_PREFIX)) {
      await deleteBlob(examen.archivoUrl).catch((error) => {
        console.error("No se pudo eliminar el objeto clínico huérfano; queda pendiente de reconciliación:", error)
      })
    }

    return NextResponse.json({ message: "Archivo adjunto eliminado con éxito", examen: examenActualizado })
  } catch (error) {
    console.error("Error al eliminar archivo clínico:", error)
    return NextResponse.json({ error: "Error al eliminar el archivo adjunto" }, { status: 500 })
  }
}
