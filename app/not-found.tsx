import Link from "next/link"
import { ArrowLeft, SearchX } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <div className="w-full max-w-md text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground"><SearchX className="size-6" /></span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">Error 404</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">Esta sección no existe</h1>
        <p className="mt-2 text-sm text-muted-foreground">El enlace pudo cambiar o no está disponible para este sistema.</p>
        <Button asChild className="mt-6"><Link href="/"><ArrowLeft />Volver al dashboard</Link></Button>
      </div>
    </main>
  )
}
