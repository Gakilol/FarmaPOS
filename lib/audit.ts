import { prisma } from "@/lib/prisma"
import { after } from "next/server"

interface RegistrarLogParams {
  accion: string
  entidad: string
  entidadId?: number | null
  idUsuario?: number | null
  detalles?: Record<string, any>
  modulo?: string
  datosAnteriores?: any
  datosNuevos?: any
  ip?: string | null
  motivo?: string | null
}

/**
 * Registra una entrada en la tabla AuditoriaLog.
 * Se programa con `after`, que en Vercel extiende la invocación hasta que la
 * escritura termina. Las mutaciones que requieran atomicidad deben escribir su
 * auditoría dentro de la misma transacción Prisma.
 */
export function registrarLog(params: RegistrarLogParams): void {
  const {
    accion,
    entidad,
    entidadId,
    idUsuario,
    detalles,
    modulo = "FARMACIA",
    datosAnteriores = null,
    datosNuevos = null,
    ip = null,
    motivo = null
  } = params

  after(async () => {
    try {
      await prisma.auditoriaLog.create({
      data: {
        accion,
        entidad,
        entidadId: entidadId ?? null,
        idUsuario: idUsuario ?? null,
        detalles: detalles ? JSON.stringify(detalles) : null,
        modulo,
        datosAnteriores: datosAnteriores ?? undefined,
        datosNuevos: datosNuevos ?? undefined,
        ip,
        motivo,
        },
      })
    } catch (err) {
      console.error("[Auditoría] Error al registrar log:", err)
    }
  })
}
