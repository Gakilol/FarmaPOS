import type { z } from "zod"
import { appointmentDateFields } from "../appointments"
import { getManaguaTodayStr, toManaguaStartOfDay } from "../timezone"
import type { GetAppointmentScheduleSchema } from "./schemas"

const dayInMilliseconds = 86_400_000
export const appointmentScheduleLimit = 30

export function getAppointmentScheduleRange(filters: z.infer<typeof GetAppointmentScheduleSchema>) {
  const reference = toManaguaStartOfDay(filters.fecha ?? getManaguaTodayStr())
  const start = new Date(+reference + (!filters.fecha && filters.periodo === "manana" ? dayInMilliseconds : 0))
  const end = new Date(+start + (filters.periodo === "semana" ? 7 : 1) * dayInMilliseconds)
  return { start, end }
}

type ScheduleEntry = { fecha: Date | string; estado: string; podologo: { nombreCompleto: string } | null }

export function appointmentScheduleResult(range: { start: Date; end: Date }, entries: ScheduleEntry[]) {
  return {
    desde: appointmentDateFields(range.start).date,
    hasta: appointmentDateFields(new Date(+range.end - 1)).date,
    hayMas: entries.length > appointmentScheduleLimit,
    citas: entries.slice(0, appointmentScheduleLimit).map(({ fecha, estado, podologo }) => ({
      fecha: new Date(fecha).toISOString(), estado, podologo: podologo?.nombreCompleto ?? null,
    })),
  }
}
