"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Send, Bot, User, AlertTriangle,
  ArrowRight, Lightbulb, TrendingUp, PackageSearch,
  ClipboardList, ShieldAlert, Database, Loader2, Upload,
  Plus, MessageSquare, Trash2, History, FileSpreadsheet, X, CalendarDays,
} from "lucide-react"
import { toast } from "sonner"
import { checkToolPermission, resolveRole, IA_ROLE_SCOPE } from "@/lib/ia/permissions"
import { rolePreviewAssistantEndpoint } from "@/lib/role-preview"
import { compactChatHistory, getLocalCapabilities } from "@/lib/ia/local-assistant"
import type { IAToolName } from "@/lib/ia/types"
import { useCurrentUser } from "@/app/hooks/useCurrentUser"

// ---------------------------------------------------------------------------
// Tipos locales
// ---------------------------------------------------------------------------

interface Message {
  id?: string
  role: "user" | "assistant"
  content: string
  toolsUsed?: string[]
  toolStatus?: string | null
  isToolLoading?: boolean
  mode?: "vertex_ai" | "gemini" | "local_operational" | "groq_limited" | string
  fallbackReason?: string
}

interface Conversation {
  id: string
  titulo: string
  vistaPrevia?: string
  updatedAt: string
  importacionActiva?: { id: string; archivo: string } | null
}

// ---------------------------------------------------------------------------
// Helpers de renderizado Markdown (sin dependencias externas)
// ---------------------------------------------------------------------------

