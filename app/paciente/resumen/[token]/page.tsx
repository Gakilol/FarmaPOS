"use client"

import { use } from "react"
import useSWR from "swr"
import { CalendarDays, FileText, Pill, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

type PatientSummary = {
  paciente: { nombreCompleto: string } | null
  expiracion: string
  citas: Array<{ id: number; fecha: string; motivo: string | null }>
  recetas: Array<{ codigoReceta: string; estado: string; detalles: Array<{ cantidad: number; cantidadFacturada: number; indicaciones: string | null; producto: { nombre: string } }> }>
  examenes: Array<{ nombre: string; fechaExamen: string; resultado: string | null; interpretacion: string | null }>
}

const fetcher = async (url: string): Promise<PatientSummary> => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(response.status === 410 ? "El enlace ha expirado o fue revocado." : "No se pudo abrir el resumen en este momento.")
  if (!data) throw new Error("No se pudo abrir el resumen en este momento.")
  return data
}

const dateTime = (value: string) => new Intl.DateTimeFormat("es-NI", { dateStyle: "long", timeStyle: "short" }).format(new Date(value))

export default function ResumenPacientePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const { data, error, isLoading } = useSWR(`/api/paciente/resumen/${token}`, fetcher, { revalidateOnFocus: false })

  if (isLoading) return <main className="mx-auto max-w-4xl space-y-4 p-6" aria-label="Cargando resumen"><Skeleton className="h-28" /><Skeleton className="h-40" /><Skeleton className="h-40" /></main>
  if (error || !data) return (
    <main className="mx-auto max-w-xl p-6 pt-20"><Card className="p-6 shadow-none">
      <h1 className="text-xl font-semibold">Enlace no disponible</h1>
      <p className="mt-2 text-sm text-muted-foreground">{error?.message || "No se pudo cargar el resumen."} Solicita un nuevo enlace a la clínica.</p>
    </Card></main>
  )

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-4 pt-8 sm:p-8 print:max-w-none print:p-0">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">FarmaPOS · Resumen protegido</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{data.paciente?.nombreCompleto || "Paciente"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Disponible hasta {dateTime(data.expiracion)}</p>
        </div>
        <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer className="size-4" /> Imprimir</Button>
      </header>

      <section aria-labelledby="citas-title">
        <h2 id="citas-title" className="mb-3 flex items-center gap-2 text-lg font-semibold"><CalendarDays className="size-5 text-primary" /> Próximas citas</h2>
        {data.citas.length ? <div className="space-y-2">{data.citas.map((cita) => (
          <Card key={cita.id} className="gap-1 p-4 shadow-none"><p className="font-semibold">{dateTime(cita.fecha)}</p><p className="text-sm text-muted-foreground">{cita.motivo || "Consulta programada"}</p></Card>
        ))}</div> : <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">No hay citas próximas.</p>}
      </section>

      <section aria-labelledby="recetas-title">
        <h2 id="recetas-title" className="mb-3 flex items-center gap-2 text-lg font-semibold"><Pill className="size-5 text-primary" /> Recetas</h2>
        {data.recetas.length ? <div className="space-y-2">{data.recetas.map((receta) => (
          <Card key={receta.codigoReceta} className="gap-3 p-4 shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2"><strong>{receta.codigoReceta}</strong><span className="text-xs text-muted-foreground">{receta.estado.replaceAll("_", " ")}</span></div>
            <ul className="space-y-2">{receta.detalles.map((detalle, index) => (
              <li key={`${receta.codigoReceta}-${index}`} className="border-t border-border pt-2 text-sm">
                <span className="font-medium">{detalle.producto.nombre}</span><span className="text-muted-foreground"> · {detalle.cantidadFacturada}/{detalle.cantidad} surtido</span>
                {detalle.indicaciones && <p className="mt-1 text-muted-foreground">{detalle.indicaciones}</p>}
              </li>
            ))}</ul>
          </Card>
        ))}</div> : <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">No hay recetas para mostrar.</p>}
      </section>

      {data.examenes.length > 0 && <section aria-labelledby="resultados-title">
        <h2 id="resultados-title" className="mb-3 flex items-center gap-2 text-lg font-semibold"><FileText className="size-5 text-primary" /> Resultados autorizados</h2>
        <div className="space-y-2">{data.examenes.map((examen, index) => (
          <Card key={`${examen.nombre}-${examen.fechaExamen}-${index}`} className="gap-1 p-4 shadow-none">
            <div className="flex flex-wrap justify-between gap-2"><strong>{examen.nombre}</strong><span className="text-xs text-muted-foreground">{dateTime(examen.fechaExamen)}</span></div>
            <p className="text-sm">{examen.resultado || "Resultado pendiente"}</p>
            {examen.interpretacion && <p className="text-sm text-muted-foreground">{examen.interpretacion}</p>}
          </Card>
        ))}</div>
      </section>}
    </main>
  )
}
