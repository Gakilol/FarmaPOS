"use client"

import Link from "next/link"
import useSWR from "swr"
import { AlertTriangle, ArrowRight, Bell, CheckCircle2 } from "lucide-react"

import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

interface Reminder {
  id: string
  prioridad: "ALTA" | "MEDIA" | "BAJA"
  titulo: string
  detalle: string
  href: string
  fechaObjetivo?: string | null
}

interface ReminderResponse {
  recordatorios: Reminder[]
  total: number
  generadoEn: string
}

const fetcher = async (url: string): Promise<ReminderResponse> => {
  const response = await fetch(url, { cache: "no-store" })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || "No se pudieron cargar los recordatorios")
  return payload
}

const PRIORITY_STYLE: Record<Reminder["prioridad"], string> = {
  ALTA: "bg-red-500/10 text-red-700 dark:text-red-300",
  MEDIA: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  BAJA: "bg-muted text-muted-foreground",
}

export function DashboardReminders() {
  const { data, error, isLoading } = useSWR<ReminderResponse>("/api/recordatorios", fetcher, {
    revalidateOnFocus: false,
  })
  const items = data?.recordatorios.slice(0, 5) || []

  return (
    <Card className="gap-0 border-border/70 p-5 shadow-none lg:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-primary" />
            <h2 className="text-base font-semibold">Próximas acciones</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Ordenadas por prioridad para tu rol</p>
        </div>
        {data && <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground">{data.total}</span>}
      </div>

      {error ? (
        <div className="mt-5 rounded-lg bg-red-500/5 p-4 text-sm text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" />No se pudieron actualizar las acciones.</div>
        </div>
      ) : isLoading ? (
        <div className="mt-5 space-y-3">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 rounded-lg" />)}</div>
      ) : items.length === 0 ? (
        <div className="mt-5 flex min-h-56 flex-col items-center justify-center rounded-lg bg-emerald-500/5 p-6 text-center">
          <CheckCircle2 className="size-8 text-emerald-600" />
          <p className="mt-3 text-sm font-medium">Sin recordatorios pendientes</p>
          <p className="mt-1 text-xs text-muted-foreground">Tu cola operativa está al día.</p>
        </div>
      ) : (
        <div className="mt-5 divide-y divide-border/60">
          {items.map((item) => (
            <Link key={item.id} href={item.href} className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 py-3 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className={`rounded px-1.5 py-1 text-[9px] font-bold tracking-wide ${PRIORITY_STYLE[item.prioridad]}`}>{item.prioridad}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.titulo}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.detalle}</p>
              </div>
              <ArrowRight className="size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}
