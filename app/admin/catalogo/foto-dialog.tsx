"use client"

import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react"
import Image from "next/image"
import { ImagePlus, ScanLine, Upload } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

const width = 960
const height = 720
const initialFrame = { zoom: 100, horizontal: 0, vertical: 0 }
const clamp = (value: number) => Math.max(-100, Math.min(100, value))

function photoSize(image: HTMLImageElement, zoom: number) {
  const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight)
  const scale = fit * zoom / 100
  const scaledWidth = image.naturalWidth * scale
  const scaledHeight = image.naturalHeight * scale
  return {
    width: scaledWidth,
    height: scaledHeight,
    overflowX: Math.max(0, (scaledWidth - width) / 2),
    overflowY: Math.max(0, (scaledHeight - height) / 2),
  }
}

function drawPhoto(canvas: HTMLCanvasElement, image: HTMLImageElement, frame: typeof initialFrame) {
  const context = canvas.getContext("2d")
  if (!context) return false
  const size = photoSize(image, frame.zoom)
  const left = (width - size.width) / 2 + size.overflowX * frame.horizontal / 100
  const top = (height - size.height) / 2 + size.overflowY * frame.vertical / 100

  context.fillStyle = "#fff"
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = "high"
  context.drawImage(image, left, top, size.width, size.height)
  return true
}

