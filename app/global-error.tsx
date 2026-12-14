"use client"

import { useEffect } from "react"
import { AlertTriangle, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Error global de FarmaPOS", error.digest || error.message)
  }, [error])

  return (
    <html lang="es">
      <body className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <main className="w-full max-w-md rounded-xl border border-red-500/20 bg-card p-7 text-center shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-red-500/10 text-red-700 dark:text-red-300">
            <AlertTriangle className="size-6" />
          </span>
          <h1 className="mt-5 font-serif text-2xl font-semibold">No pudimos completar esta pantalla</h1>
          <p className="mt-2 text-sm text-muted-foreground">Tus datos no fueron modificados. Intenta cargar nuevamente; si continúa, comunica el código de referencia al administrador.</p>
          {error.digest && <p className="mt-3 font-mono text-xs text-muted-foreground">Referencia: {error.digest}</p>}
          <Button onClick={reset} className="mt-6"><RotateCcw />Intentar nuevamente</Button>
        </main>
      </body>
    </html>
  )
}
