import assert from "node:assert/strict"

import { getDashboardPeriodRange, parseDashboardPeriod, percentageChange } from "../lib/dashboard-period"
import { sanitizeLogValue } from "../lib/observability"

function run() {
  assert.equal(parseDashboardPeriod("diario"), "diario")
  assert.equal(parseDashboardPeriod("mensual"), "mensual")
  assert.equal(parseDashboardPeriod("desconocido"), "semanal")
  assert.equal(parseDashboardPeriod(null), "semanal")

  const week = getDashboardPeriodRange("semanal", "2026-08-29")
  assert.deepEqual(
    {
      days: week.days,
      currentStart: week.current.startDate,
      currentEnd: week.current.endDate,
      previousStart: week.previous.startDate,
      previousEnd: week.previous.endDate,
    },
    {
      days: 7,
      currentStart: "2026-08-23",
      currentEnd: "2026-08-29",
      previousStart: "2026-08-16",
      previousEnd: "2026-08-22",
    },
  )

  const monthBoundary = getDashboardPeriodRange("semanal", "2026-03-03")
  assert.equal(monthBoundary.current.startDate, "2026-02-25")
  assert.equal(monthBoundary.previous.startDate, "2026-02-18")

  const chosenDay = getDashboardPeriodRange("diario", "2026-06-23")
  assert.equal(chosenDay.current.startDate, "2026-06-23")
  assert.equal(chosenDay.current.endDate, "2026-06-23")
  assert.equal(chosenDay.current.start.toISOString(), "2026-06-23T06:00:00.000Z")
  assert.equal(chosenDay.current.end.toISOString(), "2026-06-24T05:59:59.999Z")
  const futureDay = getDashboardPeriodRange("diario", "2028-02-29")
  assert.equal(futureDay.previous.startDate, "2028-02-28")

  assert.equal(percentageChange(0, 0), 0)
  assert.equal(percentageChange(10, 0), 100)
  assert.equal(percentageChange(120, 100), 20)
  assert.equal(percentageChange(75, 100), -25)

  const sanitized = sanitizeLogValue("connection failed postgresql://owner:super-secret@example.neon.tech/neondb")
  assert.equal(sanitized.includes("super-secret"), false)
  assert.equal(sanitized.includes("[REDACTED]"), true)

  console.log("✅ Dashboard: periodos, límites de mes y variaciones verificados")
}

run()
