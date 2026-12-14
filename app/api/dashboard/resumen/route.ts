import { type NextRequest, NextResponse } from "next/server"

import type { DashboardMetric, DashboardRankingItem, DashboardSummary } from "@/lib/dashboard-contract"
import { getCurrentUser } from "@/lib/auth"
import { getDashboardPeriodRange, parseDashboardPeriod, percentageChange } from "@/lib/dashboard-period"
import { prisma } from "@/lib/prisma"

type DailyAggregate = { date: Date | string; total: unknown; count: number }
type ProductAggregate = { id: number; label: string; quantity: number; total: unknown }
type ClientAggregate = { id: number; label: string; purchases: number; total: unknown }
type CostAggregate = { cost: unknown }

const openPrescriptionStates = ["EMITIDA", "EN_PREPARACION", "LISTA", "USADA_PARCIALMENTE"]

function number(value: unknown) {
  return Number(value || 0)
}

function metric(input: DashboardMetric) {
  return input
}

function dateLabel(value: Date | string) {
  const date = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10)
  const [, month, day] = date.split("-")
  return `${day}/${month}`
}

async function getPharmacySummary(period: ReturnType<typeof getDashboardPeriodRange>, includeFinancials: boolean) {
  const now = new Date()
  const inNinetyDays = new Date(now.getTime() + 90 * 86_400_000)

  const [sales, previousSales, lowStock, expiringLots, openPrescriptions, daily, topProducts] = await Promise.all([
    prisma.venta.aggregate({
      where: { estado: "COMPLETADA", fecha: { gte: period.current.start, lte: period.current.end } },
      _count: true,
      _sum: { total: true },
    }),
    prisma.venta.aggregate({
      where: { estado: "COMPLETADA", fecha: { gte: period.previous.start, lte: period.previous.end } },
      _count: true,
      _sum: { total: true },
    }),
    prisma.$queryRaw<Array<{ total: bigint }>>`
      SELECT COUNT(*)::bigint AS total
      FROM "Producto"
      WHERE activo = true
        AND "esServicio" = false
        AND "stockActual" <= COALESCE("stockMinimo", 10)
    `,
    prisma.lote.count({
      where: { activo: true, stockActual: { gt: 0 }, fechaVencimiento: { gt: now, lte: inNinetyDays } },
    }),
    prisma.receta.count({ where: { estado: { in: openPrescriptionStates } } }),
    prisma.$queryRaw<DailyAggregate[]>`
      SELECT
        DATE(v.fecha AT TIME ZONE 'America/Managua') AS date,
        COALESCE(SUM(v.total), 0) AS total,
        COUNT(*)::int AS count
      FROM "Venta" v
      WHERE v.estado = 'COMPLETADA'
        AND v.fecha >= ${period.current.start}
        AND v.fecha <= ${period.current.end}
      GROUP BY DATE(v.fecha AT TIME ZONE 'America/Managua')
      ORDER BY date ASC
    `,
    prisma.$queryRaw<ProductAggregate[]>`
      SELECT
        p.id,
        p.nombre AS label,
        COALESCE(SUM(d.cantidad), 0)::int AS quantity,
        COALESCE(SUM(d.subtotal), 0) AS total
      FROM "DetalleVenta" d
      JOIN "Venta" v ON v.id = d."idVenta"
      JOIN "Producto" p ON p.id = d."idProducto"
      WHERE v.estado = 'COMPLETADA'
        AND v.fecha >= ${period.current.start}
        AND v.fecha <= ${period.current.end}
      GROUP BY p.id, p.nombre
      ORDER BY quantity DESC
      LIMIT 5
    `,
  ])

  const salesTotal = number(sales._sum.total)
  const previousTotal = number(previousSales._sum.total)
  const transactionChange = percentageChange(sales._count, previousSales._count)
  const stockCount = Number(lowStock[0]?.total || 0)

  const metrics: DashboardMetric[] = [
    metric({
      id: "sales",
      label: "Ventas procesadas",
      value: sales._count,
      format: "number",
      tone: "default",
      detail: `${transactionChange >= 0 ? "+" : ""}${transactionChange.toFixed(1)}% frente al periodo anterior`,
      href: "/ventas/historial",
    }),
    ...(includeFinancials
      ? [metric({
          id: "revenue",
          label: "Ingresos",
          value: salesTotal,
          format: "currency",
          tone: salesTotal >= previousTotal ? "success" : "warning",
          detail: `${percentageChange(salesTotal, previousTotal) >= 0 ? "+" : ""}${percentageChange(salesTotal, previousTotal).toFixed(1)}% frente al periodo anterior`,
          href: "/reportes",
        })]
      : []),
    metric({
      id: "low-stock",
      label: "Productos por reponer",
      value: stockCount,
      format: "number",
      tone: stockCount > 0 ? "warning" : "success",
      detail: stockCount ? "Requieren revisión de compra" : "Inventario dentro del mínimo",
      href: "/inventario",
    }),
    metric({
      id: "expiring",
      label: "Lotes por vencer",
      value: expiringLots,
      format: "number",
      tone: expiringLots > 0 ? "warning" : "success",
      detail: "Ventana de los próximos 90 días",
      href: "/inventario?tab=alertas&tipo=por-vencer",
    }),
    metric({
      id: "prescriptions",
      label: "Recetas pendientes",
      value: openPrescriptions,
      format: "number",
      tone: openPrescriptions > 0 ? "warning" : "success",
      detail: "Emitidas, en preparación o listas",
      href: "/ventas/nueva?modo=receta",
    }),
  ]

  return {
    metrics,
    chart: {
      title: includeFinancials ? "Ingresos por día" : "Ventas procesadas por día",
      description: includeFinancials ? "Monto de ventas completadas" : "Cantidad de transacciones completadas",
      format: includeFinancials ? ("currency" as const) : ("number" as const),
      points: daily.map((item) => ({
        date: typeof item.date === "string" ? item.date.slice(0, 10) : item.date.toISOString().slice(0, 10),
        label: dateLabel(item.date),
        value: includeFinancials ? number(item.total) : number(item.count),
      })),
    },
    productRanking: topProducts.map<DashboardRankingItem>((item) => ({
      id: item.id,
      label: item.label,
      value: number(item.quantity),
      detail: includeFinancials ? `C$${number(item.total).toFixed(2)} en ventas` : "Unidades dispensadas",
      format: "number",
    })),
  }
}

