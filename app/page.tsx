"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CircleDollarSign,
  ClipboardCheck,
  PackageSearch,
  Pill,
  ReceiptText,
  ShoppingCart,
  Stethoscope,
  TrendingUp,
  Users,
} from "lucide-react"

import { useCurrentUser } from "@/app/hooks/useCurrentUser"
import { DashboardReminders } from "@/components/dashboard-reminders"
import { OperationalTodayCenter } from "@/components/operational-today-center"
import { Sidebar } from "@/components/sidebar"
import { ModuleShortcuts } from "@/components/module-shortcuts"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { getManaguaTodayStr } from "@/lib/timezone"
import type { DashboardMetric, DashboardSummary } from "@/lib/dashboard-contract"
import { DASHBOARD_PERIODS, type DashboardPeriod } from "@/lib/dashboard-period"
import styles from "./dashboard.module.css"

const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  diario: "1 día",
  semanal: "7 días",
  quincenal: "15 días",
  mensual: "30 días",
}

const METRIC_ICONS = {
  sales: ReceiptText,
  revenue: CircleDollarSign,
  profit: TrendingUp,
  "low-stock": PackageSearch,
  expiring: AlertTriangle,
  prescriptions: Pill,
  appointments: CalendarDays,
  attentions: Stethoscope,
  patients: Users,
} as const

const TONE_STYLES: Record<DashboardMetric["tone"], { icon: string; value: string }> = {
  default: { icon: "bg-primary/10 text-primary", value: "text-foreground" },
  success: { icon: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", value: "text-emerald-700 dark:text-emerald-300" },
  warning: { icon: "bg-amber-500/10 text-amber-700 dark:text-amber-400", value: "text-amber-800 dark:text-amber-300" },
  danger: { icon: "bg-red-500/10 text-red-700 dark:text-red-400", value: "text-red-800 dark:text-red-300" },
}

const fetcher = async (url: string): Promise<DashboardSummary> => {
  const response = await fetch(url, { cache: "no-store" })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || "No se pudo cargar el dashboard")
  return payload
}

function formatValue(value: number, format: DashboardMetric["format"] | "currency" | "number") {
  if (format === "currency") {
    return new Intl.NumberFormat("es-NI", { style: "currency", currency: "NIO", maximumFractionDigits: 2 }).format(value)
  }
  if (format === "percentage") return `${value.toFixed(1)}%`
  return new Intl.NumberFormat("es-NI", { maximumFractionDigits: 0 }).format(value)
}

function formatPeriodDate(value: string) {
  return value.split("-").reverse().join("/")
}

function DashboardLoading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-36 rounded-xl" />)}
    </div>
  )
}

