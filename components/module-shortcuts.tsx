import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { getNavigationModules } from "@/lib/navigation"

/** Accesos al mismo mapa de módulos que utiliza la navegación lateral. */
export function ModuleShortcuts({ role }: { role?: string }) {
  const modules = getNavigationModules(role ?? "").filter((module) => module.id !== "diario")
  if (!modules.length) return null
  return (
    <section className="mb-8" aria-labelledby="modules-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="modules-title" className="text-base font-semibold">Tus módulos</h2>
        <span className="text-xs text-muted-foreground">Accesos según tu rol</span>
      </div>
      <div className="grid gap-x-6 rounded-xl border border-border bg-card px-5 sm:grid-cols-2">
        {modules.map((module) => (
          <Link key={module.id} href={module.links[0].href} className="module-shortcut group flex items-center gap-3 rounded-md py-4 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="grid size-9 shrink-0 place-items-center text-primary"><module.icon className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{module.title}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{module.description}</span></span>
            <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </section>
  )
}
