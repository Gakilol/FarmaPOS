import { z } from "zod"

/** Referencia opcional para conciliación; el cobro se registra al entregar. */
export const catalogoPaymentSchema = z.object({
  metodoPago: z.enum(["EFECTIVO", "TARJETA", "TRANSFERENCIA"]),
  tarjetaUltimos4: z.string().trim().regex(/^\d{4}$/, "Indica exactamente los últimos 4 dígitos").nullish().or(z.literal("")),
  titularTarjeta: z.string().trim().min(2, "Indica el nombre del titular").max(120).nullish().or(z.literal("")),
}).superRefine((data, ctx) => {
  const hasCard = Boolean(data.tarjetaUltimos4 || data.titularTarjeta)
  if (hasCard && data.metodoPago !== "TARJETA") ctx.addIssue({ code: "custom", path: ["metodoPago"], message: "Los datos de tarjeta requieren pago con tarjeta" })
  if (hasCard && (!data.tarjetaUltimos4 || !data.titularTarjeta)) ctx.addIssue({ code: "custom", path: ["tarjetaUltimos4"], message: "Completa los últimos 4 dígitos y el nombre del titular, o deja ambos vacíos" })
})
