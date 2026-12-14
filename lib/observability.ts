const SECRET_PATTERNS = [
  /postgres(?:ql)?:\/\/[^\s]+/gi,
  /(?:password|secret|token|authorization)\s*[=:]\s*[^\s,;]+/gi,
]

export function sanitizeLogValue(value: unknown) {
  let output = value instanceof Error ? value.message : String(value)
  for (const pattern of SECRET_PATTERNS) output = output.replace(pattern, "[REDACTED]")
  return output.slice(0, 2_000)
}

export function logServerError(event: string, error: unknown, context: Record<string, unknown> = {}) {
  const digest = typeof error === "object" && error !== null && "digest" in error
    ? String(error.digest)
    : undefined

  console.error(JSON.stringify({
    level: "error",
    event,
    timestamp: new Date().toISOString(),
    message: sanitizeLogValue(error),
    digest,
    ...context,
  }))
}
