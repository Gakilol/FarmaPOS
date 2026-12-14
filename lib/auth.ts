import { SignJWT, jwtVerify, type JWTPayload } from "jose"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import {
  AUTH_AUDIENCE,
  AUTH_COOKIE_NAME,
  AUTH_ISSUER,
  AUTH_SESSION_SECONDS,
  getJwtSecret,
} from "@/lib/auth-config"

export interface TokenPayload {
  id: number
  correo: string
  idRol: number
  nombreCompleto: string
  rolNombre: string
  sessionVersion: string
}

export async function signToken(payload: TokenPayload): Promise<string> {
  return new SignJWT(payload as unknown as JWTPayload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setIssuer(AUTH_ISSUER)
    .setAudience(AUTH_AUDIENCE)
    .setExpirationTime(`${AUTH_SESSION_SECONDS}s`)
    .sign(getJwtSecret())
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const verified = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
      issuer: AUTH_ISSUER,
      audience: AUTH_AUDIENCE,
    })
    const payload = verified.payload as unknown as TokenPayload
    if (!payload.id || !payload.sessionVersion) return null
    return payload
  } catch {
    return null
  }
}

export async function getTokenFromCookies(): Promise<string | null> {
  const cookieStore = await cookies()
  return cookieStore.get(AUTH_COOKIE_NAME)?.value || null
}

export async function getCurrentUser(): Promise<TokenPayload | null> {
  const token = await getTokenFromCookies()
  if (!token) return null

  const payload = await verifyToken(token)
  if (!payload) return null

  const usuario = await prisma.usuario.findFirst({
    where: { id: payload.id, activo: true, eliminadoEn: null },
    select: {
      id: true,
      correo: true,
      idRol: true,
      nombreCompleto: true,
      updatedAt: true,
      rol: { select: { nombre: true } },
    },
  })

  if (!usuario || usuario.updatedAt.toISOString() !== payload.sessionVersion) {
    return null
  }

  return {
    id: usuario.id,
    correo: usuario.correo,
    idRol: usuario.idRol,
    nombreCompleto: usuario.nombreCompleto,
    rolNombre: usuario.rol.nombre,
    sessionVersion: usuario.updatedAt.toISOString(),
  }
}

export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_SESSION_SECONDS,
    path: "/",
  })
}

export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(AUTH_COOKIE_NAME)
}
