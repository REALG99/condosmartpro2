"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Unita = { id: string; interno: string; proprietario: string; millesimi: number; condominio_id: string }
type Condominio = { id: string; nome: string; indirizzo: string; unita: Unita[] }
type QuotaRiparto = { unitaId: string; interno: string; proprietario: string; millesimi: number; quota: number }
type Ripartizione = {
  id: string
  condominioId: string
  condominioNome: string
  tipo: "ordinaria" | "straordinaria"
  descrizione: string
  importoTotale: number
  data: string
  quote: QuotaRiparto[]
}

export default function RipartizioniPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [condomini, setCondomini] = useState<Condominio[]>([])
  const [ripartizioni, setRipartizioni] = useState<Ripartizione[]>([])

  const [selectedCondominioId, setSelectedCondominioId] = useState("")
  const [tipo, setTipo] = useState<"ordinaria" | "straordinaria">("ordinaria")
  const [descrizione, setDescrizione] = useState("")
  const [importoTotale, setImportoTotale] = useState<number | "">("")

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editData, setEditData] = useState({ tipo: "ordinaria" as "ordinaria" | "straordinaria", descrizione: "", importoTotale: 0 })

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

      const [{ data: condominiRows }, { data: unitaRows }, { data: ripRows }] = await Promise.all([
        supabase.from("condomini").select("id,nome,indirizzo").eq("user_id", userId),
        supabase.from("unita").select("id,interno,proprietario,millesimi,condominio_id").eq("user_id", userId),
        supabase.from("ripartizioni").select("id,condominio_id,condominio_nome,tipo,descrizione,importo_totale,data,quote").eq("user_id", userId).order("created_at", { ascending: false }),
      ])

      const unita = (unitaRows || []) as Unita[]
      const condos = ((condominiRows || []) as Array<{ id: string; nome: string; indirizzo: string }>).map((c) => ({ ...c, unita: unita.filter((u) => u.condominio_id === c.id) }))
      setCondomini(condos)

      const mapped: Ripartizione[] = ((ripRows || []) as Array<Record<string, unknown>>).map((r) => ({
        id: String(r.id),
        condominioId: String(r.condominio_id),
        condominioNome: String(r.condominio_nome || ""),
        tipo: r.tipo as "ordinaria" | "straordinaria",
        descrizione: String(r.descrizione || ""),
        importoTotale: Number(r.importo_totale || 0),
        data: String(r.data || ""),
        quote: ((r.quote as QuotaRiparto[]) || []),
      }))
      setRipartizioni(mapped)
    }
    loadData()
  }, [userId])

  const condominioSelezionato = useMemo(() => condomini.find((c) => c.id === selectedCondominioId), [condomini, selectedCondominioId])
  const totaleMillesimi = useMemo(() => condominioSelezionato?.unita.reduce((acc, u) => acc + Number(u.millesimi || 0), 0) || 0, [condominioSelezionato])

  const calcolaQuote = (unita: Unita[], totaleSpesa: number): QuotaRiparto[] => {
    const totale = unita.reduce((acc, u) => acc + Number(u.millesimi || 0), 0)
    if (totale <= 0) return []
    return unita.map((u) => ({ unitaId: u.id, interno: u.interno, proprietario: u.proprietario, millesimi: u.millesimi, quota: Number(((totaleSpesa * Number(u.millesimi || 0)) / totale).toFixed(2)) }))
  }

  const aggiungiRipartizione = async () => {
    if (!condominioSelezionato) {
      window.alert("Seleziona un condominio.")
      return
    }
    if (!descrizione.trim() || importoTotale === "") {
      window.alert("Inserisci descrizione e importo totale.")
      return
    }
    if (condominioSelezionato.unita.length === 0 || totaleMillesimi <= 0) {
      window.alert("Il condominio non ha unità valide con millesimi per calcolare il riparto.")
      return
    }
    if (!userId) return

    const quote = calcolaQuote(condominioSelezionato.unita, Number(importoTotale))
    const payload = {
      condominio_id: condominioSelezionato.id,
      condominio_nome: condominioSelezionato.nome,
      tipo,
      descrizione: descrizione.trim(),
      importo_totale: Number(importoTotale),
      data: new Date().toISOString().slice(0, 10),
      quote,
      user_id: userId,
    }

    const { data, error } = await supabase.from("ripartizioni").insert(payload).select("id,condominio_id,condominio_nome,tipo,descrizione,importo_totale,data,quote").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante il salvataggio.")
      return
    }

    const nuova: Ripartizione = {
      id: data.id,
      condominioId: data.condominio_id,
      condominioNome: data.condominio_nome,
      tipo: data.tipo,
      descrizione: data.descrizione,
      importoTotale: data.importo_totale,
      data: data.data,
      quote: (data.quote || []) as QuotaRiparto[],
    }

    setRipartizioni((prev) => [nuova, ...prev])
    setDescrizione("")
    setImportoTotale("")
  }

  const salvaModifica = async (id: string) => {
    const target = ripartizioni.find((r) => r.id === id)
    if (!target) return

    const condo = condomini.find((c) => c.id === target.condominioId)
    if (!condo || condo.unita.length === 0) {
      window.alert("Condominio non valido per ricalcolare la ripartizione.")
      return
    }
    if (!userId) return

    const payload = {
      tipo: editData.tipo,
      descrizione: editData.descrizione.trim(),
      importo_totale: Number(editData.importoTotale),
      quote: calcolaQuote(condo.unita, Number(editData.importoTotale)),
    }

    const { data, error } = await supabase.from("ripartizioni").update(payload).eq("id", id).eq("user_id", userId).select("id,condominio_id,condominio_nome,tipo,descrizione,importo_totale,data,quote").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante la modifica.")
      return
    }

    const updated: Ripartizione = {
      id: data.id,
      condominioId: data.condominio_id,
      condominioNome: data.condominio_nome,
      tipo: data.tipo,
      descrizione: data.descrizione,
      importoTotale: data.importo_totale,
      data: data.data,
      quote: (data.quote || []) as QuotaRiparto[],
    }

    setRipartizioni((prev) => prev.map((r) => (r.id === id ? updated : r)))
    setEditingId(null)
  }

  const cancellaRipartizione = async (id: string) => {
    if (!window.confirm("Confermi eliminazione ripartizione?")) return
    if (!userId) return

    const { error } = await supabase.from("ripartizioni").delete().eq("id", id).eq("user_id", userId)
    if (error) {
      window.alert(error?.message || "Errore durante la cancellazione.")
      return
    }

    setRipartizioni((prev) => prev.filter((r) => r.id !== id))
  }

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button onClick={() => router.push("/dashboard")} style={{ background: "#1d4ed8", color: "white", border: "none", padding: "10px 14px", borderRadius: 10, marginBottom: 20, cursor: "pointer", fontWeight: 700 }}>
        ← Dashboard
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Ripartizioni</h1>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        <select value={selectedCondominioId} onChange={(e) => setSelectedCondominioId(e.target.value)}>
          <option value="">Seleziona condominio</option>
          {condomini.map((c) => (<option key={c.id} value={c.id}>{c.nome} - {c.indirizzo}</option>))}
        </select>

        <select value={tipo} onChange={(e) => setTipo(e.target.value as "ordinaria" | "straordinaria")}>
          <option value="ordinaria">Spesa ordinaria</option>
          <option value="straordinaria">Spesa straordinaria</option>
        </select>

        <input placeholder={tipo === "straordinaria" ? "Lavoro straordinario (es. rifacimento facciata)" : "Aumento spese ordinarie / descrizione"} value={descrizione} onChange={(e) => setDescrizione(e.target.value)} />
        <input type="number" placeholder="Importo totale €" value={importoTotale} onChange={(e) => setImportoTotale(e.target.value === "" ? "" : Number(e.target.value))} />

        <button onClick={aggiungiRipartizione} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>
          Calcola e salva ripartizione
        </button>
      </div>

      {ripartizioni.length === 0 && <p style={{ color: "#475569" }}>Nessuna ripartizione salvata.</p>}

      {ripartizioni.map((r) => (
        <div key={r.id} style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 14 }}>
          {editingId === r.id ? (
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
              <select value={editData.tipo} onChange={(e) => setEditData({ ...editData, tipo: e.target.value as "ordinaria" | "straordinaria" })}>
                <option value="ordinaria">Spesa ordinaria</option>
                <option value="straordinaria">Spesa straordinaria</option>
              </select>
              <input value={editData.descrizione} onChange={(e) => setEditData({ ...editData, descrizione: e.target.value })} />
              <input type="number" value={editData.importoTotale} onChange={(e) => setEditData({ ...editData, importoTotale: Number(e.target.value) })} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => salvaModifica(r.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                <button onClick={() => setEditingId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
              </div>
            </div>
          ) : (
            <>
              <p style={{ margin: 0 }}><strong>{r.condominioNome}</strong> — {r.tipo === "ordinaria" ? "Ordinaria" : "Straordinaria"}</p>
              <p style={{ margin: "6px 0" }}><strong>Descrizione:</strong> {r.descrizione}</p>
              <p style={{ margin: "6px 0" }}><strong>Importo totale:</strong> € {r.importoTotale}</p>

              <div style={{ marginTop: 10, background: "#f8fafc", borderRadius: 10, padding: 10 }}>
                <strong>Riparto per millesimi</strong>
                {r.quote.map((q) => (
                  <p key={q.unitaId} style={{ margin: "6px 0" }}>Interno {q.interno} — {q.proprietario} ({q.millesimi} millesimi): <strong>€ {q.quota}</strong></p>
                ))}
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button onClick={() => { setEditingId(r.id); setEditData({ tipo: r.tipo, descrizione: r.descrizione, importoTotale: r.importoTotale }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Modifica</button>
                <button onClick={() => cancellaRipartizione(r.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
