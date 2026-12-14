import { getManaguaTodayStr, toManaguaEndOfDay, toManaguaStartOfDay } from "./timezone"

export const DASHBOARD_PERIODS = ["diario", "semanal", "quincenal", "mensual"] as const

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]

const PERIOD_DAYS: Record<DashboardPeriod, number> = {
  diario: 1,
  semanal: 7,
  quincenal: 15,
  mensual: 30,
}

export function parseDashboardPeriod(value: string | null): DashboardPeriod {
  return DASHBOARD_PERIODS.includes(value as DashboardPeriod)
    ? (value as DashboardPeriod)
    : "semanal"
}

function shiftIsoDate(date: string, days: number) {
  const shifted = new Date(`${date}T00:00:00.000Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

export function getDashboardPeriodRange(period: DashboardPeriod, today = getManaguaTodayStr()) {
  const days = PERIOD_DAYS[period]
  const currentStartDate = shiftIsoDate(today, -(days - 1))
  const previousEndDate = shiftIsoDate(currentStartDate, -1)
  const previousStartDate = shiftIsoDate(previousEndDate, -(days - 1))

  return {
    days,
    current: {
      startDate: currentStartDate,
      endDate: today,
      start: toManaguaStartOfDay(currentStartDate),
      end: toManaguaEndOfDay(today),
    },
    previous: {
      startDate: previousStartDate,
      endDate: previousEndDate,
      start: toManaguaStartOfDay(previousStartDate),
      end: toManaguaEndOfDay(previousEndDate),
    },
  }
}

export function percentageChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100
  return ((current - previous) / previous) * 100
}