async function getAdminExtras(period: ReturnType<typeof getDashboardPeriodRange>) {
  const [costMovements, topClients] = await Promise.all([
    prisma.$queryRaw<CostAggregate[]>`
      SELECT COALESCE(SUM(m.cantidad * m."costoUnitario"), 0) AS cost
      FROM "MovimientoInventario" m
      WHERE m.tipo = 'SALIDA_VENTA'
        AND m."costoUnitario" IS NOT NULL
        AND m."createdAt" >= ${period.current.start}
        AND m."createdAt" <= ${period.current.end}
    `,
    prisma.$queryRaw<ClientAggregate[]>`
      SELECT
        c.id,
        c."nombreCompleto" AS label,
        COUNT(v.id)::int AS purchases,
        COALESCE(SUM(v.total), 0) AS total
      FROM "Venta" v
      JOIN "Cliente" c ON c.id = v."idCliente"
      WHERE v.estado = 'COMPLETADA'
        AND v.fecha >= ${period.current.start}
        AND v.fecha <= ${period.current.end}
      GROUP BY c.id, c."nombreCompleto"
      ORDER BY total DESC
      LIMIT 5
    `,
  ])

  return {
    cost: number(costMovements[0]?.cost),
    clients: topClients.map<DashboardRankingItem>((item) => ({
      id: item.id,
      label: item.label,
      value: number(item.total),
      detail: `${item.purchases} compra${item.purchases === 1 ? "" : "s"}`,
      format: "currency",
    })),
  }
}

