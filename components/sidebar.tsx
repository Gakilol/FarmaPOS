"use client"

import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import { useState } from "react"
import { useTheme } from "next-themes"
import { LogOut, Menu, Moon, Sun, ChevronDown, LayoutDashboard, Plus, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet"
import { useCurrentUser } from "@/app/hooks/useCurrentUser"
import { getNavigationModules, getActiveNavigationHref } from "@/lib/navigation"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { isRolePreviewPage, rolePreviewEndpoint, rolePreviewQuery, rolePreviews, type RolePreview } from "@/lib/role-preview"
import { toast } from "sonner"

export function Sidebar() {
  const router = useRouter()
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const [loggingOut, setLoggingOut] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const { user, loading } = useCurrentUser()
  const [switchingPreview, setSwitchingPreview] = useState(false)
  const preview = user?.previewRole
  const modules = getNavigationModules(user?.rolNombre ?? "").map((module) => preview
    ? { ...module, links: module.links.filter(({ href }) => isRolePreviewPage(preview, href)) }
    : module).filter((module) => module.links.length > 0)
  const activeHref = getActiveNavigationHref(modules, pathname)
  const initials = user?.nombreCompleto.split(" ").map((name) => name[0]).join("").slice(0, 2).toUpperCase()
  const roleLabel = user?.rolNombre === "ADMIN" ? "Administrador" : user?.rolNombre === "DOCTOR" ? "Podólogo" : user?.rolNombre === "RECEPCIONISTA" ? "Recepcionista" : "Empleado"

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await fetch("/api/auth/logout", { method: "POST" })
      router.push("/login")
    } finally { setLoggingOut(false) }
  }

  async function changePreview(role?: RolePreview) {
    setSwitchingPreview(true)
    try {
      const response = await fetch(rolePreviewEndpoint, role ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }),
      } : { method: "DELETE" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo cambiar de vista")
      window.location.replace(role ? data.href : "/")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar de vista")
      setSwitchingPreview(false)
    }
  }

  const returnToAdmin = <Button type="button" size="sm" variant="outline" disabled={switchingPreview} onClick={() => void changePreview()}>
    {switchingPreview ? "Volviendo…" : "Volver a administración"}
  </Button>

  const content = (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-5">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Plus aria-hidden="true" className="size-6" strokeWidth={2.5} /></div>
        <div>
          <p className="text-lg font-bold tracking-tight">FarmaPOS</p>
          <p className="text-xs text-muted-foreground">Farmacia y podología</p>
        </div>
      </div>
      {preview && <div className="grid gap-2 border-b border-border bg-primary/5 px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><Eye aria-hidden="true" className="size-4 text-primary" /> Viendo como {roleLabel}</p>
        <p className="text-xs text-muted-foreground">Solo lectura · Datos de demostración{preview === "EMPLEADO" ? " y productos activos" : ""}</p>
        {returnToAdmin}
      </div>}
      <nav className="workspace-nav min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Navegación principal">
        {user && !preview && <Link href="/" aria-current={pathname === "/" ? "page" : undefined} onClick={() => setIsMobileOpen(false)} className={`mb-3 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pathname === "/" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><LayoutDashboard className="size-[18px] shrink-0" />Inicio</Link>}
        {loading ? <p className="px-3 text-sm text-muted-foreground">Cargando módulos…</p> : modules.map((module) => {
          const active = activeHref !== "/" && module.links.some((item) => item.href === activeHref)
          return (
            <details key={`${module.id}-${pathname}`} open={active} className="group/module">
              <summary className={`flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden ${active ? "text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <module.icon className="size-[18px] shrink-0" />
                <span className="min-w-0 flex-1 text-sm font-semibold">{module.title}</span>
                <ChevronDown className="size-4 shrink-0 transition-transform duration-150 group-open/module:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="ml-5 space-y-0.5 border-l border-border pl-2 pb-2">
                {module.links.filter((item) => item.href !== "/").map((item) => (
                  <Link key={item.href} href={preview ? `${item.href}?${rolePreviewQuery}=${preview}` : item.href} aria-current={activeHref === item.href ? "page" : undefined} onClick={() => setIsMobileOpen(false)} className={`flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeHref === item.href ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                    <item.icon className="size-4 shrink-0" /><span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </details>
          )
        })}
      </nav>
      <div className="shrink-0 space-y-1 border-t border-border p-3">
        {user?.rolNombre === "ADMIN" && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" disabled={switchingPreview} className="w-full justify-start gap-3 text-muted-foreground"><Eye aria-hidden="true" className="size-4" />{switchingPreview ? "Abriendo vista…" : "Ver como…"}</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-48">
            {(Object.keys(rolePreviews) as RolePreview[]).map((role) => <DropdownMenuItem key={role} onSelect={() => void changePreview(role)}>{rolePreviews[role].label}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>}
        <button onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Sun aria-hidden="true" className="hidden size-4 dark:block" /><Moon aria-hidden="true" className="size-4 dark:hidden" />
          <span className="hidden dark:inline">Modo claro</span><span className="dark:hidden">Modo oscuro</span>
        </button>
        {user && <div className="flex items-center gap-3 px-3 py-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{initials}</span>
          <div className="min-w-0"><p className="truncate text-sm font-medium">{user.nombreCompleto}</p><p className="text-xs text-muted-foreground">{roleLabel}</p></div>
        </div>}
        <Button onClick={handleLogout} disabled={loggingOut || !user} variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
          <LogOut className="size-4" />{loggingOut ? "Cerrando…" : "Cerrar sesión"}
        </Button>
      </div>
    </>
  )

  return <>
    <aside className="workspace-sidebar sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-card md:flex">{content}</aside>
    {preview && !isMobileOpen && <div className="fixed inset-x-0 top-0 z-30 flex min-h-16 items-center justify-between gap-1 border-b bg-card pb-2 pl-16 pr-2 pt-2 md:hidden">
      <div className="min-w-0"><p className="text-xs font-semibold">Viendo como {roleLabel}</p><p className="text-xs text-muted-foreground">Solo lectura</p></div>
      {returnToAdmin}
    </div>}
    <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Abrir navegación" className="fixed left-4 top-4 z-40 size-11 bg-card md:hidden"><Menu className="size-5" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 max-w-[90vw] gap-0 p-0">
        <SheetTitle className="sr-only">Módulos de FarmaPOS</SheetTitle>
        <SheetDescription className="sr-only">Navegación disponible según tu rol.</SheetDescription>
        {content}
      </SheetContent>
    </Sheet>
  </>
}
