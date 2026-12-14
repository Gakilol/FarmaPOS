import type { Instrumentation } from "next"

import { logServerError } from "@/lib/observability"

export function register() {
  console.info(JSON.stringify({
    level: "info",
    event: "farmapos.server.ready",
    timestamp: new Date().toISOString(),
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown",
  }))
}

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  logServerError("farmapos.request.failed", error, {
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    routerKind: context.routerKind,
  })
}
