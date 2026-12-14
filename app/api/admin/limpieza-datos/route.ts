import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { registrarLog } from "@/lib/audit"

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const usuarioDb = await prisma.usuario.findUnique({
      where: { id: user.id },
      include: { rol: true },
    })
    if (usuarioDb?.rol.nombre !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Contar registros marcados como datos de prueba
    const counts = {
      usuarios: await prisma.usuario.count({ where: { esDatoPrueba: true } }),
      clientes: await prisma.cliente.count({ where: { esDatoPrueba: true } }),
      categorias: await prisma.categoriaProducto.count({ where: { esDatoPrueba: true } }),
      productos: await prisma.producto.count({ where: { esDatoPrueba: true } }),
      lotes: await prisma.lote.count({ where: { producto: { esDatoPrueba: true } } }),
      devoluciones: await prisma.devolucionProveedor.count({ where: { esDatoPrueba: true } }),
      citas: await prisma.cita.count({ where: { esDatoPrueba: true } }),
      atenciones: await prisma.atencionPodologica.count({ where: { esDatoPrueba: true } }),
      recetas: await prisma.receta.count({ where: { esDatoPrueba: true } }),
    }

    return NextResponse.json({ success: true, counts })
  } catch (error) {
    console.error("Error previewing data cleanup:", error)
    return NextResponse.json({ error: "Error al obtener la vista previa de limpieza" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const usuarioDb = await prisma.usuario.findUnique({
      where: { id: user.id },
      include: { rol: true },
    })
    if (usuarioDb?.rol.nombre !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const { confirmText, backupReference } = await request.json()
    if (confirmText !== "ELIMINAR_DATOS_PRUEBA") {
      return NextResponse.json({ error: "Confirmación de texto inválida" }, { status: 400 })
    }

    const configuredBackup = process.env.DURABLE_BACKUP_REFERENCE
    if (process.env.ALLOW_DESTRUCTIVE_MAINTENANCE !== "true" || !configuredBackup) {
      return NextResponse.json(
        { error: "La operación está deshabilitada hasta configurar y verificar un respaldo durable de Neon" },
        { status: 503 },
      )
    }
    if (typeof backupReference !== "string" || backupReference !== configuredBackup) {
      return NextResponse.json({ error: "La referencia del respaldo durable no coincide" }, { status: 412 })
    }

    // 2. Ejecutar limpieza de datos de prueba en orden referencial para evitar errores de llave foránea
    await prisma.$transaction(async (tx) => {
      // Obtener IDs de entidades de prueba para depurar dependencias
      const testUserIds = (await tx.usuario.findMany({ where: { esDatoPrueba: true }, select: { id: true } })).map(u => u.id)
      const testClientIds = (await tx.cliente.findMany({ where: { esDatoPrueba: true }, select: { id: true } })).map(c => c.id)
      const testProductIds = (await tx.producto.findMany({ where: { esDatoPrueba: true }, select: { id: true } })).map(p => p.id)
      const testLoteIds = (await tx.lote.findMany({ where: { producto: { esDatoPrueba: true } }, select: { id: true } })).map(l => l.id)

      // 2.1. Eliminar DetalleVentaLote
      await tx.detalleVentaLote.deleteMany({
        where: {
          OR: [
            { lote: { producto: { esDatoPrueba: true } } },
            { lote: { idProducto: { in: testProductIds } } },
            { detalleVenta: { idProducto: { in: testProductIds } } },
            { detalleVenta: { venta: { idCliente: { in: testClientIds } } } },
            { detalleVenta: { venta: { idUsuario: { in: testUserIds } } } }
          ]
        }
      })

      // 2.2. Eliminar DetalleVenta
      await tx.detalleVenta.deleteMany({
        where: {
          OR: [
            { idProducto: { in: testProductIds } },
            { venta: { idCliente: { in: testClientIds } } },
            { venta: { idUsuario: { in: testUserIds } } }
          ]
        }
      })

      // 2.3. Eliminar Venta
      await tx.venta.deleteMany({
        where: {
          OR: [
            { idCliente: { in: testClientIds } },
            { idUsuario: { in: testUserIds } }
          ]
        }
      })

      // 2.4. Eliminar DetalleCompra
      await tx.detalleCompra.deleteMany({
        where: {
          OR: [
            { idProducto: { in: testProductIds } },
            { compra: { idUsuario: { in: testUserIds } } }
          ]
        }
      })

      // 2.5. Eliminar Compra
      await tx.compra.deleteMany({
        where: {
          idUsuario: { in: testUserIds }
        }
      })

      // 2.6. Eliminar DevolucionProveedor
      await tx.devolucionProveedor.deleteMany({
        where: {
          OR: [
            { esDatoPrueba: true },
            { idProducto: { in: testProductIds } },
            { idLote: { in: testLoteIds } },
            { idUsuario: { in: testUserIds } }
          ]
        }
      })

      // 2.7. Eliminar MovimientoInventario
      await tx.movimientoInventario.deleteMany({
        where: {
          OR: [
            { idProducto: { in: testProductIds } },
            { idLote: { in: testLoteIds } },
            { idUsuario: { in: testUserIds } }
          ]
        }
      })

      // 2.8. Eliminar Lote
      await tx.lote.deleteMany({
        where: {
          OR: [
            { producto: { esDatoPrueba: true } },
            { idProducto: { in: testProductIds } }
          ]
        }
      })

      // 2.9. Eliminar DetalleReceta
      await tx.detalleReceta.deleteMany({
        where: {
          OR: [
            { idProducto: { in: testProductIds } },
            { receta: { esDatoPrueba: true } },
            { receta: { idCliente: { in: testClientIds } } },
            { receta: { idUsuario: { in: testUserIds } } }
          ]
        }
      })

      // 2.10. Eliminar Receta
      await tx.receta.deleteMany({
        where: {
          OR: [
            { esDatoPrueba: true },
            { idCliente: { in: testClientIds } },
            { idUsuario: { in: testUserIds } }
          ]
        }
      })

      // 2.11. Eliminar AtencionPodologica
      await tx.atencionPodologica.deleteMany({
        where: {
          OR: [
            { esDatoPrueba: true },
            { idCliente: { in: testClientIds } },
            { idUsuario: { in: testUserIds } }
          ]
        }
      })

      // 2.12. Eliminar Cita
      await tx.cita.deleteMany({
        where: {
          OR: [
            { esDatoPrueba: true },
            { idCliente: { in: testClientIds } }
          ]
        }
      })

      // 2.13. Eliminar Producto
      await tx.producto.deleteMany({
        where: { esDatoPrueba: true }
      })

      // 2.14. Eliminar CategoriaProducto
      await tx.categoriaProducto.deleteMany({
        where: { esDatoPrueba: true }
      })

      // 2.15. Eliminar Cliente
      await tx.cliente.deleteMany({
        where: { esDatoPrueba: true }
      })

      // 2.16. Eliminar Usuario
      await tx.usuario.deleteMany({
        where: { esDatoPrueba: true }
      })
    }, {
      maxWait: 15000,
      timeout: 30000,
    })

    // 3. Recalcular stocks para todos los productos restantes
    console.log("[Limpieza] Recalculando stockActual de productos...")
    const productosRestantes = await prisma.producto.findMany({
      select: { id: true }
    })

    for (const prod of productosRestantes) {
      const lotesActivos = await prisma.lote.findMany({
        where: { idProducto: prod.id, activo: true },
        select: { stockActual: true }
      })
      const stockCalculado = lotesActivos.reduce((sum, l) => sum + l.stockActual, 0)
      
      await prisma.producto.update({
        where: { id: prod.id },
        data: { stockActual: stockCalculado }
      })
    }
    console.log("[Limpieza] Recálculo de stock completado.")

    registrarLog({
      accion: "LIMPIEZA_DATOS_PRUEBA",
      entidad: "Sistema",
      idUsuario: user.id,
      detalles: { confirmText, backupReference, nota: "Respaldo durable verificado antes de eliminar registros de prueba." }
    })

    return NextResponse.json({ success: true, message: "Datos de prueba eliminados y stocks recalculados exitosamente." })
  } catch (error: any) {
    console.error("Error cleaning test data:", error)
    return NextResponse.json({ error: "Error al realizar la limpieza de datos" }, { status: 500 })
  }
}