function MetricCard({ metric: item }: { metric: DashboardMetric }) {
  const Icon = METRIC_ICONS[item.id as keyof typeof METRIC_ICONS] || Activity
  const tone = TONE_STYLES[item.tone]
  const content = (
    <Card className="group gap-0 border-border/70 p-5 shadow-none transition-colors duration-150 hover:border-primary/30">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{item.label}</p>
          <p className={`mt-3 text-3xl font-semibold tracking-tight tabular-nums ${tone.value}`}>{formatValue(item.value, item.format)}</p>
        </div>
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone.icon}`}><Icon className="size-5" /></span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <p className="text-xs text-muted-foreground">{item.detail}</p>
        {item.href && <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />}
      </div>
    </Card>
  )

  return item.href ? <Link href={item.href} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</Link> : content
}

function ActivityChart({ summary }: { summary: DashboardSummary }) {
  const maximum = Math.max(...summary.chart.points.map((point) => point.value), 1)

  return (
    <Card className="gap-0 border-border/70 p-5 shadow-none lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">{summary.chart.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{summary.chart.description}</p>
        </div>
        <span className="whitespace-nowrap rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">{formatPeriodDate(summary.range.startDate)} — {formatPeriodDate(summary.range.endDate)}</span>
      </div>

      {summary.chart.points.length === 0 ? (
        <div className="mt-6 flex min-h-56 flex-col items-center justify-center rounded-lg bg-muted/25 px-6 text-center">
          <ClipboardCheck className="size-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm font-medium">Sin actividad en el periodo</p>
          <p className="mt-1 text-xs text-muted-foreground">Los movimientos aparecerán aquí cuando sean registrados.</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto pb-1">
          <div
            className="flex h-56 items-end gap-2"
            style={{ minWidth: `${Math.max(summary.chart.points.length * 34, 320)}px` }}
            role="img"
            aria-label={`${summary.chart.title}. ${summary.chart.points.map((point) => `${point.label}: ${formatValue(point.value, summary.chart.format)}`).join(", ")}`}
          >
            {summary.chart.points.map((point) => (
              <div key={point.date} className="group flex min-w-6 flex-1 flex-col items-center justify-end gap-2">
                <span className="text-[10px] font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  {formatValue(point.value, summary.chart.format)}
                </span>
                <div className="flex h-40 w-full items-end rounded-md bg-muted/35 p-1">
                  <div
                    className="w-full rounded-sm bg-primary/80 transition-colors duration-150 group-hover:bg-primary"
                    style={{ height: `${Math.max((point.value / maximum) * 100, 4)}%` }}
                  />
                </div>
                <span className="truncate text-[10px] tabular-nums text-muted-foreground">{point.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

function Rankings({ summary }: { summary: DashboardSummary }) {
  if (!summary.rankings.length) return null

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {summary.rankings.map((ranking) => {
        const maximum = Math.max(...ranking.items.map((item) => item.value), 1)
        return (
          <Card key={ranking.id} className="gap-0 border-border/70 p-5 shadow-none lg:p-6">
            <div className="flex items-center gap-2">
              {ranking.id === "productos" ? <Pill className="size-4 text-primary" /> : <Users className="size-4 text-primary" />}
              <h2 className="text-base font-semibold">{ranking.title}</h2>
            </div>
            {ranking.items.length === 0 ? (
              <p className="mt-6 rounded-lg bg-muted/25 p-6 text-center text-sm text-muted-foreground">Aún no hay datos para este periodo.</p>
            ) : (
              <ol className="mt-5 space-y-4">
                {ranking.items.map((item, index) => (
                  <li key={item.id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 gap-y-1">
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                    <p className="truncate text-sm font-medium">{item.label}</p>
                    <p className="text-sm font-semibold tabular-nums">{formatValue(item.value, item.format)}</p>
                    <div className="col-start-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/70" style={{ width: `${(item.value / maximum) * 100}%` }} />
                    </div>
                    <p className="text-[10px] text-muted-foreground">{item.detail}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function QuickActions({ role }: { role?: "ADMIN" | "EMPLEADO" | "DOCTOR" | "RECEPCIONISTA" }) {
  if (!role || role === "RECEPCIONISTA") return null
  const actions = role === "DOCTOR"
    ? [
        { href: "/clinica/dashboard", label: "Resumen clínico", icon: Activity },
        { href: "/pacientes", label: "Buscar paciente", icon: Users },
      ]
    : [
        { href: "/ventas/nueva", label: "Nueva venta", icon: ShoppingCart },
        { href: "/ventas/nueva?modo=receta", label: "Surtir receta", icon: Pill },
        { href: "/inventario", label: "Revisar inventario", icon: PackageSearch },
      ]

  return (
    <div className={styles.actions} aria-label="Acciones rápidas">
      {actions.map((action, index) => (
        <Button key={action.href} asChild variant={index === 0 ? "default" : "outline"}>
          <Link href={action.href}><action.icon className="size-4" />{action.label}</Link>
        </Button>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { user, loading: loadingUser } = useCurrentUser()
  const [period, setPeriod] = useState<DashboardPeriod>("semanal")
  const [date, setDate] = useState(getManaguaTodayStr)
  const { data, error, isLoading, mutate } = useSWR<DashboardSummary>(`/api/dashboard/resumen?periodo=${period}&fecha=${date}`, fetcher, {
    revalidateOnFocus: false,
  })

  const roleContext = user?.rolNombre === "DOCTOR"
    ? "Tu atención clínica, en un solo lugar"
    : "Lo necesario para empezar la jornada"
  const overviewMetrics = data?.metrics.filter((item) => !["low-stock", "expiring", "prescriptions"].includes(item.id)).slice(0, 3) || []

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main id="main-content" className="min-w-0 flex-1 overflow-auto">
        <div className={styles.workspace}>
          <header className={styles.header}>
            <div>
              <h1 className={styles.title}>
                Tu jornada, en orden.
              </h1>
              <p className={styles.subtitle}>{loadingUser ? "Preparando tu espacio de trabajo…" : `Hola, ${user?.nombreCompleto?.split(" ")[0] || "Usuario"}. ${roleContext}.`}</p>
            </div>
            <QuickActions role={user?.rolNombre} />
          </header>

          <section className={styles.overview} aria-label="Resumen del periodo">
            <div className={styles.sectionHeading}><h2>De un vistazo</h2><span>{data ? `${formatPeriodDate(data.range.startDate)} — ${formatPeriodDate(data.range.endDate)}` : "Cargando periodo…"}</span></div>
            {error ? <div className={styles.summaryError} role="alert"><AlertTriangle aria-hidden="true" className="size-4" /><p>No se pudo actualizar el resumen.</p><Button variant="ghost" size="sm" onClick={() => mutate()}>Reintentar</Button></div> : isLoading && !data ? <div className={styles.summaryGrid}>{[0, 1, 2].map(item => <Skeleton key={item} className="h-24 rounded-xl" />)}</div> : overviewMetrics.length > 0 ? (
              <div className={styles.summaryGrid}>
                {overviewMetrics.map((item) => (
                  <div key={item.id} className={styles.summaryItem}>
                    <span className={styles.summaryIcon}>{(() => { const Icon = METRIC_ICONS[item.id as keyof typeof METRIC_ICONS] || Activity; return <Icon aria-hidden="true" className="size-5" /> })()}</span>
                    <div><p className={styles.metricLabel}>{item.label}</p><p className={styles.metricValue}>{formatValue(item.value, item.format)}</p><p className={styles.metricDetail}>{item.detail}</p></div>
                    {item.href && <Link href={item.href} aria-label={`Ver ${item.label.toLocaleLowerCase("es")}`} className={styles.metricLink}><ArrowRight aria-hidden="true" className="size-4" /></Link>}
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-muted-foreground">No hay indicadores disponibles para este periodo.</p>}
          </section>

          <OperationalTodayCenter />

          <ModuleShortcuts role={user?.rolNombre} />

          <details className="group mb-8 rounded-xl border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold hover:text-primary focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              Ver tendencias e indicadores <span className="text-xs font-normal text-muted-foreground group-open:hidden">Abrir análisis</span><span className="hidden text-xs font-normal text-muted-foreground group-open:inline">Cerrar análisis</span>
            </summary>
            <div className="border-t border-border p-4 md:p-6">
              <section className="mb-6" aria-labelledby="summary-title">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 id="summary-title" className="text-lg font-semibold">Indicadores del periodo</h2>
                  <div className="flex max-w-full overflow-x-auto rounded-lg bg-muted/45 p-1" aria-label="Periodo del dashboard">
                    {DASHBOARD_PERIODS.map((item) => (
                      <button key={item} type="button" onClick={() => setPeriod(item)} aria-pressed={period === item}
                        className={`min-h-9 shrink-0 rounded-md px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring ${period === item ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                        {PERIOD_LABELS[item]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-4 flex flex-wrap items-end gap-3">
                  <label className="grid gap-1.5 text-sm font-medium" htmlFor="dashboard-date">{period === "diario" ? "Fecha" : "Hasta la fecha"}<Input id="dashboard-date" type="date" value={date} className="min-h-11 w-auto" onChange={e => { if (e.target.value) setDate(e.target.value) }} /></label>
                  <Button variant="outline" onClick={() => setDate(getManaguaTodayStr())}>Volver a hoy</Button>
                  <p className="pb-2 text-xs text-muted-foreground">Selecciona cualquier día del calendario. Los periodos terminan en esa fecha.</p>
                </div>
                {error ? (
              <Card className="gap-3 border-red-500/25 bg-red-500/5 p-5 shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-300"><AlertTriangle className="size-4" />No fue posible cargar el resumen</div>
                <p className="text-xs text-muted-foreground">La operación diaria sigue disponible. Intenta actualizar este bloque.</p>
                <Button variant="outline" size="sm" className="w-fit" onClick={() => mutate()}>Reintentar</Button>
              </Card>
                ) : isLoading && !data ? (
              <DashboardLoading />
                ) : data ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {data.metrics.map((item) => <MetricCard key={item.id} metric={item} />)}
              </div>
                ) : null}
              </section>

              {data && (
            <section className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]" aria-label="Tendencia y recordatorios">
              <ActivityChart summary={data} />
              <DashboardReminders />
            </section>
              )}

              {data && <Rankings summary={data} />}
            </div>
          </details>
        </div>
      </main>
    </div>
  )
}
