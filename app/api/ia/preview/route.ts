import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { AUTH_COOKIE_NAME } from "@/lib/auth-config"
import { answerPreviewQuestion } from "@/lib/ia/preview-assistant"
import { ChatRequestSchema } from "@/lib/ia/schemas"
import { readRolePreview, rolePreviewCookie } from "@/lib/role-preview-session"

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Inicia sesión para usar el asistente" }, { status: 401 })
  const role = await readRolePreview(request.cookies.get(rolePreviewCookie)?.value, request.cookies.get(AUTH_COOKIE_NAME)?.value)
  if (user.rolNombre !== "ADMIN" || !role) {
    return NextResponse.json({ error: "Activa una vista previa de rol para hacer esta consulta" }, { status: 403 })
  }
  const parsed = ChatRequestSchema.safeParse(await request.json().catch(() => null))
  const message = parsed.success ? parsed.data.messages.at(-1) : undefined
  if (message?.role !== "user") return NextResponse.json({ error: "Ingresa una consulta válida" }, { status: 400 })
  return NextResponse.json(answerPreviewQuestion(message.content, role), { headers: { "Cache-Control": "private, no-store" } })
}
