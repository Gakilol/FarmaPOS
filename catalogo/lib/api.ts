import { createHmac } from "node:crypto"
import { getVercelOidcToken } from "@vercel/oidc"

export async function sourceRequest(path: string, method: "GET" | "POST", body = "", session?: string, ip?: string) {
  const source = process.env.CATALOGO_SOURCE_URL?.replace(/\/$/, "")
  const secret = process.env.CATALOGO_API_SECRET
  if (!source || !secret || secret.length < 32) throw new Error("Conexión con FarmaPOS no configurada")
  const pathname = `/api/catalogo/bridge/${path}`
  const time = String(Date.now())
  const signature = createHmac("sha256", secret).update(`${time}\n${method}\n${pathname}\n${body}`).digest("hex")
  const previewIdentity = process.env.VERCEL_ENV === "preview" ? await getVercelOidcToken() : undefined
  if (process.env.VERCEL_ENV === "preview" && !previewIdentity) throw new Error("Identidad de vista previa de Vercel no disponible")
  const response = await fetch(`${source}${pathname}`, {
    method,
    headers: { "Content-Type": "application/json", "x-catalogo-time": time, "x-catalogo-signature": signature, ...(session ? { "x-catalogo-session": session } : {}), ...(ip ? { "x-catalogo-client-ip": ip } : {}), ...(previewIdentity ? { "x-vercel-trusted-oidc-idp-token": previewIdentity } : {}) },
    ...(method === "POST" ? { body } : {}),
    cache: "no-store",
  })
  const data = await response.json().catch(() => ({ error: "FarmaPOS no respondió correctamente" }))
  return { status: response.status, data }
}
