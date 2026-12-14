import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { AUTH_COOKIE_NAME } from "@/lib/auth-config"
import { rolePreviews } from "@/lib/role-preview"
import { demoUserId } from "@/lib/role-preview-data"
import { readRolePreview, rolePreviewCookie } from "@/lib/role-preview-session"

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ user: null }, { status: 200 })
    }

    const preview = user.rolNombre === "ADMIN" ? await readRolePreview(request.cookies.get(rolePreviewCookie)?.value, request.cookies.get(AUTH_COOKIE_NAME)?.value) : null
    const profile = preview
      ? { id: demoUserId, nombreCompleto: `${rolePreviews[preview].label} de demostración`, correo: "", rolNombre: preview, previewRole: preview }
      : { id: user.id, nombreCompleto: user.nombreCompleto, correo: user.correo, rolNombre: user.rolNombre }

    return NextResponse.json({ user: profile }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("Error in /api/auth/me:", error)
    return NextResponse.json({ user: null }, { status: 200 })
  }
}
