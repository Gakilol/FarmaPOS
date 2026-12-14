import { createHash } from "node:crypto"
import { decodeJwt, jwtVerify, SignJWT } from "jose"
import { AUTH_ISSUER, getJwtSecret } from "@/lib/auth-config"
import { isRolePreview, type RolePreview } from "@/lib/role-preview"

export const rolePreviewCookie = "farmapos-role-preview"
const audience = "farmapos-role-preview"

const sessionHash = (token: string) => createHash("sha256").update(token).digest("base64url")

export async function signRolePreview(role: RolePreview, authToken: string) {
  const expiration = decodeJwt(authToken).exp
  if (!expiration) throw new Error("La sesión no tiene fecha de expiración")
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(AUTH_ISSUER)
    .setAudience(audience)
    .setSubject(sessionHash(authToken))
    .setExpirationTime(expiration)
    .sign(getJwtSecret())
}

export async function readRolePreview(cookie: string | undefined, authToken: string | undefined) {
  if (!cookie || !authToken) return null
  try {
    const { payload } = await jwtVerify(cookie, getJwtSecret(), {
      algorithms: ["HS256"], issuer: AUTH_ISSUER, audience, subject: sessionHash(authToken),
    })
    return isRolePreview(payload.role) ? payload.role : null
  } catch {
    return null
  }
}