function parseInlineStyles(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`|\*.*?\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    if (part.startsWith("`") && part.endsWith("`"))
      return <code key={i} className="px-1.5 py-0.5 rounded bg-muted text-xs font-mono text-primary border border-border/40">{part.slice(1, -1)}</code>
    if (part.startsWith("*") && part.endsWith("*"))
      return <em key={i} className="italic text-muted-foreground">{part.slice(1, -1)}</em>
    return part
  })
}

function renderMarkdown(content: string): React.ReactNode {
  const lines = content.split("\n")
  const nodes: React.ReactNode[] = []
  let tableRows: string[][] = []
  let tableHeaders: string[] | null = null
  let inTable = false

  const flushTable = (key: number) => {
    if (!tableHeaders || tableRows.length === 0) return
    nodes.push(
      <div key={`table-${key}`} className="overflow-x-auto my-3 rounded-xl border border-border/60">
        <table className="w-full min-w-[36rem] text-sm [overflow-wrap:normal]">
          <thead className="bg-muted/60">
            <tr>
              {tableHeaders.map((h, ci) => (
                <th key={ci} className="px-3 py-2 text-left font-semibold text-foreground border-b border-border/40">
                  {parseInlineStyles(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row, ri) => (
              <tr key={ri} className={ri % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                {row.map((cell, ci) => (
                  <td key={ci} className="px-3 py-1.5 text-muted-foreground border-b border-border/20 last:border-0">
                    {parseInlineStyles(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
    tableHeaders = null
    tableRows = []
    inTable = false
  }

  lines.forEach((line, idx) => {
    // Línea horizontal
    if (line.startsWith("---")) {
      flushTable(idx)
      nodes.push(<hr key={idx} className="border-border/40 my-3" />)
      return
    }

    // Tablas Markdown
    if (line.startsWith("|")) {
      const cells = line.split("|").map((c) => c.trim()).filter((c) => c !== "")
      if (line.includes("---")) { inTable = true; return } // separador
      if (!inTable && !tableHeaders) {
        tableHeaders = cells
      } else {
        tableRows.push(cells)
      }
      return
    } else if (inTable || tableHeaders) {
      flushTable(idx)
    }

    // Headers
    if (line.startsWith("### ")) { nodes.push(<h3 key={idx} className="text-base font-bold text-foreground mt-4 mb-1.5">{parseInlineStyles(line.slice(4))}</h3>); return }
    if (line.startsWith("#### ")) { nodes.push(<h4 key={idx} className="text-sm font-bold text-foreground mt-3 mb-1">{parseInlineStyles(line.slice(5))}</h4>); return }
    if (line.startsWith("## ")) { nodes.push(<h2 key={idx} className="text-lg font-bold text-foreground mt-5 mb-2">{parseInlineStyles(line.slice(3))}</h2>); return }
    if (line.startsWith("# ")) { nodes.push(<h1 key={idx} className="text-xl font-bold text-foreground mt-5 mb-2">{parseInlineStyles(line.slice(2))}</h1>); return }

    // Listas
    if (line.startsWith("- ") || line.startsWith("* ")) {
      nodes.push(
        <div key={idx} className="flex items-start gap-2 my-0.5">
          <span className="text-primary mt-1.5 shrink-0">•</span>
          <span className="text-sm text-foreground/90">{parseInlineStyles(line.slice(2))}</span>
        </div>
      )
      return
    }

    // Listas numeradas
    if (/^\d+\.\s/.test(line)) {
      const match = line.match(/^(\d+)\.\s(.*)/)
      if (match) {
        nodes.push(
          <div key={idx} className="flex items-start gap-2 my-0.5">
            <span className="text-primary font-mono text-xs mt-1 shrink-0 w-5 text-right">{match[1]}.</span>
            <span className="text-sm text-foreground/90">{parseInlineStyles(match[2])}</span>
          </div>
        )
        return
      }
    }

    // Blockquotes (avisos médicos)
    if (line.startsWith("> ") || line.startsWith("⚕️")) {
      nodes.push(
        <div key={idx} className="my-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs">
          {parseInlineStyles(line.replace(/^>\s/, ""))}
        </div>
      )
      return
    }

    // Línea vacía
    if (line.trim() === "") { nodes.push(<div key={idx} className="h-1.5" />); return }

    // Párrafo normal
    nodes.push(
      <p key={idx} className="text-sm text-foreground/90 leading-relaxed">
        {parseInlineStyles(line)}
      </p>
    )
  })

  flushTable(lines.length)
  return <div className="space-y-1 break-words [overflow-wrap:anywhere]">{nodes}</div>
}

const FALLBACK_LABELS: Record<string, string> = {
  not_configured: "Gemini no está configurado; se usó el respaldo local.",
  timeout: "Gemini tardó demasiado; se usó el respaldo local.",
  rate_limit: "Gemini alcanzó su límite de uso; se usó el respaldo local.",
  connection_error: "No se pudo conectar con Gemini; se usó el respaldo local.",
  provider_error: "Gemini no estuvo disponible; se usó el respaldo local.",
  empty_response: "Gemini no devolvió una respuesta; se usó el respaldo local.",
}

// ---------------------------------------------------------------------------
// Etiqueta de herramienta usada
// ---------------------------------------------------------------------------

const TOOL_LABELS: Record<string, string> = {
  getAppointmentSchedule:         "Agenda de podología",
  getDashboardSummary:            "📊 Resumen del sistema",
  getLowStockProducts:            "📦 Stock bajo",
  getExpiredProducts:             "⚠️ Vencidos",
  getProductsNearExpiration:      "📅 Por vencer",
  searchProducts:                 "🔍 Catálogo",
  getProductDetails:              "📋 Detalle producto",
  getProductLots:                 "🗂️ Lotes (FEFO)",
  getTopSellingProducts:          "🏆 Más vendidos",
  getSalesSummary:                "💰 Ventas",
  getInventoryMovements:          "📜 Kardex",
  getAuditAlerts:                 "🛡️ Auditoría",
  getSuggestedPurchaseOrder:      "🛒 Sugerencia compra",
  createPurchaseDraft:            "📝 Borrador compra",
  createInventoryAdjustmentDraft: "⚖️ Borrador ajuste",
  searchPatients:                 "Pacientes",
  getPatientClinicalHistory:      "Historial clínico",
  getMostCommonClinicalConditions: "Condiciones frecuentes",
}

// ---------------------------------------------------------------------------
// Mensaje de bienvenida
// ---------------------------------------------------------------------------

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: "### Bienvenido a FarmaPOS IA\n\nConsulta información autorizada para tu trabajo.",
}

// ---------------------------------------------------------------------------
// Sugerencias rápidas
// ---------------------------------------------------------------------------

const SUGGESTIONS: { text: string; previewText?: string; icon: typeof User; tool: IAToolName }[] = [
  { text: "¿Qué citas hay hoy?", icon: CalendarDays, tool: "getAppointmentSchedule" },
  { text: "¿Qué citas están confirmadas esta semana?", icon: CalendarDays, tool: "getAppointmentSchedule" },
  { text: "¿Qué productos están por vencer?", icon: AlertTriangle, tool: "getProductsNearExpiration" },
  { text: "¿Qué productos tienen stock bajo?", icon: Lightbulb, tool: "getLowStockProducts" },
  { text: "¿Cuáles son los 10 productos más vendidos?", icon: TrendingUp, tool: "getTopSellingProducts" },
  { text: "Genera una sugerencia de orden de compra", icon: ClipboardList, tool: "getSuggestedPurchaseOrder" },
  { text: "¿Hay alertas de auditoría esta semana?", icon: ShieldAlert, tool: "getAuditAlerts" },
  { text: "Busca Paracetamol en el inventario", icon: PackageSearch, tool: "searchProducts" },
  { text: "Busca paciente Ana", previewText: "Busca paciente de demostración", icon: User, tool: "searchPatients" },
  { text: "¿Cuáles son las condiciones frecuentes?", icon: ClipboardList, tool: "getMostCommonClinicalConditions" },
]

// ---------------------------------------------------------------------------
// Componente principal
// ---------------------------------------------------------------------------

export default function AsistenteIAPage() {
  const { user } = useCurrentUser()
  const preview = Boolean(user?.previewRole)
  const role = resolveRole(user?.rolNombre ?? "")
  const scope = IA_ROLE_SCOPE[role]
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const [activeImportId, setActiveImportId] = useState<string | null>(null)
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [toolLoadingLabel, setToolLoadingLabel] = useState<string>("Consultando...")
  const chatEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadConversations = useCallback(async () => {
    if (!user || user.previewRole) return
    setHistoryLoading(true)
    try {
      const response = await fetch("/api/ia/conversaciones", { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo cargar el historial")
      setConversations(data.conversaciones ?? [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el historial")
    } finally {
      setHistoryLoading(false)
    }
  }, [user])

  useEffect(() => { loadConversations() }, [loadConversations])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const createConversation = useCallback(async (firstText: string) => {
    const title = firstText.replace(/\s+/g, " ").trim().slice(0, 70) || "Nueva conversación"
    const response = await fetch("/api/ia/conversaciones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: title }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || "No se pudo crear la conversación")
    setCurrentConversationId(data.conversacion.id)
    return data.conversacion.id as string
  }, [])

  const saveMessage = useCallback(async (conversationId: string, message: Message) => {
    const response = await fetch(`/api/ia/conversaciones/${conversationId}/mensajes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: message.role,
        content: message.content,
        metadata: { toolsUsed: message.toolsUsed ?? [], mode: message.mode ?? null, fallbackReason: message.fallbackReason ?? null },
      }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new Error(data.error || "No se pudo guardar el mensaje")
    }
  }, [])

  const openConversation = useCallback(async (conversation: Conversation) => {
    if (loading || uploading) return
    setHistoryOpen(false)
    setHistoryLoading(true)
    try {
      const response = await fetch(`/api/ia/conversaciones/${conversation.id}`, { cache: "no-store" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "No se pudo abrir la conversación")
      const storedMessages: Message[] = (data.conversacion.mensajes ?? []).map((message: any) => ({
        id: message.id,
        role: message.rol,
        content: message.contenido,
        toolsUsed: Array.isArray(message.metadata?.toolsUsed) ? message.metadata.toolsUsed : [],
        mode: message.metadata?.mode,
        fallbackReason: message.metadata?.fallbackReason,
      }))
      setMessages(storedMessages.length > 0 ? storedMessages : [WELCOME_MESSAGE])
      setCurrentConversationId(conversation.id)
      setActiveImportId(data.conversacion.importacionActiva?.id ?? null)
      setInput("")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo abrir la conversación")
    } finally {
      setHistoryLoading(false)
    }
  }, [loading, uploading, setInput])

  const handleNewChat = useCallback(() => {
    if (loading || uploading) return
    setMessages([WELCOME_MESSAGE])
    setCurrentConversationId(null)
    setActiveImportId(null)
    setInput("")
    setHistoryOpen(false)
  }, [loading, uploading, setInput])

  const deleteConversation = useCallback(async (conversationId: string) => {
    if (!window.confirm("¿Eliminar esta conversación y todos sus mensajes?")) return
    const response = await fetch(`/api/ia/conversaciones/${conversationId}`, { method: "DELETE" })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      return toast.error(data.error || "No se pudo eliminar la conversación")
    }
    if (currentConversationId === conversationId) handleNewChat()
    await loadConversations()
    toast.success("Conversación eliminada")
  }, [currentConversationId, handleNewChat, loadConversations])

  const handleSend = useCallback(async (textToSend?: string) => {
    const messageText = textToSend ?? input
    if (!messageText.trim() || loading || role === "UNKNOWN") return
    if (messageText.length > 2500) {
      toast.error("La consulta no puede superar 2500 caracteres")
      return
    }
    if (!textToSend) setInput("")

    const userMessage: Message = { role: "user", content: messageText }
    const newMessages: Message[] = [...messages, userMessage]
    setMessages(newMessages)
    setLoading(true)
    setToolLoadingLabel("Analizando tu consulta...")

    try {
      let conversationId = preview ? null : currentConversationId
      if (!preview) {
        try {
          conversationId ??= await createConversation(messageText)
          await saveMessage(conversationId, userMessage)
        } catch {
          conversationId = null
          toast.warning("No se pudo guardar el historial. La consulta continuará.")
        }
      }

      const endpoint = preview ? rolePreviewAssistantEndpoint : activeImportId ? `/api/ia/importaciones/${activeImportId}` : "/api/ia/chat"
      const requestBody = preview ? { messages: [userMessage] } : activeImportId
        ? { respuesta: messageText }
        : { messages: compactChatHistory(newMessages.filter(m => m !== WELCOME_MESSAGE)) }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)

      if (data.error) {
        toast.error(data.error)
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `❌ **Error:** ${data.error}` },
        ])
      } else {
        const assistantMessage: Message = {
          role: "assistant",
          content: data.text,
          toolsUsed: data.toolsUsed ?? [],
          mode: activeImportId ? "importacion_excel" : data.mode,
          fallbackReason: data.fallbackReason,
        }
        setMessages((prev) => [...prev, assistantMessage])
        if (conversationId) {
          try { await saveMessage(conversationId, assistantMessage) }
          catch { toast.warning("La respuesta está lista, pero no pudo guardarse en el historial.") }
        }
        if (data.finalizada) setActiveImportId(null)
        if (conversationId) await loadConversations()
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al comunicarse con el asistente de IA")
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "⚠️ Ocurrió un error al procesar tu solicitud. Por favor intenta de nuevo.",
        },
      ])
    } finally {
      setLoading(false)
    }
  }, [messages, input, loading, role, preview, currentConversationId, createConversation, saveMessage, activeImportId, loadConversations, setInput])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleFileUpload = useCallback(async (file: File) => {
    if (user?.rolNombre !== "ADMIN") return toast.error("Solo administración puede importar productos")
    if (!/\.(xlsx|xls)$/i.test(file.name)) return toast.error("Selecciona un archivo Excel .xlsx o .xls")
    if (file.size > 5 * 1024 * 1024) return toast.error("El archivo no puede superar 5 MB")
    setUploading(true)
    setLoading(true)
    setToolLoadingLabel("Revisando columnas y productos...")
    try {
      const XLSX = await import("xlsx-js-style")
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true })
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
      if (!firstSheet) throw new Error("El Excel no contiene hojas")
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: null, raw: true })
      if (rows.length === 0) throw new Error("La primera hoja no contiene productos")
      if (rows.length > 250) throw new Error("Por seguridad, importa un máximo de 250 productos por archivo")

      const conversationId = currentConversationId ?? await createConversation(`Importar productos: ${file.name}`)
      const userMessage: Message = { role: "user", content: `Adjunté el archivo **${file.name}** para importar productos.` }
      setMessages((prev) => [...prev, userMessage])
      await saveMessage(conversationId, userMessage)

      const response = await fetch("/api/ia/importaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archivo: file.name, filas: rows, conversacionId: conversationId }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "No se pudo analizar el Excel")
      const assistantMessage: Message = { role: "assistant", content: data.text, mode: "importacion_excel" }
      setMessages((prev) => [...prev, assistantMessage])
      setActiveImportId(data.importacionId)
      await saveMessage(conversationId, assistantMessage)
      await loadConversations()
      toast.success("Excel revisado; la IA te indicará qué falta")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo leer el Excel")
    } finally {
      setUploading(false)
      setLoading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }, [user, currentConversationId, createConversation, saveMessage, loadConversations])

  // Indicador de herramienta en uso
  useEffect(() => {
    if (!loading) return
    const labels = [
      "Verificando permisos…",
      "Consultando información autorizada…",
      "Preparando respuesta…",
    ]
    let i = 0
    const interval = setInterval(() => {
      i = (i + 1) % labels.length
      setToolLoadingLabel(labels[i])
    }, 1800)
    return () => clearInterval(interval)
  }, [loading])

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-background">
      <Sidebar />
      {!preview && historyOpen && (
        <button
          aria-label="Cerrar historial"
          className="fixed inset-0 z-30 bg-black/50"
          onClick={() => setHistoryOpen(false)}
        />
      )}
      {!preview && historyOpen && <aside aria-label="Historial de conversaciones" className="fixed inset-y-0 right-0 z-40 flex w-[min(88vw,22rem)] flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <span className="text-sm font-semibold">Chats guardados</span>
          </div>
          <Button aria-label="Cerrar historial" variant="ghost" size="icon" className="size-11" onClick={() => setHistoryOpen(false)}>
            <X className="size-4" />
          </Button>
        </div>
        <div className="p-3">
          <Button onClick={handleNewChat} className="w-full justify-start gap-2" disabled={loading || uploading || !user}>
            <Plus className="size-4" />
            Nuevo chat
          </Button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {historyLoading && conversations.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Cargando historial…
            </div>
          ) : conversations.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              Tus conversaciones aparecerán aquí.
            </div>
          ) : conversations.map((conversation) => (
            <div
              key={conversation.id}
              className={`group flex items-start gap-2 rounded-xl border px-3 py-2.5 transition-colors ${currentConversationId === conversation.id ? "border-primary/30 bg-primary/10" : "border-transparent hover:bg-muted/60"}`}
            >
              <button className="min-w-0 flex-1 text-left" onClick={() => openConversation(conversation)}>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  {conversation.importacionActiva ? <FileSpreadsheet className="size-3.5 shrink-0 text-emerald-500" /> : <MessageSquare className="size-3.5 shrink-0 text-primary" />}
                  <span className="truncate">{conversation.titulo}</span>
                </span>
                <span className="mt-1 block truncate text-[10px] text-muted-foreground">{conversation.vistaPrevia}</span>
                <span className="mt-1 block text-[9px] text-muted-foreground/70">
                  {new Intl.DateTimeFormat("es-NI", { dateStyle: "medium" }).format(new Date(conversation.updatedAt))}
                </span>
              </button>
              <button
                aria-label={`Eliminar ${conversation.titulo}`}
                className="mt-0.5 rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-500 group-hover:opacity-100 focus:opacity-100"
                onClick={() => deleteConversation(conversation.id)}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="border-t border-border px-4 py-3 text-[10px] leading-relaxed text-muted-foreground">
          Tu historial es privado. Los chats antiguos sin permisos verificables o de otro rol permanecen ocultos.
        </div>
      </aside>}
      <main id="main-content" className={`flex-1 flex flex-col h-dvh min-h-0 overflow-hidden min-w-0 ${preview ? "pt-16 md:pt-0" : ""}`}>

        {/* ── Header ── */}
        <header className={`${preview ? "px-3" : "pl-16 pr-3"} md:px-6 py-3 border-b border-border bg-card/70 backdrop-blur-md flex items-center justify-between z-10 shrink-0`}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-none shrink-0">
              <Bot className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground flex items-center gap-2">
                FarmaPos IA
                <span className="hidden sm:inline text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full border border-primary/20">
                  IA OPERATIVA
                </span>
              </h1>
              <p className="hidden sm:flex text-xs text-muted-foreground items-center gap-1">
                <Database className="w-3 h-3" />
                Gemini principal · Respaldo local automático
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!preview && <Button
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen(true)}
              className="gap-1.5 text-xs"
            >
              <History className="size-3.5" /> Historial
            </Button>}
            <Button variant="outline" size="sm" onClick={handleNewChat} disabled={loading || uploading} className={`gap-1.5 text-xs ${preview ? "flex" : "hidden sm:flex"}`}>
              <Plus className="size-3.5" /> Nuevo chat
            </Button>
          </div>
        </header>

        <div className="border-b border-border bg-primary/5 px-4 py-3 sm:px-6">
          <p className="flex items-center gap-2 text-xs font-semibold text-primary"><ShieldAlert className="size-4 shrink-0" />{scope.label}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{scope.description}</p>
          {preview && <p className="mt-1 text-xs font-medium text-foreground">Datos de demostración · Las consultas se descartan al salir.</p>}
        </div>

        {/* ── Área de Chat ── */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((message, idx) => {
              const isAi = message.role === "assistant"
              return (
                <div
                  key={idx}
                  className={`flex gap-3 items-start ${isAi ? "justify-start" : "flex-row-reverse"}`}
                >
                  {/* Avatar */}
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                    isAi
                      ? "bg-primary text-white"
                      : "bg-muted text-foreground"
                  }`}>
                    {isAi ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                  </div>

                  {/* Burbuja */}
                  <div className={`space-y-1.5 min-w-0 ${isAi ? "w-full max-w-[calc(100%-2.75rem)]" : "max-w-[85%]"}`}>
                    <div className={`px-4 py-3 rounded-2xl border ${
                      isAi
                        ? "bg-card border-border rounded-tl-none shadow-sm"
                        : "bg-primary text-primary-foreground border-transparent rounded-tr-none shadow-md"
                    }`}>
                      {isAi
                        ? renderMarkdown(message === WELCOME_MESSAGE ? `### Tu asistente de ${role === "DOCTOR" ? "podología" : "FarmaPOS"}\n\n${getLocalCapabilities(role)}` : message.content)
                        : <p className="text-sm font-medium leading-relaxed">{message.content}</p>
                      }
                    </div>

                    {/* Herramientas usadas */}
                    {isAi && message.toolsUsed && message.toolsUsed.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 px-1">
                        {[...new Set(message.toolsUsed)].map((tool, ti) => (
                          <span
                            key={ti}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-cyan-600 dark:text-primary border border-primary/20 font-medium"
                          >
                            {TOOL_LABELS[tool] ?? tool}
                          </span>
                        ))}
                      </div>
                    )}
                    {isAi && message.mode && idx > 0 && (
                      <div className="px-1">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border/60 font-medium">
                          {message.mode === "vertex_ai" ? "Gemini · Vertex AI" : message.mode === "gemini" ? "Gemini" : message.mode === "local_operational" ? (message.fallbackReason ? "Respaldo local" : "Control de acceso local") : message.mode === "role_preview" ? "Demostración" : message.mode === "importacion_excel" ? "Importación Excel" : "Modo limitado"}
                        </span>
                        {message.fallbackReason && <p className="mt-1 text-xs text-muted-foreground">{FALLBACK_LABELS[message.fallbackReason] ?? "Se usó el respaldo local."}</p>}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Indicador de carga con herramienta */}
            {loading && (
              <div className="flex gap-3 items-start justify-start animate-in fade-in-0 duration-200">
                <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shrink-0 shadow-md">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-card border border-border rounded-tl-none shadow-sm">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />
                    <span className="text-xs text-muted-foreground">{toolLoadingLabel}</span>
                    <div className="flex gap-0.5 ml-1">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="w-1.5 h-1.5 rounded-full bg-cyan-500/60 animate-bounce"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </div>

        {/* ── Input Area ── */}
        <div className="p-3 sm:p-4 border-t border-border bg-card/70 backdrop-blur-md z-10 shrink-0">
          <div className="max-w-3xl mx-auto space-y-3">

            {activeImportId && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <FileSpreadsheet className="size-4 shrink-0" />
                <span className="flex-1">Importación en revisión: responde los datos faltantes o escribe <strong>IMPORTAR</strong>.</span>
              </div>
            )}

            {/* Sugerencias rápidas (solo al inicio) */}
            {messages.length === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {SUGGESTIONS.filter((sug) => checkToolPermission(sug.tool, role)).map((sug) => {
                  const IconComponent = sug.icon
                  const text = preview ? sug.previewText ?? sug.text : sug.text
                  return (
                    <button
                      key={sug.text}
                      onClick={() => handleSend(text)}
                      disabled={loading}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left text-xs font-medium hover:bg-muted/30 transition-colors duration-150 group active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-foreground bg-card border-border`}
                    >
                      <IconComponent className="w-3.5 h-3.5 shrink-0" />
                      <span className="flex-1 line-clamp-2">{text}</span>
                      <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </button>
                  )
                })}
              </div>
            )}

            {/* Campo de texto */}
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) handleFileUpload(file)
                }}
              />
              {user?.rolNombre === "ADMIN" && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Adjuntar Excel de productos"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading || uploading || Boolean(activeImportId)}
                  className="h-10 w-10 shrink-0 rounded-xl"
                >
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                </Button>
              )}
              <Input
                aria-label="Consulta al asistente"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={activeImportId ? "Completa datos: Fila 3: categoría=…" : scope.placeholder}
                className="flex-1 bg-muted/40 border-border text-sm py-5 rounded-xl placeholder:text-muted-foreground/60"
                disabled={loading || uploading || role === "UNKNOWN"}
                maxLength={2500}
              />
              <Button
                aria-label="Enviar consulta"
                onClick={() => handleSend()}
                disabled={loading || uploading || role === "UNKNOWN" || !input.trim()}
                className="bg-primary hover:bg-primary/90 text-primary-foreground py-5 px-4 sm:px-5 rounded-xl shadow-none transition-transform active:scale-95 shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>

            {/* Disclaimer */}
            <p className="text-center text-[10px] text-muted-foreground/50">
              {preview ? "Demostración con los permisos del rol seleccionado" : "Consultas auditadas y limitadas por rol · No sustituye la consulta con un farmacéutico o médico"}
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
