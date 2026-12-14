"use client"

import type { ReactNode } from "react"

/** Ratón: doble clic. Pantalla táctil/lápiz: un toque. Teclado: Enter o Espacio. */
export function AppointmentOpenButton({ children, label, className, onOpen }: {
  children: ReactNode; label: string; className?: string; onOpen: () => void
}) {
  return <button type="button" aria-label={label} title="Doble clic para ver la cita; en móvil, toca una vez."
    className={className}
    onDoubleClick={onOpen}
    onPointerUp={event => { if (event.pointerType === "touch" || event.pointerType === "pen") onOpen() }}
    onClick={event => { if (event.detail === 0) onOpen() }}>
    {children}
  </button>
}
