import type { DashboardPeriod } from "./dashboard-period"

export type DashboardScope = "ADMIN" | "FARMACIA" | "CLINICA"
export type DashboardMetricFormat = "currency" | "number" | "percentage"
export type DashboardMetricTone = "default" | "success" | "warning" | "danger"

export interface DashboardMetric {
  id: string
  label: string
  value: number
  format: DashboardMetricFormat
  tone: DashboardMetricTone
  detail: string
  href?: string
}

export interface DashboardChartPoint {
  date: string
  label: string
  value: number
}

export interface DashboardRankingItem {
  id: number
  label: string
  value: number
  detail: string
  format: "currency" | "number"
}

export interface DashboardSummary {
  period: DashboardPeriod
  scope: DashboardScope
  range: { startDate: string; endDate: string }
  generatedAt: string
  metrics: DashboardMetric[]
  chart: {
    title: string
    description: string
    format: "currency" | "number"
    points: DashboardChartPoint[]
  }
  rankings: Array<{
    id: "productos" | "clientes"
    title: string
    items: DashboardRankingItem[]
  }>
}
