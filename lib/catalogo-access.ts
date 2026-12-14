import { randomBytes } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { hashToken } from "@/lib/catalogo"

export async function crearSesionCatalogo(cuentaId: string) {
  const token = randomBytes(32).toString("hex")
  await prisma.sesionCatalogo.create({ data: { cuentaId, tokenHash: hashToken(token), venceEn: new Date(Date.now() + 7 * 24 * 60 * 60_000) } })
  return token
}

export async function permitirIntentoCatalogo(request: Request, scope: string, correo?: string) {
  const ip = request.headers.get("x-catalogo-client-ip") || "unknown"
  const keys = [`${scope}:ip:${hashToken(ip.slice(0, 80))}`, ...(correo ? [`${scope}:correo:${hashToken(correo)}`] : [])].sort()
  return prisma.$transaction(async tx => {
    for (const clave of keys) await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${clave}))`
    const since = new Date(Date.now() - 15 * 60_000)
    for (const clave of keys) {
      const count = await tx.intentoAccesoCatalogo.count({ where: { clave, createdAt: { gte: since } } })
      if (count >= (clave.includes(":correo:") ? 10 : 30)) return false
    }
    await tx.intentoAccesoCatalogo.createMany({ data: keys.map(clave => ({ clave })) })
    return true
  })
}
