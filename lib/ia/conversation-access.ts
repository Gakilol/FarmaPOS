import { Prisma } from "@prisma/client"
import { resolveRole } from "./permissions"

/** Conserva los chats, pero no reabre datos de un alcance anterior tras cambiar el rol. */
export function conversationAccess(userId: number, roleName: string): Prisma.IAConversacionWhereInput {
  const role = resolveRole(roleName)
  if (role === "UNKNOWN") return { idUsuario: userId, AND: [{ id: { in: [] } }] }
  if (role === "ADMIN") return { idUsuario: userId }
  return {
    idUsuario: userId,
    importaciones: { none: {} },
    mensajes: { every: { AND: [
      { metadata: { path: ["accessRole"], not: Prisma.AnyNull } },
      { metadata: { path: ["accessRole"], equals: role } },
    ] } },
  }
}