export function CatalogoFotoDialog({ id, nombre, imagen, disabled, onSaved }: {
  id: number; nombre: string; imagen: string | null; disabled: boolean; onSaved: (url: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [decoded, setDecoded] = useState<{ file: File; image: HTMLImageElement } | null>(null)
  const [frame, setFrame] = useState(initialFrame)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ pointer: number; x: number; y: number; horizontal: number; vertical: number } | null>(null)
  const image = decoded && decoded.file === file ? decoded.image : null
  const size = image ? photoSize(image, frame.zoom) : null

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const next = new window.Image()
    let active = true
    next.onload = () => {
      if (!active) return
      if (!next.naturalWidth || !next.naturalHeight || next.naturalWidth * next.naturalHeight > 48_000_000) {
        setMessage("Elige una foto de hasta 48 megapíxeles.")
        return
      }
      setDecoded({ file, image: next })
    }
    next.onerror = () => { if (active) setMessage("No pudimos abrir la imagen. Prueba con otro archivo.") }
    next.src = url
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [file])

  useEffect(() => {
    if (image && canvas.current) drawPhoto(canvas.current, image, frame)
  }, [image, frame])

  function choose(next: File | undefined) {
    drag.current = null
    setFile(null)
    setDecoded(null)
    setFrame(initialFrame)
    setMessage("")
    if (!next) return
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type) || next.size > 12_000_000 || next.size === 0) {
      setMessage("Elige una imagen JPG, PNG o WebP de hasta 12 MB.")
      return
    }
    setFile(next)
  }

  function changeOpen(value: boolean) {
    if (busy) return
    if (!value) choose(undefined)
    setOpen(value)
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (busy || drag.current || !size || (!size.overflowX && !size.overflowY) || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, horizontal: frame.horizontal, vertical: frame.vertical }
  }

  function movePhoto(event: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current
    if (!size || !start || start.pointer !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const horizontal = size.overflowX ? clamp(start.horizontal + (event.clientX - start.x) * width * 100 / (bounds.width * size.overflowX)) : 0
    const vertical = size.overflowY ? clamp(start.vertical + (event.clientY - start.y) * height * 100 / (bounds.height * size.overflowY)) : 0
    setFrame(previous => ({ ...previous, horizontal, vertical }))
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const output = canvas.current
    if (!image || !output || busy) return
    setBusy(true)
    setMessage("")
    try {
      if (!drawPhoto(output, image, frame)) throw new Error("No pudimos preparar la foto. Inténtalo de nuevo.")
      const photo = await new Promise<Blob | null>(resolve => output.toBlob(resolve, "image/jpeg", 0.92))
      if (!photo) throw new Error("No pudimos preparar la foto. Inténtalo de nuevo.")
      const form = new FormData()
      form.set("productId", String(id))
      form.set("file", photo, "producto.jpg")

      const response = await fetch("/api/admin/catalogo/imagen", { method: "POST", body: form })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.url !== "string") throw new Error(data?.error || "No se pudo subir la foto. Inténtalo de nuevo.")
      onSaved(data.url)
      choose(undefined)
      setOpen(false)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo subir la foto.")
    } finally { setBusy(false) }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" disabled={disabled} aria-label={(imagen ? "Cambiar foto de " : "Agregar foto de ") + nombre}>
        <ImagePlus aria-hidden="true" /> {imagen ? "Cambiar foto" : "Agregar foto"}
      </Button>
    </DialogTrigger>
    <DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{imagen ? "Cambiar foto" : "Agregar foto"}</DialogTitle>
        <DialogDescription>{nombre} · Ajusta cómo se verá en el catálogo.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={event => void save(event)}>
        <label className="block space-y-1 text-sm font-medium">
          <span>Archivo de imagen</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => choose(event.target.files?.[0])} disabled={busy}
            className="block w-full rounded-md border bg-background p-2 text-sm file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-foreground" />
          <span className="block text-xs font-normal text-muted-foreground">JPG, PNG o WebP · hasta 12 MB</span>
        </label>
        <div className="mx-auto grid aspect-[4/3] w-full max-w-80 place-items-center overflow-hidden rounded-xl border bg-white">
          {image ? <canvas ref={canvas} width={width} height={height} role="img" aria-label={"Vista previa de " + nombre}
            className={"block h-full w-full " + (size?.overflowX || size?.overflowY ? "touch-none cursor-grab active:cursor-grabbing" : "")}
            onPointerDown={startDrag} onPointerMove={movePhoto} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} />
            : file && !message ? <p className="text-sm text-zinc-600" role="status">Abriendo foto…</p>
            : imagen ? <Image unoptimized src={imagen} alt={"Foto actual de " + nombre} width={400} height={300} className="h-full w-full object-contain" />
            : <div className="flex flex-col items-center gap-2 text-sm text-zinc-600"><ImagePlus className="size-7" aria-hidden="true" />Vista previa de la foto</div>}
        </div>
        {image && <fieldset className="space-y-3" disabled={busy}>
          <legend className="mb-2 text-sm font-medium">Encuadre</legend>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-44 flex-1 space-y-1 text-sm">
              <span className="flex justify-between gap-2"><span>Acercar</span><span className="tabular-nums">{frame.zoom}%</span></span>
              <input className="block w-full accent-primary" type="range" min={100} max={300} step={5} value={frame.zoom} onChange={event => setFrame(previous => ({ ...previous, zoom: Number(event.target.value) }))} />
            </label>
            <Button type="button" size="sm" variant="outline" onClick={() => setFrame(previous => ({ ...previous, horizontal: 0, vertical: 0 }))}>
              <ScanLine aria-hidden="true" />Centrar
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Mover horizontalmente
              <input className="block w-full accent-primary" type="range" min={-100} max={100} step={5} value={size?.overflowX ? frame.horizontal : 0} disabled={!size?.overflowX} onChange={event => setFrame(previous => ({ ...previous, horizontal: Number(event.target.value) }))} />
            </label>
            <label className="space-y-1 text-sm">Mover verticalmente
              <input className="block w-full accent-primary" type="range" min={-100} max={100} step={5} value={size?.overflowY ? frame.vertical : 0} disabled={!size?.overflowY} onChange={event => setFrame(previous => ({ ...previous, vertical: Number(event.target.value) }))} />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">Acerca la imagen y arrástrala para mover el encuadre.</p>
        </fieldset>}
        {message && <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{message}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>Cancelar</Button>
          <Button type="submit" disabled={!image || busy}><Upload aria-hidden="true" />{busy ? "Guardando foto…" : "Guardar foto"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
