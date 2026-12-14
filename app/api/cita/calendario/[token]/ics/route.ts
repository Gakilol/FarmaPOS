import { NextRequest, NextResponse } from "next/server"
import { appointmentIcs, readAppointmentCalendar } from "@/lib/appointment-calendar"
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const cita = await readAppointmentCalendar((await params).token)
  if (!cita) return NextResponse.json({ error: "Enlace no disponible" }, { status: 404 })
  return new NextResponse(appointmentIcs(cita), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="cita-farmapos.ics"', "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } })
}
