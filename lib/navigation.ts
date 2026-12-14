import {
  LayoutDashboard, Package, Users, ShoppingCart, TrendingUp, Settings,
  Truck, ClipboardList, Sparkles, Layers, Activity, Tag, Stethoscope,
  Banknote, Share2, BellRing, Boxes, BrainCircuit, CalendarDays, type LucideIcon,
} from "lucide-react"

export interface NavigationLink { href: string; label: string; icon: LucideIcon }
export interface NavigationModule {
  id: string
  title: string
  description: string
  icon: LucideIcon
  links: NavigationLink[]
}

const assistantLink = { href: "/ia", label: "Asistente IA", icon: Sparkles }

export function getNavigationModules(role: string): NavigationModule[] {
  if (role === "RECEPCIONISTA") return [{
    id: "podologia", title: "Podología", description: "Agenda y reservas", icon: CalendarDays,
    links: [{ href: "/citas", label: "Citas de podología", icon: CalendarDays }],
  }, {
    id: "ia", title: "Inteligencia artificial", description: "Asistencia para la agenda", icon: Sparkles,
    links: [assistantLink],
  }]
  if (!["ADMIN", "DOCTOR", "EMPLEADO"].includes(role)) return []
  const admin = role === "ADMIN"
  const clinical = admin || role === "DOCTOR"
  const pharmacy = admin || role === "EMPLEADO"
  return [
    {
      id: "diario", title: "Trabajo diario", description: "Tu operación de hoy", icon: LayoutDashboard,
      links: [
        { href: "/", label: "Inicio", icon: LayoutDashboard },
        ...(pharmacy ? [
          { href: "/ventas/nueva", label: "Nueva venta", icon: ShoppingCart },
          { href: "/caja", label: "Caja", icon: Banknote },
          { href: "/ventas/historial", label: "Historial de ventas", icon: ClipboardList },
          { href: "/admin/catalogo", label: "Catálogo y pedidos", icon: ShoppingCart },
          { href: "/clientes", label: "Clientes", icon: Users },
        ] : []),
        { href: "/recordatorios", label: "Recordatorios", icon: BellRing },
      ],
    },
    ...(clinical ? [{
      id: "podologia", title: "Podología", description: "Pacientes y atención", icon: Stethoscope,
      links: [
        { href: "/citas", label: "Citas de podología", icon: CalendarDays },
        { href: "/clinica", label: "Atención clínica", icon: Stethoscope },
        { href: "/clinica/dashboard", label: "Resumen clínico", icon: Activity },
        { href: "/pacientes", label: "Pacientes", icon: Users },
        { href: "/pacientes/resumen", label: "Resumen compartible", icon: Share2 },
        { href: "/clinica/servicios", label: "Servicios", icon: Activity },
      ],
    }] : []),
    ...(admin ? [{
      id: "inventario", title: "Inventario", description: "Productos y abastecimiento", icon: Boxes,
      links: [
        { href: "/productos", label: "Productos", icon: Package },
        { href: "/inventario", label: "Existencias y lotes", icon: Boxes },
        { href: "/proveedores", label: "Proveedores", icon: Truck },
        { href: "/compras", label: "Compras", icon: ShoppingCart },
      ],
    }] : []),
    {
      id: "ia", title: "Inteligencia artificial", description: "Asistencia según tu rol", icon: Sparkles,
      links: [
        assistantLink,
        ...(admin ? [
          { href: "/ia/recomendaciones", label: "Alertas inteligentes", icon: BrainCircuit },
        ] : []),
      ],
    },
    ...(admin ? [{
      id: "configuracion", title: "Configuración", description: "Administración y catálogos", icon: Settings,
      links: [
        { href: "/reportes", label: "Reportes", icon: TrendingUp },
        { href: "/usuarios", label: "Usuarios y roles", icon: Users },
        { href: "/auditoria", label: "Auditoría", icon: ClipboardList },
        { href: "/admin/categorias", label: "Categorías", icon: Layers },
        { href: "/admin/laboratorios", label: "Laboratorios", icon: Package },
        { href: "/admin/formas-farmaceuticas", label: "Formas farmacéuticas", icon: Settings },
        { href: "/admin/descuentos", label: "Descuentos", icon: Tag },
      ],
    }] : []),
  ]
}

/** La ruta más específica evita marcar Pacientes y Resumen simultáneamente. */
export function getActiveNavigationHref(modules: NavigationModule[], pathname: string) {
  return modules.flatMap((module) => module.links)
    .filter(({ href }) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
}
