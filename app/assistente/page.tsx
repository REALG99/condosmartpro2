"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Canale = "email" | "whatsapp"
type Urgenza = "alta" | "media" | "bassa"

type MessaggioRicevuto = {
  id: string
  canale: Canale
  provenienza: string
  mittente: string
  oggetto: string
  testo: string
  data: string
}

type MessaggioInbox = MessaggioRicevuto & {
  urgenza: Urgenza
  rispostaAutomatica: string
}

type ConfigCanali = { emailAdmin: string; whatsappAdmin: string }
type TemplateRisposte = { alta: string; media: string; bassa: string }

const defaultTemplates: TemplateRisposte = {
  alta: "Ciao {mittente}, abbiamo preso in carico con priorità ALTA la tua segnalazione: {oggetto}. Ti aggiorniamo immediatamente.",
  media: "Ciao {mittente}, grazie per il messaggio su '{oggetto}'. La richiesta è in gestione e riceverai aggiornamento in giornata.",
  bassa: "Ciao {mittente}, abbiamo ricevuto la tua comunicazione '{oggetto}'. Ti risponderemo appena possibile.",
}

const valutaUrgenza = (testo: string): Urgenza => {
  const t = testo.toLowerCase()
  if (/(urgente|perdita|allagamento|incendio|bloccato|ascensore fermo|guasto grave|pronto intervento)/.test(t)) return "alta"
  if (/(sollecito|scadenza|preventivo|mancato|pagamento|entro domani)/.test(t)) return "media"
  return "bassa"
}

const applicaTemplate = (template: string, msg: MessaggioRicevuto) =>
  template.replaceAll("{mittente}", msg.mittente).replaceAll("{oggetto}", msg.oggetto).replaceAll("{canale}", msg.canale)

