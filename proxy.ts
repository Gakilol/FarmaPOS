import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { jwtVerify } from "jose"
import { AUTH_AUDIENCE, AUTH_COOKIE_NAME, AUTH_ISSUER, getJwtSecret } from "@/lib/auth-config"
import { isPublicPatientRequest, isPublicAppointmentRequest } from "@/lib/public-routes"
import { isRolePreviewPage, rolePreviewAssistantEndpoint, rolePreviewEndpoint, rolePreviewQuery, rolePreviews } from "@/lib/role-preview"
import { readRolePreview, rolePreviewCookie } from "@/lib/role-preview-session"
import { rolePreviewData } from "@/lib/role-preview-data"

const previewHeaders = { "Cache-Control": "private, no-store" }

async function handleRolePreview(request: NextRequest) {
  const { pathname, searchParams, origin } = request.nextUrl
  const cookie = request.cookies.get(rolePreviewCookie)?.value
  const api = pathname.startsWith("/api/") || pathname === "/api"
  const readOnly = request.method === "GET" || request.method === "HEAD"
  const referer = request.headers.get("referer")
  const source = referer && URL.canParse(referer) ? new URL(referer) : null
  const fromPreview = (api || !readOnly) && source?.origin === origin && source.searchParams.has(rolePreviewQuery)
  if (!cookie && !searchParams.has(rolePreviewQuery) && !fromPreview) return null
  if (pathname === rolePreviewEndpoint || pathname === "/api/auth/logout") return null

  const role = await readRolePreview(cookie, request.cookies.get(AUTH_COOKIE_NAME)?.value)
  if (role && pathname === rolePreviewAssistantEndpoint && request.method === "POST") {
    return NextResponse.next({ headers: previewHeaders })
  }
  if (!readOnly) {
    return NextResponse.json({ error: "La vista previa es de solo lectura" }, { status: 403, headers: previewHeaders })
  }
  if (!role) {
    if (api) return NextResponse.json({ error: "La vista previa terminó" }, { status: 403, headers: previewHeaders })
    const response = NextResponse.redirect(new URL("/", request.url), { headers: previewHeaders })
    response.cookies.delete(rolePreviewCookie)
    return response
  }

  if (/^\/(?:apple-icon\.png|icon(?:-(?:dark|light)-32x32\.png|\.svg)|placeholder(?:-logo|-user)?\.(?:png|svg|jpg))$/.test(pathname)) return NextResponse.next()

  if (api) {
    if (pathname === "/api/auth/me" || (role === "EMPLEADO" && ["/api/productos", "/api/productos/by-barcode"].includes(pathname))) {
      return NextResponse.next({ headers: previewHeaders })
    }
    const data = rolePreviewData(role, pathname)
    return data === undefined
      ? NextResponse.json({ error: "Esta función no está disponible en la vista previa" }, { status: 403, headers: previewHeaders })
      : NextResponse.json(data, { headers: previewHeaders })
  }

  const destination = request.nextUrl.clone()
  if (!isRolePreviewPage(role, pathname)) {
    destination.pathname = rolePreviews[role].pages[0]
    destination.search = ""
  }
  if (destination.pathname !== pathname || searchParams.get(rolePreviewQuery) !== role) {
    destination.searchParams.set(rolePreviewQuery, role)
    return NextResponse.redirect(destination, { headers: previewHeaders })
  }
  return NextResponse.next({ headers: previewHeaders })
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (process.env.VERCEL_ENV === "preview" && process.env.ALLOW_PREVIEW_DATABASE_ACCESS !== "true") {
    return NextResponse.json(
      { error: "Preview deshabilitado hasta conectarlo a una rama aislada de Neon" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    )
  }

  const rolePreview = await handleRolePreview(request)
  if (rolePreview) return rolePreview

  const isApiRoute = pathname.startsWith("/api")
  const isAuthApi = pathname === "/api/auth/login" || pathname === "/api/auth/logout" || pathname.startsWith("/api/auth/reset-password/")
  const isPublicPatientRoute = isPublicPatientRequest(pathname, request.method)
  const isSignedCatalogoBridge = pathname.startsWith("/api/catalogo/bridge/")
  const isPublicCatalogPhoto = ["GET", "HEAD"].includes(request.method) && /^\/api\/catalogo\/foto\/\d{1,10}$/.test(pathname)

  // Lista pública estricta. La API del portal valida el token opaco y su expiración.
  if (isAuthApi || isPublicPatientRoute || isPublicAppointmentRequest(pathname, request.method) || isSignedCatalogoBridge || isPublicCatalogPhoto || pathname === "/api/cron/catalogo-reposicion" || pathname === "/acceso-denegado") {
    return NextResponse.next()
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value

  // 1. Verificar si el usuario no tiene token
  if (!token) {
    if (isApiRoute) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }
    if (pathname !== "/login") {
      return NextResponse.redirect(new URL("/login", request.url))
    }
    return NextResponse.next()
  }

  let rolNombre = ""
  let userId = 0

  // 2. Validar el token JWT
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
      issuer: AUTH_ISSUER,
      audience: AUTH_AUDIENCE,
    })
    rolNombre = (payload as any).rolNombre || ""
    userId = (payload as any).id || 0
  } catch (err) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Sesión inválida o expirada" }, { status: 401 })
    }
    const response = NextResponse.redirect(new URL("/login", request.url))
    response.cookies.delete("token")
    return response
  }

  if (!rolNombre) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Token desactualizado. Por favor inicie sesión nuevamente." }, { status: 401 })
    }
    const response = NextResponse.redirect(new URL("/login", request.url))
    response.cookies.delete("token")
    return response
  }

  // 3. Redirigir si ya está logueado e intenta entrar a /login
  if (pathname === "/login") {
    return NextResponse.redirect(new URL(rolNombre === "RECEPCIONISTA" ? "/citas" : "/", request.url))
  }

  // Recepción usa una lista cerrada; los endpoints validan además la cuenta vigente.
  if (rolNombre === "RECEPCIONISTA") {
    if (pathname === "/") return NextResponse.redirect(new URL("/citas", request.url))
    const permitido = pathname === "/citas" || pathname === "/ia" ||
      (pathname === "/api/auth/me" && request.method === "GET") ||
      (pathname === "/api/ia/chat" && request.method === "POST") ||
      (pathname === "/api/ia/conversaciones" && ["GET", "POST"].includes(request.method)) ||
      (/^\/api\/ia\/conversaciones\/[a-z0-9_-]+$/i.test(pathname) && ["GET", "DELETE"].includes(request.method)) ||
      (/^\/api\/ia\/conversaciones\/[a-z0-9_-]+\/mensajes$/i.test(pathname) && request.method === "POST") ||
      (pathname === "/api/agenda/pacientes" && ["GET", "POST"].includes(request.method)) ||
      (pathname === "/api/agenda/podologos" && request.method === "GET") ||
      (pathname === "/api/clinica/citas" && ["GET", "POST", "PUT"].includes(request.method)) ||
      (/^\/api\/clinica\/citas\/\d+\/compartir$/.test(pathname) && ["GET", "POST"].includes(request.method))
    if (!permitido) return isApiRoute
      ? NextResponse.json({ error: "Recepción tiene acceso a la agenda y a su asistente" }, { status: 403 })
      : NextResponse.redirect(new URL("/acceso-denegado", request.url))
  }

  if (pathname === "/citas" && !["ADMIN", "DOCTOR", "RECEPCIONISTA"].includes(rolNombre)) {
    return NextResponse.redirect(new URL("/acceso-denegado", request.url))
  }

  // 4. Reglas de Autorización por Rol en APIs y Páginas Frontend

  const pathsBloqueadosParaDoctor = [
    "/ventas",
    "/compras",
    "/inventario",
    "/proveedores",
    "/reportes",
    "/usuarios",
    "/productos",
    "/clientes",
    "/admin"
  ]

  const pathsBloqueadosParaEmpleado = [
    "/clinica",
    "/pacientes"
  ]

  if (rolNombre === "DOCTOR") {
    // Para APIs
    if (isApiRoute) {
      const apiPrefixes = pathsBloqueadosParaDoctor.map(p => `/api${p}`)
      const esApiBloqueada = apiPrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
      )
      if (esApiBloqueada) {
        return NextResponse.json(
          { error: "Acceso denegado. El rol Doctor no tiene acceso a este recurso de farmacia." },
          { status: 403 }
        )
      }
      
      // Guard especial para servicios-podologia: Doctor puede GET, POST, PUT, pero NO DELETE
      if (pathname.startsWith("/api/servicios-podologia")) {
        if (request.method === "DELETE") {
          return NextResponse.json(
            { error: "Acceso denegado. Solo administradores pueden eliminar servicios." },
            { status: 403 }
          )
        }
      }
    } else {
      // Para Páginas Frontend
      const esPaginaBloqueada = pathsBloqueadosParaDoctor.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
      )
      if (esPaginaBloqueada) {
        return NextResponse.redirect(new URL("/acceso-denegado", request.url))
      }
    }
  }

  if (rolNombre === "EMPLEADO") {
    // Para APIs
    if (isApiRoute) {
      const apiPrefixes = pathsBloqueadosParaEmpleado.map(p => `/api${p}`)
      apiPrefixes.push("/api/servicios-podologia")

      const esApiBloqueada = apiPrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
      )
      if (esApiBloqueada) {
        return NextResponse.json(
          { error: "Acceso denegado. El rol Empleado no tiene acceso a este recurso clínico." },
          { status: 403 }
        )
      }
    } else {
      // Para Páginas Frontend
      const pathsParaBloquear = [...pathsBloqueadosParaEmpleado, "/clinica/servicios"]
      const esPaginaBloqueada = pathsParaBloquear.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
      )
      if (esPaginaBloqueada) {
        return NextResponse.redirect(new URL("/acceso-denegado", request.url))
      }
    }
  }

  // Rutas de administración general
  if (rolNombre !== "ADMIN") {
    if (isApiRoute) {
      if (pathname.startsWith("/api/admin") && !(rolNombre === "EMPLEADO" && pathname.startsWith("/api/admin/catalogo"))) {
        return NextResponse.json(
          { error: "Acceso denegado. Se requieren privilegios de Administrador." },
          { status: 403 }
        )
      }
    } else {
      if (pathname.startsWith("/admin") && !(rolNombre === "EMPLEADO" && pathname.startsWith("/admin/catalogo"))) {
        return NextResponse.redirect(new URL("/acceso-denegado", request.url))
      }
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets|favicon.ico|sw.js).*)",
  ],
}
