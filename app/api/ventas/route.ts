import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { registrarLog } from "@/lib/audit"
import { ventaSchema } from "@/lib/validations"
import { toManaguaStartOfDay, toManaguaEndOfDay } from "@/lib/timezone"
import { asignarLotesFEFO } from "@/lib/domain/fefo"
import { calcularBeneficiosVenta, nivelPorPuntos } from "@/lib/domain/loyalty"
import { catalogoPaymentSchema } from "@/lib/catalogo-payment"

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (!["ADMIN", "EMPLEADO"].includes(user.rolNombre)) {
      return NextResponse.json({ error: "Sin permiso para registrar ventas" }, { status: 403 })
    }

    const searchParams = request.nextUrl.searchParams
    const startDate = searchParams.get("startDate")
    const endDate = searchParams.get("endDate")
    const idCliente = searchParams.get("idCliente")

    const whereClause: any = {}

    if (startDate || endDate) {
      whereClause.fecha = {}
      if (startDate) {
        whereClause.fecha.gte = toManaguaStartOfDay(startDate)
      }
      if (endDate) {
        whereClause.fecha.lte = toManaguaEndOfDay(endDate)
      }
    }

    if (idCliente) {
      whereClause.idCliente = Number.parseInt(idCliente)
    }

    const canal = searchParams.get("canal")
    const pago = searchParams.get("metodoPago")
    if (canal && !["FISICA", "WEB"].includes(canal)) return NextResponse.json({ error: "Canal inválido" }, { status: 400 })
    if (pago && !["EFECTIVO", "TARJETA", "TRANSFERENCIA"].includes(pago)) return NextResponse.json({ error: "Método inválido" }, { status: 400 })
    if (canal) whereClause.canalVenta = canal
    if (pago) whereClause.metodoPago = pago

    const ventas = await prisma.venta.findMany({
      where: whereClause,
      include: {
        pedidoCatalogo: { select: { id: true, nombreRetiro: true } },
        cliente: true,
        usuario: { include: { rol: true } },
        devoluciones: { include: { detalles: true }, orderBy: { createdAt: "desc" } },
        descuento: true,
        detalles: {
          include: {
            producto: true,
            lotes: {
              include: {
                lote: true
              }
            }
          }
        },
      },
      orderBy: { fecha: "desc" },
    })

    return NextResponse.json(ventas)
  } catch (error) {
    console.error("Error fetching ventas:", error)
    return NextResponse.json({ error: "Error fetching ventas" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (!["ADMIN", "EMPLEADO"].includes(user.rolNombre)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 })

    const body = await request.json()
    const validation = ventaSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0].message, details: validation.error.issues },
        { status: 400 }
      )
    }

    const {
      pedidoCatalogoId,
      idCliente,
      detalles: validationDetalles,
      metodoPago,
      tarjetaUltimos4,
      titularTarjeta,
      nombrePodologo,
      numeroReceta,
      tipoComprobante,
      estado,
      estadoEntrega,
      montoRecibido,
      cambio,
      rucCliente,
      idDescuento,
      descuentoTotal
      ,confirmarAlergias,
      aplicarSaldoFavor
    } = validation.data
    const detalles = validationDetalles as any[]
    const pedidoPrecio = pedidoCatalogoId ? await prisma.pedidoCatalogo.findUnique({ where: { id: pedidoCatalogoId }, include: { lineas: true } }) : null
    if (pedidoCatalogoId && !pedidoPrecio) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
    const cardPayment = catalogoPaymentSchema.safeParse({ metodoPago, tarjetaUltimos4, titularTarjeta })
    if (!cardPayment.success) return NextResponse.json({ error: cardPayment.error.issues[0].message }, { status: 400 })

    const excepcionesLote = detalles.filter((d) => d.idLotePreferido)
    if (excepcionesLote.length > 0) {
      if (user.rolNombre !== "ADMIN") {
        return NextResponse.json({ error: "Solo un administrador puede cambiar el lote sugerido por FEFO" }, { status: 403 })
      }
      if (excepcionesLote.some((d) => !d.motivoCambioLote)) {
        return NextResponse.json({ error: "Debe indicar el motivo para cambiar el lote sugerido" }, { status: 400 })
      }
    }

    if (numeroReceta) {
      const recetaSeguridad = await prisma.receta.findUnique({
        where: { codigoReceta: numeroReceta },
        select: { idCliente: true, cliente: { select: { datosClinicos: { select: { alergias: true } } } } },
      })
      const alergias = recetaSeguridad?.cliente.datosClinicos?.alergias?.trim()
      if (alergias && !confirmarAlergias) {
        return NextResponse.json({ error: "El paciente tiene alergias registradas. Revise y confirme antes de continuar.", codigoError: "ALERGIAS_PENDIENTES", alergias }, { status: 409 })
      }
      if (recetaSeguridad && idCliente && recetaSeguridad.idCliente !== Number(idCliente)) {
        return NextResponse.json({ error: "La receta no pertenece al paciente seleccionado" }, { status: 400 })
      }
    }

    // ── Validar descuento general si se proporciona ──
    if (idDescuento) {
      const desc = await prisma.descuento.findUnique({
        where: { id: idDescuento }
      })
      if (!desc || !desc.activo || desc.estado === "INACTIVO") {
        return NextResponse.json({ error: "El descuento seleccionado no está activo" }, { status: 400 })
      }
      const nowDb = new Date()
      if (desc.fechaInicio && desc.fechaInicio > nowDb) {
        return NextResponse.json({ error: "El descuento aún no inicia su vigencia" }, { status: 400 })
      }
      if (desc.fechaFin && desc.fechaFin < nowDb) {
        return NextResponse.json({ error: "El descuento ha expirado" }, { status: 400 })
      }
      // Validar límite de uso
      if (desc.limiteUso != null && desc.usosActuales >= desc.limiteUso) {
        return NextResponse.json({ error: `El descuento ha alcanzado su límite de uso (${desc.limiteUso} usos)` }, { status: 400 })
      }
      // Guardar el objeto para validar monto mínimo después de calcular el total bruto
      // La validación de montoMinimoCompra se hace más abajo, luego de calcular el total bruto
    }

    // ── Pre-validación: cargar todos los productos de una sola consulta ──
    const productIds = detalles.map((d: any) => d.idProducto)
    const productos = await prisma.producto.findMany({
      where: { id: { in: productIds } },
    })
    const productoMap = new Map(productos.map(p => [p.id, p]))
    const lotesPrevalidacion = await prisma.lote.findMany({
      where: { idProducto: { in: productIds }, activo: true, stockActual: { gt: 0 } },
      select: { id: true, idProducto: true, codigoLote: true, fechaVencimiento: true, stockActual: true, createdAt: true },
    })

    // Calcular cantidades totales por producto (agrupa líneas del mismo ítem)
    const cantidadTotalPorProducto = new Map<number, number>()
    for (const detalle of detalles) {
      const producto = productoMap.get(detalle.idProducto)
      if (!producto) {
        return NextResponse.json({ error: `Producto ${detalle.idProducto} no encontrado` }, { status: 404 })
      }

      const tipoUnidad = detalle.tipoUnidad || "UNIDAD"
      let cantidadDeducir = Number.parseInt(detalle.cantidad)
      if (tipoUnidad === "BLISTER") {
        if (!producto.unidadesPorBlister) return NextResponse.json({ error: `${producto.nombre} no tiene unidades por blíster configuradas` }, { status: 400 })
        cantidadDeducir *= producto.unidadesPorBlister
      } else if (tipoUnidad === "CAJA") {
        if (!producto.unidadesPorCaja) return NextResponse.json({ error: `${producto.nombre} no tiene unidades por caja configuradas` }, { status: 400 })
        cantidadDeducir *= producto.unidadesPorCaja
      }
      detalle.cantidadDeducir = cantidadDeducir

      const prev = cantidadTotalPorProducto.get(detalle.idProducto) || 0
      cantidadTotalPorProducto.set(detalle.idProducto, prev + cantidadDeducir)
    }

    // Validar stock suficiente usando totales agregados (SOLO para productos físicos)
    const ahora = new Date()
    for (const [idProducto, cantidadTotal] of cantidadTotalPorProducto) {
      const producto = productoMap.get(idProducto)!
      if (producto.esServicio) continue
      const lotesProducto = lotesPrevalidacion.filter((l) => l.idProducto === idProducto)
      const stockVigente = lotesProducto
        .filter((l) => !l.fechaVencimiento || l.fechaVencimiento > ahora)
        .reduce((sum, lote) => sum + lote.stockActual, 0)
      if (stockVigente < cantidadTotal) {
        const vencido = lotesProducto.find((l) => l.fechaVencimiento && l.fechaVencimiento <= ahora)
        return NextResponse.json({
          error: vencido ? "Venta bloqueada: el saldo restante pertenece a lotes vencidos" : `Stock vigente insuficiente para ${producto.nombre}`,
          codigoError: vencido ? "LOTE_VENCIDO" : "STOCK_INSUFICIENTE",
          productoNombre: producto.nombre,
          loteInfo: vencido ? { codigoLote: vencido.codigoLote, fechaVencimiento: vencido.fechaVencimiento } : null,
        }, { status: vencido ? 422 : 400 })
      }
    }

    // Validar precios desde la base de datos (evita alteraciones en red)
    for (const detalle of detalles) {
      const producto = productoMap.get(detalle.idProducto)!
      const tipoUnidad = detalle.tipoUnidad || "UNIDAD"
      let expectedPrice = 0
      if (tipoUnidad === "UNIDAD") {
        expectedPrice = Number(producto.precioVenta)
      } else if (tipoUnidad === "BLISTER") {
        if (!producto.precioBlister) {
          return NextResponse.json({ error: `El producto ${producto.nombre} no cuenta con presentación por blíster` }, { status: 400 })
        }
        expectedPrice = Number(producto.precioBlister)
      } else if (tipoUnidad === "CAJA") {
        if (!producto.precioCaja) {
          return NextResponse.json({ error: `El producto ${producto.nombre} no cuenta con presentación por caja` }, { status: 400 })
        }
        expectedPrice = Number(producto.precioCaja)
      }
      if (pedidoPrecio) {
        const linea = pedidoPrecio.lineas.find(l => l.idProducto === detalle.idProducto && l.tipoUnidad === tipoUnidad && l.cantidad === detalle.cantidad)
        if (!linea) return NextResponse.json({ error: "La venta no coincide con el pedido" }, { status: 400 })
        expectedPrice = Number(linea.precioUnitario)
      }

      if (expectedPrice <= 0) {
        return NextResponse.json({ error: `El precio configurado para ${producto.nombre} (${tipoUnidad}) no es válido` }, { status: 400 })
      }
      detalle.precioUnitario = expectedPrice
    }

    // Calcular total de forma segura con descuentos
    let totalBruto = 0
    for (const detalle of detalles) {
      const lineSubtotal = detalle.precioUnitario * Number.parseInt(detalle.cantidad)
      const lineDiscount = Number(detalle.descuentoLinea || 0)
      const lineTotal = lineSubtotal - lineDiscount
      totalBruto += lineTotal
    }

    // Validar monto mínimo del descuento (sobre el subtotal bruto, antes del descuento global)
    if (idDescuento) {
      const descParaMinimo = await prisma.descuento.findUnique({
        where: { id: idDescuento },
        select: { montoMinimoCompra: true, montoMinimo: true, nombre: true }
      })
      if (descParaMinimo) {
        const minimo = Number(descParaMinimo.montoMinimoCompra || descParaMinimo.montoMinimo || 0)
        if (minimo > 0 && totalBruto < minimo) {
          return NextResponse.json({
            error: `El descuento requiere un subtotal mínimo de C$${minimo.toFixed(2)}. Tu subtotal es C$${totalBruto.toFixed(2)}.`
          }, { status: 400 })
        }
      }
    }

    const saleDiscount = Number(descuentoTotal || 0)
    const clienteFidelidad = idCliente ? await prisma.cliente.findUnique({ where: { id: Number(idCliente) }, select: { puntosFidelidad: true, nivelFidelidad: true, saldoFavor: true } }) : null
    const beneficios = calcularBeneficiosVenta({ subtotalTrasPromocion: Math.max(0, totalBruto - saleDiscount), nivel: clienteFidelidad?.nivelFidelidad || "BRONCE", saldoDisponible: Number(clienteFidelidad?.saldoFavor || 0), aplicarSaldo: Boolean(aplicarSaldoFavor) })
    const total = beneficios.total

    // ── Idempotencia: Evitar ventas duplicadas por doble click en menos de 15 segundos ──
    const quinceSegundosAtras = new Date(Date.now() - 15 * 1000)
    const posibleDuplicado = pedidoCatalogoId ? null : await prisma.venta.findFirst({
      where: {
        idUsuario: user.id,
        idCliente: idCliente ? Number(idCliente) : null,
        total: total,
        metodoPago,
        fecha: { gte: quinceSegundosAtras }
      },
      include: { detalles: true }
    })

    if (posibleDuplicado) {
      const detallesIdenticos = posibleDuplicado.detalles.length === detalles.length &&
        posibleDuplicado.detalles.every(d1 => 
          detalles.some((d2: any) => 
            d2.idProducto === d1.idProducto && 
            d2.cantidad === d1.cantidad && 
            (d2.tipoUnidad || "UNIDAD") === d1.tipoUnidad
          )
        )
      
      if (detallesIdenticos) {
        console.warn(`[Idempotencia] Venta duplicada interceptada. ID existente: ${posibleDuplicado.id}`)
        return NextResponse.json(posibleDuplicado, { status: 200 })
      }
    }

    // Array para guardar los lotes deducidos para auditoría
    const lotesDeducidosAudit: any[] = []
    let venta: any = null
    let attempts = 0
    const maxAttempts = 3
    let delayMs = 300

    // ── Reintentos controlados para errores transitorios de concurrencia ──
    while (attempts < maxAttempts) {
      try {
        // ── Transacción atómica: venta + detalles + FEFO batch deduction + receta + movimientos ──
        venta = await prisma.$transaction(async (tx: any) => {
          if (pedidoCatalogoId) {
            await tx.$queryRawUnsafe(`SELECT id FROM "PedidoCatalogo" WHERE id = $1 FOR UPDATE`, pedidoCatalogoId)
            const pedido = await tx.pedidoCatalogo.findUnique({ where: { id: pedidoCatalogoId }, include: { cuenta: true, lineas: true } })
            const clienteCoincide = (pedido?.cuenta?.idCliente || null) === (idCliente || null)
            if (!pedido || !["CONFIRMADO", "LISTO"].includes(pedido.estado) || !pedido.reservadoHasta || pedido.reservadoHasta <= new Date() || pedido.ventaId || !clienteCoincide) {
              throw new Error("El pedido no está confirmado, vigente o vinculado al cliente")
            }
            const coincide = pedido.lineas.length === detalles.length && pedido.lineas.every((linea: any) => detalles.some((d: any) => d.idProducto === linea.idProducto && d.tipoUnidad === linea.tipoUnidad && d.cantidad === linea.cantidad))
            if (!coincide) throw new Error("Los productos de la venta no coinciden con el pedido")
          }
          let recetaId: number | null = null
          let puntosPrevios = clienteFidelidad?.puntosFidelidad || 0
          if (idCliente) {
            await tx.$executeRawUnsafe(`SELECT id FROM "Cliente" WHERE id = ${Number(idCliente)} FOR UPDATE`)
            const clienteActual = await tx.cliente.findUnique({ where: { id: Number(idCliente) }, select: { puntosFidelidad: true, saldoFavor: true } })
            if (!clienteActual) throw new Error("Cliente no encontrado")
            if (Number(clienteActual.saldoFavor) < beneficios.saldoAplicado) throw new Error("El saldo a favor cambió; actualiza la venta")
            puntosPrevios = clienteActual.puntosFidelidad
          }
          // 1. Bloqueo pesimista de productos y lotes en orden determinista para evitar Deadlocks (SOLO físicos)
          const physicalProductIds = productIds.filter((id: number) => !productoMap.get(id)!.esServicio)
          const sortedPhysicalProductIds = [...physicalProductIds].sort((a, b) => a - b)
          
          if (sortedPhysicalProductIds.length > 0) {
            // SELECT ... FOR UPDATE en Postgres
            await tx.$executeRawUnsafe(
              `SELECT id FROM "Producto" WHERE id IN (${sortedPhysicalProductIds.join(",")}) FOR UPDATE`
            )
            
            // Locking the corresponding lotes
            await tx.$executeRawUnsafe(
              `SELECT id FROM "Lote" WHERE "idProducto" IN (${sortedPhysicalProductIds.join(",")}) FOR UPDATE`
            )
          }

          // 2. Re-verificación de stock tras adquirir el bloqueo (SOLO físicos)
          for (const [idProducto, cantidadTotal] of cantidadTotalPorProducto) {
            const prod = productoMap.get(idProducto)!
            if (prod.esServicio) continue // Ignorar servicios

            const dbProd = await tx.producto.findUnique({
              where: { id: idProducto },
              select: { nombre: true, stockActual: true, activo: true }
            })
            if (!dbProd || !dbProd.activo) {
              throw new Error(`Producto #${idProducto} no disponible o inactivo`)
            }
            const reserved = await tx.pedidoLineaCatalogo.aggregate({
              where: { idProducto, pedido: { estado: { in: ["CONFIRMADO", "LISTO"] }, reservadoHasta: { gt: new Date() }, ...(pedidoCatalogoId ? { id: { not: pedidoCatalogoId } } : {}) } },
              _sum: { unidades: true },
            })
            if (dbProd.stockActual - (reserved._sum.unidades || 0) < cantidadTotal) {
              throw new Error(`Stock insuficiente para ${prod.nombre} (actualizado: ${dbProd.stockActual})`)
            }
          }

          // 3. Integración Atómica de Recetas (Bloqueo y actualización de receta)
          if (numeroReceta) {
            const ahoraTransaction = new Date()
            const recetas = await tx.$queryRawUnsafe(
              `SELECT id, estado, "fechaVencimiento" FROM "Receta" WHERE "codigoReceta" = $1 FOR UPDATE`,
              numeroReceta
            )
            if (!recetas || recetas.length === 0) {
              throw new Error(`Receta con código ${numeroReceta} no encontrada`)
            }
            const rObj = recetas[0]
            recetaId = rObj.id
            if (!["EMITIDA", "EN_PREPARACION", "LISTA", "USADA_PARCIALMENTE"].includes(rObj.estado)) {
              throw new Error(`La receta con código ${numeroReceta} no está activa o ya fue usada`)
            }
            if (rObj.fechaVencimiento && new Date(rObj.fechaVencimiento) < ahoraTransaction) {
              throw new Error(`La receta con código ${numeroReceta} está vencida`)
            }

            const recetaDetalles = await tx.detalleReceta.findMany({
              where: { idReceta: rObj.id },
            })

            const productosRecetados = new Set(recetaDetalles.map((d: any) => d.idProducto))
            const productoAjeno = detalles.find((d: any) => !productosRecetados.has(d.idProducto))
            if (productoAjeno) {
              throw new Error(`El producto ${productoMap.get(productoAjeno.idProducto)?.nombre || productoAjeno.idProducto} no pertenece a la receta`)
            }

            for (const dDet of recetaDetalles) {
              const saleQty = cantidadTotalPorProducto.get(dDet.idProducto) || 0
              if (saleQty > 0) {
                const remaining = dDet.cantidad - dDet.cantidadFacturada
                if (saleQty > remaining) {
                  const prod = productoMap.get(dDet.idProducto)
                  throw new Error(`La cantidad a facturar (${saleQty}) supera el saldo pendiente (${remaining}) de la receta para el producto ${prod?.nombre || dDet.idProducto}`)
                }
                
                await tx.detalleReceta.update({
                  where: { id: dDet.id },
                  data: { cantidadFacturada: { increment: saleQty } },
                })
              }
            }

            const updatedDetalles = await tx.detalleReceta.findMany({
              where: { idReceta: rObj.id },
            })
            const allUsed = updatedDetalles.every((d: any) => d.cantidadFacturada >= d.cantidad)
            await tx.receta.update({
              where: { id: rObj.id },
              data: { estado: allUsed ? "USADA_COMPLETAMENTE" : "USADA_PARCIALMENTE" },
            })
          }

          // 4. Crear cabecera y detalles de la venta
          const cajaAbierta = await tx.cajaSesion.findFirst({ where: { idUsuario: user.id, estado: "ABIERTA" }, select: { id: true } })
          const nuevaVenta = await tx.venta.create({
            data: {
              fecha: new Date(),
              idCliente: idCliente ? Number(idCliente) : null,
              idUsuario: user.id,
              total,
              metodoPago,
              canalVenta: pedidoCatalogoId ? "WEB" : "FISICA",
              tarjetaUltimos4: tarjetaUltimos4 || null,
              titularTarjeta: titularTarjeta || null,
              nombrePodologo: nombrePodologo || null,
              numeroReceta: numeroReceta || null,
              tipoComprobante: tipoComprobante || "RECIBO",
          estado: estado || "COMPLETADA",
          estadoEntrega: estadoEntrega || "ENTREGADA",
              montoRecibido: montoRecibido !== undefined && montoRecibido !== null ? Number(montoRecibido) : null,
              cambio: cambio !== undefined && cambio !== null ? Number(cambio) : null,
              rucCliente: rucCliente || null,
              idDescuento: idDescuento || null,
              descuentoTotal: descuentoTotal ? Number(descuentoTotal) : 0,
              descuentoFidelizacion: beneficios.descuentoFidelizacion,
              saldoAplicado: beneficios.saldoAplicado,
              puntosGanados: beneficios.puntosGanados,
              idReceta: recetaId,
              idCaja: cajaAbierta?.id ?? null,
              detalles: {
                create: detalles.map((d: any) => ({
                  idProducto: d.idProducto,
                  cantidad: Number.parseInt(d.cantidad),
                  precioUnitario: d.precioUnitario,
                  subtotal: (d.precioUnitario * Number.parseInt(d.cantidad)) - Number(d.descuentoLinea || 0),
                  descuentoLinea: d.descuentoLinea ? Number(d.descuentoLinea) : 0,
                  tipoUnidad: d.tipoUnidad || "UNIDAD",
                })),
              },
            },
            include: {
              detalles: { include: { producto: true } },
              cliente: true,
              usuario: { include: { rol: true } },
            },
          })

          if (idCliente) {
            const puntosNuevos = puntosPrevios + beneficios.puntosGanados
            await tx.cliente.update({ where: { id: Number(idCliente) }, data: { puntosFidelidad: puntosNuevos, nivelFidelidad: nivelPorPuntos(puntosNuevos), ...(beneficios.saldoAplicado > 0 ? { saldoFavor: { decrement: beneficios.saldoAplicado } } : {}) } })
            if (beneficios.puntosGanados > 0) await tx.movimientoFidelizacion.create({ data: { idCliente: Number(idCliente), tipo: "PUNTOS_VENTA", puntos: beneficios.puntosGanados, idVenta: nuevaVenta.id, referencia: `Venta #${nuevaVenta.id}`, idUsuario: user.id } })
            if (beneficios.saldoAplicado > 0) await tx.movimientoFidelizacion.create({ data: { idCliente: Number(idCliente), tipo: "USO_SALDO", monto: -beneficios.saldoAplicado, idVenta: nuevaVenta.id, referencia: `Venta #${nuevaVenta.id}`, idUsuario: user.id } })
          }

          // 4b. Incrementar usosActuales del descuento si se aplicó uno
          if (idDescuento && saleDiscount > 0) {
            await tx.descuento.update({
              where: { id: idDescuento },
              data: { usosActuales: { increment: 1 } },
            })
          }

          // 5. Deducción por lote siguiendo FEFO (Vencimiento asc nulls last, luego creado asc) (SOLO físicos)
          const ahoraTransaction = new Date()
          for (const d of detalles) {
            const prod = productoMap.get(d.idProducto)!
            const createdDetalle = nuevaVenta.detalles.find((cd: any) => cd.idProducto === d.idProducto)!

            if (prod.esServicio) {
              // Si es servicio, omitir deducción de lotes y Kardex
              continue
            }

            let pendiente = d.cantidadDeducir
            
            const dbProduct = await tx.producto.findUnique({
              where: { id: d.idProducto },
              select: { stockActual: true }
            })
            
            const stockInicialProducto = dbProduct ? dbProduct.stockActual : prod.stockActual
            const nuevoStockProducto = stockInicialProducto - d.cantidadDeducir

            if (nuevoStockProducto < 0) {
              throw new Error(`El stock resultante para ${prod.nombre} sería negativo (${nuevoStockProducto})`)
            }

            // Cargar lotes y aplicar una única regla FEFO reutilizable.
            const lotes = await tx.lote.findMany({
              where: { idProducto: d.idProducto, activo: true, stockActual: { gt: 0 } },
            })
            const asignaciones = asignarLotesFEFO(lotes, d.cantidadDeducir, ahoraTransaction, d.idLotePreferido)

            for (const asignacion of asignaciones) {
              if (pendiente <= 0) break
              const lote = lotes.find((l: any) => l.id === asignacion.idLote)!
              const deducir = asignacion.cantidad
              const nuevoStockLote = lote.stockActual - deducir

              // Actualizar stock del lote
              await tx.lote.update({
                where: { id: lote.id },
                data: {
                  stockActual: nuevoStockLote,
                  activo: nuevoStockLote > 0,
                },
              })

              // Crear detalle lote de venta
              await tx.detalleVentaLote.create({
                data: {
                  idDetalleVenta: createdDetalle.id,
                  idLote: lote.id,
                  cantidad: deducir,
                }
              })

              // Registrar movimiento en KARDEX
              await tx.movimientoInventario.create({
                data: {
                  idProducto: d.idProducto,
                  idLote: lote.id,
                  tipo: "SALIDA_VENTA",
                  cantidad: deducir,
                  stockResultante: stockInicialProducto - (d.cantidadDeducir - pendiente + deducir),
                  costoUnitario: lote.costoCompra,
                  referencia: `Venta #${nuevaVenta.id}`,
                  idUsuario: user.id,
                  observacion: `Salida de lote: ${lote.codigoLote} (${deducir} unds)`
                },
              })

              lotesDeducidosAudit.push({
                idProducto: d.idProducto,
                lote: lote.codigoLote,
                cantidad: deducir,
                excepcionFEFO: asignacion.esExcepcion,
                motivo: asignacion.esExcepcion ? d.motivoCambioLote : null,
              })

              pendiente -= deducir
            }

            // Si por alguna inconsistencia queda stock pendiente sin lote vigente
            if (pendiente > 0) {
              throw new Error(`Stock vigente insuficiente en lotes para el producto ${prod.nombre}`)
            }

            // Decrementar el stock general del producto
            await tx.producto.update({
              where: { id: d.idProducto },
              data: { stockActual: { decrement: d.cantidadDeducir } },
            })

            if (d.idLotePreferido) {
              await tx.auditoriaLog.create({ data: { accion: "CAMBIO_LOTE_FEFO", entidad: "Venta", entidadId: nuevaVenta.id, idUsuario: user.id, modulo: "FARMACIA", motivo: d.motivoCambioLote, detalles: JSON.stringify({ idProducto: d.idProducto, idLotePreferido: d.idLotePreferido }) } })
            }
          }

          if (pedidoCatalogoId) {
            await tx.pedidoCatalogo.update({ where: { id: pedidoCatalogoId }, data: { estado: "ENTREGADO", ventaId: nuevaVenta.id, total, reservadoHasta: null, metodoPago, tarjetaUltimos4: tarjetaUltimos4 || null, titularTarjeta: titularTarjeta || null } })
          }
          return nuevaVenta
        }, {
          maxWait: 10000,
          timeout: 20000,
        })
        
        break // Si la transacción fue exitosa, salimos del ciclo de reintentos
      } catch (error: any) {
        attempts++
        const isTransient = 
          error.code === "P2034" || 
          error.code === "P2028" ||
          error.message?.includes("Transaction not found") ||
          error.message?.includes("deadlock") ||
          error.message?.includes("lock timeout") ||
          error.message?.includes("serialization")
        
        if (isTransient && attempts < maxAttempts) {
          console.warn(`[Venta] Conflicto transitorio de concurrencia. Reintentando intento ${attempts}/${maxAttempts} en ${delayMs}ms. Error: ${error.message}`)
          await new Promise(resolve => setTimeout(resolve, delayMs))
          delayMs *= 2 // Backoff exponencial
        } else {
          throw error
        }
      }
    }

    // Registrar en auditoría general de la aplicación
    registrarLog({
      accion: "CREAR_VENTA",
      entidad: "Venta",
      entidadId: venta.id,
      idUsuario: user.id,
      detalles: {
        total,
        metodoPago,
        idCliente: idCliente || null,
        tipoComprobante: tipoComprobante || "RECIBO",
        estado: estado || "COMPLETADA",
        montoRecibido: montoRecibido || null,
        cambio: cambio || null,
        rucCliente: rucCliente || null,
        items: detalles.length,
        productos: detalles.map((d: any) => ({
          idProducto: d.idProducto,
          cantidad: d.cantidad,
          tipoUnidad: d.tipoUnidad || "UNIDAD",
        })),
        lotesDeducidos: lotesDeducidosAudit
      },
    })

    return NextResponse.json(venta, { status: 201 })
  } catch (error: any) {
    console.error("Error creating venta:", error)
    const errorMsg = error.message || ""
    
    if (errorMsg.includes("no disponible o inactivo") || errorMsg.includes("no encontrado")) {
      return NextResponse.json({ error: errorMsg }, { status: 404 })
    }
    
    if (errorMsg.includes("Stock insuficiente") || errorMsg.includes("sería negativo") || errorMsg.includes("insuficiente en lotes")) {
      return NextResponse.json({ error: errorMsg }, { status: 400 })
    }
    
    if (errorMsg.includes("LOTE_VENCIDO")) {
      return NextResponse.json({ error: errorMsg }, { status: 422 })
    }

    if (error.code === "P2028" || errorMsg.includes("Transaction not found") || errorMsg.includes("timeout")) {
      return NextResponse.json({
        error: "La transacción de venta expiró por sobrecarga. Por favor, reintente en unos momentos."
      }, { status: 503 })
    }
    
    if (error.code === "P2034" || errorMsg.includes("deadlock") || errorMsg.includes("serialization") || errorMsg.includes("conflict")) {
      return NextResponse.json({
        error: "Conflicto de concurrencia detectado (el inventario cambió simultáneamente). Por favor, reintente."
      }, { status: 409 })
    }

    return NextResponse.json({ error: errorMsg || "Ocurrió un error inesperado al procesar la venta." }, { status: 500 })
  }
}
