import { timingSafeEqual } from "node:crypto"
import { procesarAvisosReposicion } from "@/lib/catalogo-reposicion"

export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const received = Buffer.from(request.headers.get("authorization") || "")
  const expected = Buffer.from("Bearer " + secret)
  if (!secret || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return Response.json({ error: "No autorizado" }, { status: 401 })
  }
  try {
    return Response.json(await procesarAvisosReposicion())
  } catch (error) {
    console.error("Reposición catálogo:", error)
    return Response.json({ error: "No se pudieron procesar los avisos" }, { status: 503 })
  }
}