export default function AssistenteComunicazioniPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  const [config, setConfig] = useState<ConfigCanali>({ emailAdmin: "", whatsappAdmin: "" })
  const [templates, setTemplates] = useState<TemplateRisposte>(defaultTemplates)
  const [messaggi, setMessaggi] = useState<MessaggioInbox[]>([])
  const [filtroUrgenza, setFiltroUrgenza] = useState<Urgenza | "tutte">("tutte")

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editData, setEditData] = useState({ oggetto: "", testo: "" })

  useEffect(() => {
    const checkRole = async () => {
      const { data } = await supabase.auth.getUser()
      if (!data.user) {
        router.push("/")
        return
      }

      const role = await getUserRole()
      if (role === "condomino") {
        router.push("/area-condomino")
        return
      }

      setUserId(data.user.id)
      setIsAdmin(true)
      setMounted(true)
    }

    checkRole()
  }, [router])

  useEffect(() => {
    const loadData = async () => {
      if (!userId) return

      const [{ data: configData }, { data: templateData }, { data: inboxData }] = await Promise.all([
        supabase.from("assistente_config").select("email_admin,whatsapp_admin").eq("user_id", userId).maybeSingle(),
        supabase.from("assistente_templates").select("alta,media,bassa").eq("user_id", userId).maybeSingle(),
        supabase.from("assistente_inbox").select("id,canale,provenienza,mittente,oggetto,testo,data,urgenza,risposta_automatica").eq("user_id", userId).order("created_at", { ascending: false }),
      ])

      if (configData) {
        setConfig({
          emailAdmin: (configData as { email_admin?: string }).email_admin || "",
          whatsappAdmin: (configData as { whatsapp_admin?: string }).whatsapp_admin || "",
        })
      }

      if (templateData) {
        setTemplates({
          alta: (templateData as { alta?: string }).alta || defaultTemplates.alta,
          media: (templateData as { media?: string }).media || defaultTemplates.media,
          bassa: (templateData as { bassa?: string }).bassa || defaultTemplates.bassa,
        })
      }

      const mapped: MessaggioInbox[] = ((inboxData || []) as Array<Record<string, string>>).map((m) => ({
        id: m.id,
        canale: m.canale as Canale,
        provenienza: m.provenienza,
        mittente: m.mittente,
        oggetto: m.oggetto,
        testo: m.testo,
        data: m.data,
        urgenza: m.urgenza as Urgenza,
        rispostaAutomatica: m.risposta_automatica,
      }))

      setMessaggi(mapped)
    }

    loadData()
  }, [userId])

  const salvaConfig = async () => {
    if (!config.emailAdmin.trim() && !config.whatsappAdmin.trim()) {
      window.alert("Inserisci almeno email o numero WhatsApp per attivare la ricezione.")
      return
    }
    if (!userId) return

    const { error } = await supabase.from("assistente_config").upsert({ user_id: userId, email_admin: config.emailAdmin.trim(), whatsapp_admin: config.whatsappAdmin.trim() })
    if (error) {
      window.alert(error.message)
      return
    }

    window.alert("Configurazione canali salvata.")
  }

  const salvaTemplates = async () => {
    if (!userId) return

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      window.alert("utente non autenticato")
      return
    }

    const { error } = await supabase.from("assistente_templates").insert({
      alta: templates.alta,
      media: templates.media,
      bassa: templates.bassa,
      user_id: user.id,
    })
    if (error) {
      window.alert(error.message)
      return
    }

    const aggiornati = messaggi.map((m) => ({ ...m, rispostaAutomatica: applicaTemplate(templates[m.urgenza], m) }))
    setMessaggi(aggiornati)

    const updates = aggiornati.map((m) =>
      supabase.from("assistente_inbox").update({ risposta_automatica: m.rispostaAutomatica }).eq("id", m.id).eq("user_id", userId),
    )
    await Promise.all(updates)

    window.alert("Template chatbot aggiornati.")
  }

  const sincronizzaMessaggiDemo = async () => {
    if (!config.emailAdmin.trim() && !config.whatsappAdmin.trim()) {
      window.alert("Configura prima almeno un canale (email o WhatsApp).")
      return
    }
    if (!userId) return

    const incoming: MessaggioRicevuto[] = []

    if (config.emailAdmin.trim()) {
      incoming.push({ id: `in-${Date.now()}-1`, canale: "email", provenienza: "sig.ra.rossi@email.it", mittente: "Sig.ra Rossi", oggetto: "Perdita acqua box", testo: "Buongiorno, c'è una perdita importante nel box, urgente.", data: new Date().toLocaleString("it-IT") })
    }

    if (config.whatsappAdmin.trim()) {
      incoming.push({ id: `in-${Date.now()}-2`, canale: "whatsapp", provenienza: "+39 333 1234567", mittente: "Sig. Verdi", oggetto: "Sollecito pulizia scale", testo: "Buongiorno, segnalo che la pulizia scale non è stata fatta questa settimana.", data: new Date().toLocaleString("it-IT") })
    }

    const elaborati: MessaggioInbox[] = incoming.map((m) => {
      const urgenza = valutaUrgenza(`${m.oggetto} ${m.testo}`)
      return { ...m, urgenza, rispostaAutomatica: applicaTemplate(templates[urgenza], m) }
    })

    const payload = elaborati.map((m) => ({
      id: m.id,
      user_id: userId,
      canale: m.canale,
      provenienza: m.provenienza,
      mittente: m.mittente,
      oggetto: m.oggetto,
      testo: m.testo,
      data: m.data,
      urgenza: m.urgenza,
      risposta_automatica: m.rispostaAutomatica,
    }))

    const { error } = await supabase.from("assistente_inbox").insert(payload)
    if (error) {
      window.alert(error.message)
      return
    }

    setMessaggi((prev) => [...elaborati, ...prev])
  }

  const salvaModificaMessaggio = async (id: string) => {
    if (!userId) return

    const updated = messaggi.map((m) => {
      if (m.id !== id) return m
      const urgenza = valutaUrgenza(`${editData.oggetto} ${editData.testo}`)
      const base: MessaggioRicevuto = { ...m, oggetto: editData.oggetto, testo: editData.testo }
      return { ...base, urgenza, rispostaAutomatica: applicaTemplate(templates[urgenza], base) }
    })

    const target = updated.find((m) => m.id === id)
    if (!target) return

    const { error } = await supabase
      .from("assistente_inbox")
      .update({ oggetto: target.oggetto, testo: target.testo, urgenza: target.urgenza, risposta_automatica: target.rispostaAutomatica })
      .eq("id", id)
      .eq("user_id", userId)

    if (error) {
      window.alert(error.message)
      return
    }

    setMessaggi(updated)
    setEditingId(null)
  }

  const cancellaMessaggio = async (id: string) => {
    if (!window.confirm("Confermi cancellazione messaggio ricevuto?")) return
    if (!userId) return

    const { error } = await supabase.from("assistente_inbox").delete().eq("id", id).eq("user_id", userId)
    if (error) {
      window.alert(error.message)
      return
    }

    setMessaggi((prev) => prev.filter((m) => m.id !== id))
  }

  const filtrati = useMemo(() => (filtroUrgenza === "tutte" ? messaggi : messaggi.filter((m) => m.urgenza === filtroUrgenza)), [messaggi, filtroUrgenza])

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button onClick={() => router.push("/dashboard")} style={{ background: "#1d4ed8", color: "white", border: "none", padding: "10px 14px", borderRadius: 10, marginBottom: 20, cursor: "pointer", fontWeight: 700 }}>
        ← Dashboard
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Assistente Comunicazioni</h1>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>Collegamento canali ricezione</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
          <input placeholder="Email amministratore (es. amministrazione@dominio.it)" value={config.emailAdmin} onChange={(e) => setConfig({ ...config, emailAdmin: e.target.value })} />
          <input placeholder="Numero WhatsApp amministratore (es. +39...)" value={config.whatsappAdmin} onChange={(e) => setConfig({ ...config, whatsappAdmin: e.target.value })} />
          <button onClick={salvaConfig} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Salva collegamenti</button>
          <button onClick={sincronizzaMessaggiDemo} style={{ background: "#7c3aed", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Sincronizza messaggi ricevuti</button>
        </div>
      </div>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>Template chatbot automatico</h3>
        <div style={{ display: "grid", gap: 8 }}>
          <textarea rows={3} value={templates.alta} onChange={(e) => setTemplates({ ...templates, alta: e.target.value })} />
          <textarea rows={3} value={templates.media} onChange={(e) => setTemplates({ ...templates, media: e.target.value })} />
          <textarea rows={3} value={templates.bassa} onChange={(e) => setTemplates({ ...templates, bassa: e.target.value })} />
          <button onClick={salvaTemplates} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Salva messaggi automatici</button>
        </div>
      </div>

      <div style={{ marginBottom: 10, display: "flex", gap: 8 }}>
        <strong>Filtro urgenza:</strong>
        <select value={filtroUrgenza} onChange={(e) => setFiltroUrgenza(e.target.value as Urgenza | "tutte")}>
          <option value="tutte">Tutte</option>
          <option value="alta">Alta</option>
          <option value="media">Media</option>
          <option value="bassa">Bassa</option>
        </select>
      </div>

      {filtrati.length === 0 && <p style={{ color: "#475569" }}>Nessun messaggio ricevuto.</p>}

      {filtrati.map((m) => (
        <div key={m.id} style={{ background: "white", borderRadius: 14, padding: 14, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 10 }}>
          {editingId === m.id ? (
            <div style={{ display: "grid", gap: 8 }}>
              <input value={editData.oggetto} onChange={(e) => setEditData({ ...editData, oggetto: e.target.value })} />
              <textarea rows={4} value={editData.testo} onChange={(e) => setEditData({ ...editData, testo: e.target.value })} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => salvaModificaMessaggio(m.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                <button onClick={() => setEditingId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
              </div>
            </div>
          ) : (
            <>
              <p style={{ margin: "4px 0" }}>
                <strong>{m.oggetto}</strong>{" "}
                <span style={{ color: m.urgenza === "alta" ? "#dc2626" : m.urgenza === "media" ? "#b45309" : "#16a34a" }}>
                  ({m.urgenza.toUpperCase()})
                </span>
              </p>
              <p style={{ margin: "4px 0" }}>{m.canale.toUpperCase()} • {m.mittente} • {m.provenienza}</p>
              <p style={{ margin: "4px 0" }}>{m.testo}</p>
              <p style={{ margin: "4px 0", color: "#64748b" }}>{m.data}</p>

              <div style={{ background: "#f8fafc", borderRadius: 10, padding: 10, margin: "8px 0" }}>
                <strong>Risposta automatica inviata dal chatbot</strong>
                <p style={{ margin: "8px 0", whiteSpace: "pre-wrap" }}>{m.rispostaAutomatica}</p>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button onClick={() => { setEditingId(m.id); setEditData({ oggetto: m.oggetto, testo: m.testo }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Modifica</button>
                <button onClick={() => cancellaMessaggio(m.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