async function getClinicalSummary(period: ReturnType<typeof getDashboardPeriodRange>) {
  const [appointments, completedAppointments, attentions, activePatients, openPrescriptions, daily] = await Promise.all([
    prisma.cita.count({ where: { fecha: { gte: period.current.start, lte: period.current.end } } }),
    prisma.cita.count({ where: { estado: "COMPLETADA", fecha: { gte: period.current.start, lte: period.current.end } } }),
    prisma.atencionPodologica.count({ where: { fecha: { gte: period.current.start, lte: period.current.end } } }),
    prisma.cliente.count({ where: { activo: true, tipoPerfil: { in: ["CLINICA", "AMBOS"] } } }),
    prisma.receta.count({ where: { estado: { in: openPrescriptionStates } } }),
    prisma.$queryRaw<Array<{ date: Date | string; count: number }>>`
      SELECT
        DATE(a.fecha AT TIME ZONE 'America/Managua') AS date,
        COUNT(*)::int AS count
      FROM "AtencionPodologica" a
      WHERE a.fecha >= ${period.current.start}
        AND a.fecha <= ${period.current.end}
      GROUP BY DATE(a.fecha AT TIME ZONE 'America/Managua')
      ORDER BY date ASC
    `,
  ])

  return {
    metrics: [
      metric({ id: "appointments", label: "Citas programadas", value: appointments, format: "number", tone: "default", detail: `${completedAppointments} completadas`, href: "/clinica?tab=citas" }),
      metric({ id: "attentions", label: "Atenciones realizadas", value: attentions, format: "number", tone: attentions ? "success" : "default", detail: "Expedientes registrados en el periodo", href: "/clinica?tab=atenciones" }),
      metric({ id: "patients", label: "Pacientes activos", value: activePatients, format: "number", tone: "default", detail: "Perfiles clínicos habilitados", href: "/pacientes" }),
      metric({ id: "prescriptions", label: "Recetas abiertas", value: openPrescriptions, format: "number", tone: openPrescriptions ? "warning" : "success", detail: "Requieren seguimiento", href: "/clinica?tab=recetas" }),
    ],
    chart: {
      title: "Atenciones por día",
      description: "Expedientes clínicos registrados",
      format: "number" as const,
      points: daily.map((item) => ({
        date: typeof item.date === "string" ? item.date.slice(0, 10) : item.date.toISOString().slice(0, 10),
        label: dateLabel(item.date),
        value: number(item.count),
      })),
    },
  }
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const selectedPeriod = parseDashboardPeriod(request.nextUrl.searchParams.get("periodo"))
  const date = request.nextUrl.searchParams.get("fecha")
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date)) {
    return NextResponse.json({ error: "Selecciona una fecha válida del calendario." }, { status: 400 })
  }
  const period = getDashboardPeriodRange(selectedPeriod, date || undefined)

  if (user.rolNombre === "DOCTOR") {
    const clinical = await getClinicalSummary(period)
    const response: DashboardSummary = {
      period: selectedPeriod,
      scope: "CLINICA",
      range: { startDate: period.current.startDate, endDate: period.current.endDate },
      generatedAt: new Date().toISOString(),
      metrics: clinical.metrics,
      chart: clinical.chart,
      rankings: [],
    }
    return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } })
  }

  const isAdmin = user.rolNombre === "ADMIN"
  const [pharmacy, extras] = await Promise.all([
    getPharmacySummary(period, isAdmin),
    isAdmin ? getAdminExtras(period) : Promise.resolve(null),
  ])
  const rankings: DashboardSummary["rankings"] = [{ id: "productos", title: "Productos más dispensados", items: pharmacy.productRanking }]

  if (extras) {
    const revenue = pharmacy.metrics.find((item) => item.id === "revenue")?.value || 0
    pharmacy.metrics.splice(2, 0, metric({
      id: "profit",
      label: "Ganancia estimada",
      value: revenue - extras.cost,
      format: "currency",
      tone: revenue - extras.cost >= 0 ? "success" : "danger",
      detail: "Ingresos menos costo de inventario vendido",
      href: "/reportes",
    }))
    rankings.push({ id: "clientes", title: "Clientes con mayor compra", items: extras.clients })
  }

  const response: DashboardSummary = {
    period: selectedPeriod,
      scope: isAdmin ? "ADMIN" : "FARMACIA",
    range: { startDate: period.current.startDate, endDate: period.current.endDate },
    generatedAt: new Date().toISOString(),
    metrics: pharmacy.metrics,
    chart: pharmacy.chart,
    rankings,
  }

  return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } })
}
