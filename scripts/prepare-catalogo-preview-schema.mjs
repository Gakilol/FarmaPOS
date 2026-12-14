import { spawnSync } from "node:child_process"

if (process.env.CATALOGO_PREVIEW_SCHEMA_SYNC !== "true") process.exit(0)

const databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
let databaseName = ""
try {
  databaseName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1))
} catch {
  console.error("No se configuró la base aislada de la vista previa")
  process.exit(1)
}

if (process.env.VERCEL_ENV !== "preview" || databaseName !== "farmapos_prototipo") {
  console.error("La sincronización del esquema solo se permite en la base aislada del prototipo")
  process.exit(1)
}

const result = spawnSync("npx", ["prisma", "db", "push", "--skip-generate"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: process.env,
})
process.exit(result.status ?? 1)
