import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { AUTH_COOKIE_NAME } from "@/lib/auth-config"
import { rolePreviewQuery, rolePreviews, isRolePreview } from "@/lib/role-preview"
import { rolePreviewCookie, signRolePreview } from "@/lib/role-preview-session"

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value
  if (!user || !authToken) return NextResponse.json({ error: "Inicia sesión para continuar" }, { status: 401 })
  if (user.rolNombre !== "ADMIN") return NextResponse.json({ error: "Se requiere el rol Administrador" }, { status: 403 })
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Formato de solicitud inválido" }, { status: 415 })
  }
  const body = await request.json().catch(() => null)
  const role: unknown = body?.role
  if (!isRolePreview(role)) return NextResponse.json({ error: "Selecciona un rol válido" }, { status: 400 })

  const response = NextResponse.json({ href: `${rolePreviews[role].pages[0]}?${rolePreviewQuery}=${role}` }, { headers: { "Cache-Control": "private, no-store" } })
  response.cookies.set(rolePreviewCookie, await signRolePreview(role, authToken), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
  })
  return response
}

export async function DELETE() {
  const response = NextResponse.json({ success: true })
  response.cookies.delete(rolePreviewCookie)
  return response
}
