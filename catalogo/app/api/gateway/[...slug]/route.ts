import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { sourceRequest } from "@/lib/api"
import { randomBytes } from "node:crypto"

type Ctx = { params: Promise<{ slug: string[] }> }
const allowedGet = new Set(["products", "me", "orders", "purchases", "notifications", "guest"])
const allowedPost = new Set(["auth/login", "auth/register", "auth/request", "auth/verify", "auth/logout", "orders", "claims", "reviews", "restock"])

async function handle(request: NextRequest, context: Ctx) {
  const { slug } = await context.params
  const path = slug.join("/")
  if (request.method === "GET" ? !allowedGet.has(path) && !/^reviews\/\d{1,10}$/.test(path) : !allowedPost.has(path)) return NextResponse.json({ error: "Ruta no encontrada" }, { status: 404 })
  if (request.method === "POST") {
    const origin = request.headers.get("origin")
    if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 })
  }
  let body = request.method === "POST" ? await request.text() : ""
  const jar = await cookies()
  const session = jar.get("farmapos_catalogo_session")?.value
  const savedGuest = jar.get("farmapos_catalogo_guest")?.value
  const guestToken = savedGuest && /^[a-f0-9]{64}$/.test(savedGuest) ? savedGuest : randomBytes(32).toString("hex")
  const setGuest = (response: NextResponse) => response.cookies.set("farmapos_catalogo_guest", guestToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 24 * 60 * 60 })
  if (path === "guest") {
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
    if (savedGuest !== guestToken) setGuest(response)
    return response
  }
  try {
    if (path === "orders" && request.method === "POST") {
      let parsed: Record<string, unknown>
      try { parsed = JSON.parse(body) } catch { return NextResponse.json({ error: "Pedido inválido" }, { status: 400 }) }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 })
      body = JSON.stringify({ ...parsed, invitadoToken: guestToken })
    }
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    const remote = path === "notifications"
      ? await sourceRequest("order-status", "POST", JSON.stringify({ invitadoToken: savedGuest || "" }), session, ip)
      : await sourceRequest(path, request.method as "GET" | "POST", body, session, ip)
    if (["auth/login", "auth/register", "auth/verify"].includes(path) && remote.status >= 200 && remote.status < 300 && typeof remote.data.token === "string") {
      const response = NextResponse.json({ ok: true }, { status: remote.status, headers: { "Cache-Control": "no-store" } })
      response.cookies.set("farmapos_catalogo_session", remote.data.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 })
      return response
    }
    if (path === "auth/logout") {
      const response = NextResponse.json({ ok: true })
      response.cookies.delete("farmapos_catalogo_session")
      return response
    }
    const response = NextResponse.json(remote.data, { status: remote.status, headers: { "Cache-Control": "no-store" } })
    // El acceso del invitado queda en una cookie privada, nunca en la URL ni en JS.
    if (path === "orders" && request.method === "POST" && remote.status < 300) setGuest(response)
    return response
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Conexión no disponible" }, { status: 503 })
  }
}

export const GET = handle
export const POST = handle
