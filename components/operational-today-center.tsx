"use client"

import Link from "next/link"
import useSWR from "swr"
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardList, PackageSearch, ReceiptText, WalletCards } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

interface OperationalAlert {
  id: string
  tipo: "VENCIMIENTO" | "RECETA" | "STOCK" | "CAJA"
  titulo: string
  total: number
  nivel: "CRITICO" | "ATENCION" | "SANO"
  accion: string
  href: string
  detalle: Array<{ principal: string; secundario: string }>
}

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || "No se pudo cargar el centro operativo")
  return data
}

const icons = { VENCIMIENTO: PackageSearch, RECETA: ClipboardList, STOCK: ReceiptText, CAJA: WalletCards }
const tones = {
  CRITICO: { label: "Urgente", count: "text-red-700 dark:text-red-300" },
  ATENCION: { label: "Revisar", count: "text-amber-700 dark:text-amber-300" },
  SANO: { label: "Pendiente", count: "text-emerald-700 dark:text-emerald-300" },
}

export function OperationalTodayCenter() {
  const { data, error, isLoading, mutate } = useSWR<{ alertas: OperationalAlert[] }>("/api/dashboard/hoy", fetcher, { refreshInterval: 60000 })
  const alertas = (data?.alertas || []).filter(alerta => Number(alerta.total) > 0)
  const pendientes = alertas.reduce((sum, alerta) => sum + Number(alerta.total || 0), 0)

  return (
    <section className="mb-8" aria-labelledby="centro-operativo-title">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <div>
          <h2 id="centro-operativo-title" className="text-xl font-semibold tracking-tight">Para atender ahora</h2>
          <p className="mt-1 text-sm text-muted-foreground">Lo pendiente, ordenado para pasar a la acción.</p>
        </div>
        {!isLoading && !error && pendientes > 0 && <span className="shrink-0 text-sm font-medium text-muted-foreground">{pendientes} pendientes</span>}
      </div>

      {error ? (
        <Card className="flex-row flex-wrap items-center justify-between gap-3 p-5 text-sm" role="alert"><p>No se pudo actualizar el centro operativo.</p><Button variant="outline" size="sm" onClick={() => mutate()}>Reintentar</Button></Card>
      ) : isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-20 rounded-lg" />)}</div>
      ) : alertas.length === 0 ? (
        <Card className="flex-row items-center gap-4 border-emerald-500/20 bg-emerald-500/5 p-6 shadow-none">
          <CheckCircle2 className="size-5 text-emerald-700 dark:text-emerald-300" />
          <div><p className="text-sm font-semibold">Todo al día</p><p className="text-xs text-muted-foreground">No hay asuntos pendientes para este momento.</p></div>
        </Card>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {alertas.sort((a, b) => (a.nivel === "CRITICO" ? -1 : 0) - (b.nivel === "CRITICO" ? -1 : 0)).map((alerta) => {
            const Icon = icons[alerta.tipo as keyof typeof icons] || AlertTriangle
            const tone = tones[alerta.nivel as keyof typeof tones] || tones.ATENCION
            return (
              <div key={alerta.id} className="flex flex-col gap-3 border-b border-border p-5 last:border-0 sm:flex-row sm:items-center sm:gap-4">
                <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground sm:grid"><Icon className="size-5" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{alerta.titulo}</h3><span className={`rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums ${tone.count}`}>{tone.label} · {alerta.total}</span></div>
                  {alerta.detalle?.[0] && <p className="mt-1 truncate text-xs text-muted-foreground">{alerta.detalle[0].principal} · {alerta.detalle[0].secundario}</p>}
                </div>
                <Button asChild variant="outline" className="min-h-11 w-full shrink-0 sm:w-auto">
                  <Link href={alerta.href}>{alerta.accion}<ArrowRight className="size-4" /></Link>
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
