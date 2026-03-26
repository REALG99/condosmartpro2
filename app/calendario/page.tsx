"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Evento = {
  id: string
  titolo: string
  data: string
  ora: string
  luogo: string
  note: string
}

export default function CalendarioPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [eventi, setEventi] = useState<Evento[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)

  const [form, setForm] = useState({ titolo: "", data: "", ora: "", luogo: "", note: "" })
  const [editData, setEditData] = useState({ titolo: "", data: "", ora: "", luogo: "", note: "" })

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
    const loadEventi = async () => {
      if (!userId) return
      const { data } = await supabase
        .from("calendario_eventi")
        .select("id,titolo,data,ora,luogo,note")
        .eq("user_id", userId)
        .order("data", { ascending: true })

      setEventi((data || []) as Evento[])
    }

    loadEventi()
  }, [userId])

  const aggiungiEvento = async () => {
    if (!form.titolo.trim() || !form.data) {
      window.alert("Inserisci almeno titolo e data.")
      return
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    console.log("USER:", user)

    if (!user) {
      window.alert("utente non autenticato")
      return
    }

    const payload = {
      titolo: form.titolo.trim(),
      data: form.data,
      ora: form.ora,
      luogo: form.luogo.trim(),
      note: form.note.trim(),
      user_id: user.id,
    }

    const { data, error } = await supabase
      .from("calendario_eventi")
      .insert(payload)
      .select("id,titolo,data,ora,luogo,note")
      .single()

    if (error || !data) {
      window.alert(error?.message || "Errore durante il salvataggio.")
      return
    }

    setEventi((prev) => [...prev, data as Evento])
    setForm({ titolo: "", data: "", ora: "", luogo: "", note: "" })
  }

  const salvaModifica = async (id: string) => {
    if (!userId) return

    const payload = {
      titolo: editData.titolo.trim(),
      data: editData.data,
      ora: editData.ora,
      luogo: editData.luogo.trim(),
      note: editData.note.trim(),
    }

    const { data, error } = await supabase
      .from("calendario_eventi")
      .update(payload)
      .eq("id", id)
      .eq("user_id", userId)
      .select("id,titolo,data,ora,luogo,note")
      .single()

    if (error || !data) {
      window.alert(error?.message || "Errore durante la modifica.")
      return
    }

    setEventi((prev) => prev.map((e) => (e.id === id ? (data as Evento) : e)))
    setEditingId(null)
  }

  const cancellaEvento = async (id: string) => {
    if (!window.confirm("Confermi cancellazione appuntamento?")) return
    if (!userId) return

    const { error } = await supabase
      .from("calendario_eventi")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)

    if (error) {
      window.alert(error?.message || "Errore durante la cancellazione.")
      return
    }

    setEventi((prev) => prev.filter((e) => e.id !== id))
  }

  const eventiOrdinati = useMemo(
    () => [...eventi].sort((a, b) => `${a.data} ${a.ora}`.localeCompare(`${b.data} ${b.ora}`)),
    [eventi],
  )

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button onClick={() => router.push("/dashboard")} style={{ background: "#1d4ed8", color: "white", border: "none", padding: "10px 14px", borderRadius: 10, marginBottom: 20, cursor: "pointer", fontWeight: 700 }}>
        ← Dashboard
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Calendario</h1>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
        <input placeholder="Titolo appuntamento" value={form.titolo} onChange={(e) => setForm({ ...form, titolo: e.target.value })} />
        <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
        <input type="time" value={form.ora} onChange={(e) => setForm({ ...form, ora: e.target.value })} />
        <input placeholder="Luogo" value={form.luogo} onChange={(e) => setForm({ ...form, luogo: e.target.value })} />
        <input placeholder="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />

        <button onClick={aggiungiEvento} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 10, padding: "10px 14px", fontWeight: 700, cursor: "pointer" }}>
          Aggiungi appuntamento
        </button>
      </div>

      {eventiOrdinati.length === 0 && <p style={{ color: "#475569" }}>Nessun appuntamento registrato.</p>}

      {eventiOrdinati.map((e) => (
        <div key={e.id} style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 12 }}>
          {editingId === e.id ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
              <input value={editData.titolo} onChange={(x) => setEditData({ ...editData, titolo: x.target.value })} />
              <input type="date" value={editData.data} onChange={(x) => setEditData({ ...editData, data: x.target.value })} />
              <input type="time" value={editData.ora} onChange={(x) => setEditData({ ...editData, ora: x.target.value })} />
              <input value={editData.luogo} onChange={(x) => setEditData({ ...editData, luogo: x.target.value })} />
              <input value={editData.note} onChange={(x) => setEditData({ ...editData, note: x.target.value })} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => salvaModifica(e.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                <button onClick={() => setEditingId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
              </div>
            </div>
          ) : (
            <>
              <p style={{ margin: "4px 0" }}><strong>{e.titolo}</strong></p>
              <p style={{ margin: "4px 0" }}>Data: {e.data} {e.ora ? `• ${e.ora}` : ""}</p>
              <p style={{ margin: "4px 0" }}>{e.luogo || ""} {e.note ? `• ${e.note}` : ""}</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => { setEditingId(e.id); setEditData({ titolo: e.titolo, data: e.data, ora: e.ora, luogo: e.luogo, note: e.note }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>
                  Modifica
                </button>
                <button onClick={() => cancellaEvento(e.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
