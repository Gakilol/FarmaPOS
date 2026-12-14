"use client"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"

export default function AccesoPage() {
  const router = useRouter()
  const [mode, setMode] = useState<"login" | "register" | "code">("login")
  const [cedula, setCedula] = useState("")
  const [nombre, setNombre] = useState("")
  const [correo, setCorreo] = useState("")
  const [password, setPassword] = useState("")
  const [consentimiento, setConsentimiento] = useState(false)
  const [challengeId, setChallengeId] = useState("")
  const [codigo, setCodigo] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function changeMode(next: typeof mode) {
    setMode(next); setError(""); setChallengeId(""); setCodigo(""); setPassword("")
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError("")
    try {
      const action = mode === "code" ? (challengeId ? "verify" : "request") : mode
      const body = action === "verify" ? { challengeId, codigo, password } : { cedula, nombre, correo, password, consentimiento }
      const response = await fetch(`/api/gateway/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No se pudo completar el acceso")
      if (action === "request") {
        if (!data.challengeId) throw new Error("Espera unos minutos antes de solicitar otro código")
        setChallengeId(data.challengeId)
        return
      }
      const next = new URLSearchParams(window.location.search).get("next") || ""
      const destination = next === "checkout" ? "/confirmar" : /^\/producto\/\d+$/.test(next) ? next : "/cuenta"
      router.push(destination)
      router.refresh()
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar el acceso") }
    finally { setBusy(false) }
  }

  return <div className="shell page">
    <p className="eyebrow">Mi cuenta</p>
    <h1>{mode === "register" ? "Crea tu cuenta" : "Entra a tu cuenta"}</h1>
    <p className="lead">Guarda tus pedidos y consulta tus compras. También puedes comprar sin cuenta.</p>
    <div className="tabs" aria-label="Opciones de acceso">
      <button type="button" aria-pressed={mode === "login"} className={mode === "login" ? "active" : ""} disabled={busy} onClick={() => changeMode("login")}>Entrar</button>
      <button type="button" aria-pressed={mode === "register"} className={mode === "register" ? "active" : ""} disabled={busy} onClick={() => changeMode("register")}>Crear cuenta</button>
    </div>
    <div className="panel">
      <h2>{challengeId ? "Escribe el código" : mode === "code" ? "Recibe un código por correo" : mode === "register" ? "Tus datos" : "Correo y contraseña"}</h2>
      {error && <div className="notice error" role="alert">{error}</div>}
      <form onSubmit={e => void submit(e)}>
        {!challengeId && <>
          {mode !== "login" && <>
            <label className="field">Nombre completo<input required minLength={2} maxLength={120} autoComplete="name" value={nombre} onChange={e => setNombre(e.target.value)} /></label>
            <label className="field">Número de cédula<input required minLength={8} maxLength={24} value={cedula} onChange={e => setCedula(e.target.value)} placeholder="000-000000-0000A" /></label>
          </>}
          <label className="field">Correo electrónico<input required type="email" maxLength={254} autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="tunombre@example.com" /></label>
          {mode !== "code" && <label className="field">Contraseña<input required type="password" minLength={mode === "register" ? 8 : 1} maxLength={72} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} />{mode === "register" && <small className="muted">Al menos 8 caracteres.</small>}</label>}
          {mode !== "login" && <label className="check"><input type="checkbox" required checked={consentimiento} onChange={e => setConsentimiento(e.target.checked)} /><span>Autorizo el uso de mis datos para gestionar mi cuenta, pedidos y compras de farmacia. Las compras presenciales se vinculan después de verificar mi identidad.</span></label>}
        </>}
        {challengeId && <>
          <p className="muted">Enviamos el código a {correo}. Vence en 10 minutos.</p>
          <label className="field">Código de 6 dígitos<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="000000" /></label>
          <label className="field">Crear o cambiar contraseña (opcional)<input type="password" minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /><small className="muted">Así podrás entrar sin pedir un código la próxima vez.</small></label>
        </>}
        <button className="button full" disabled={busy}>{busy ? "Procesando…" : challengeId ? "Verificar y entrar" : mode === "register" ? "Crear mi cuenta" : mode === "code" ? "Enviar código" : "Entrar a mi cuenta"}</button>
      </form>
      <div className="access-options">
        {mode !== "code" ? <button type="button" className="text-button" disabled={busy} onClick={() => changeMode("code")}>Entrar con código / olvidé mi contraseña</button> : <button type="button" className="text-button" disabled={busy} onClick={() => changeMode("login")}>Volver al acceso con contraseña</button>}
        {challengeId && <button type="button" className="text-button" disabled={busy} onClick={() => { setChallengeId(""); setCodigo(""); setError("") }}>Cambiar datos o pedir otro código</button>}
      </div>
    </div>
    <p className="lead"><Link href="/#pedido" className="text-button">Continuar comprando sin cuenta</Link></p>
  </div>
}
