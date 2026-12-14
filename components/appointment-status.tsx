import { APPOINTMENT_LABELS, type AppointmentStatus } from "@/lib/appointments"

const colors: Record<AppointmentStatus, string> = {
  PENDIENTE: "border-amber-600/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  CONFIRMADA: "border-primary/25 bg-accent text-accent-foreground",
  EN_PROGRESO: "border-blue-600/25 bg-blue-500/10 text-blue-800 dark:text-blue-300",
  REPROGRAMADA: "border-violet-600/25 bg-violet-500/10 text-violet-800 dark:text-violet-300",
  COMPLETADA: "border-border bg-muted text-muted-foreground",
  CANCELADA: "border-destructive/25 bg-destructive/10 text-destructive",
  NO_SHOW: "border-border bg-muted text-muted-foreground",
}
export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${colors[status]}`}>{APPOINTMENT_LABELS[status]}</span>
}
