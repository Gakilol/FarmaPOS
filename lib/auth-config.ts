const MINIMUM_SECRET_BYTES = 32

export const AUTH_COOKIE_NAME = "token"
export const AUTH_SESSION_SECONDS = 8 * 60 * 60
export const AUTH_ISSUER = "farmapos"
export const AUTH_AUDIENCE = "farmapos-web"

export function getJwtSecret(): Uint8Array {
  const value = process.env.JWT_SECRET

  if (!value || new TextEncoder().encode(value).byteLength < MINIMUM_SECRET_BYTES) {
    throw new Error("JWT_SECRET debe existir y contener al menos 32 bytes")
  }

  return new TextEncoder().encode(value)
}
