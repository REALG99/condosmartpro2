"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Comunicazione = {
  id: string
  titolo: string
  destinatario: string
  testo: string
  data: string
}

const escapePdfText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")

const generaPdfBlob = (titolo: string, destinatario: string, testo: string) => {
  const lines = [
    `Comunicazione: ${titolo}`,
    `Destinatario: ${destinatario || "-"}`,
    `Data: ${new Date().toLocaleDateString("it-IT")}`,
    "",
    ...testo.split("\n"),
  ]

  let content = "BT\n/F1 12 Tf\n50 780 Td\n"
  lines.forEach((line, idx) => {
    const safe = escapePdfText(line)
    content += `(${safe}) Tj\n`
    if (idx < lines.length - 1) content += "T*\n"
  })
  content += "ET"

  const obj1 = "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
  const obj2 = "2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n"
  const obj3 = "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n"
  const obj4 = "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
  const obj5 = `5 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj\n`

  const pdfParts = ["%PDF-1.4\n", obj1, obj2, obj3, obj4, obj5]
  let offset = 0
  const offsets: number[] = [0]
  pdfParts.forEach((part) => {
    offsets.push(offset)
    offset += part.length
  })

  const xrefStart = offset
  let xref = "xref\n0 6\n0000000000 65535 f \n"
  for (let i = 1; i <= 5; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  }

  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  const finalPdf = pdfParts.join("") + xref + trailer

  return new Blob([finalPdf], { type: "application/pdf" })
}

export default function ComunicazioniPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [comunicazioni, setComunicazioni] = useState<Comunicazione[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)

  const [form, setForm] = useState({ titolo: "", destinatario: "", testo: "" })
  const [editData, setEditData] = useState({ titolo: "", destinatario: "", testo: "" })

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
    const loadDocumenti = async () => {
      if (!userId) return

      const { data, error } = await supabase
        .from("documenti")
        .select("id,titolo,destinatario,testo,data")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })

      if (error) {
        setComunicazioni([])
        return
      }

      const mapped: Comunicazione[] = (data || []).map((d) => ({
        id: d.id,
        titolo: d.titolo || "",
        destinatario: d.destinatario || "",
        testo: d.testo || "",
        data: d.data || new Date().toLocaleDateString("it-IT"),
      }))

      setComunicazioni(mapped)
    }

    loadDocumenti()
  }, [userId])

  const creaComunicazione = async () => {
    if (!form.titolo.trim() || !form.testo.trim()) {
      window.alert("Inserisci almeno titolo e testo.")
      return
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      window.alert("Utente non autenticato.")
      return
    }

    const payload = {
      titolo: form.titolo.trim(),
      destinatario: form.destinatario.trim(),
      testo: form.testo.trim(),
      data: new Date().toISOString().slice(0, 10),
      user_id: user.id,
    }

    const { data, error } = await supabase
      .from("documenti")
      .insert(payload)
      .select("id,titolo,destinatario,testo,data")
      .single()

    if (error) {
      console.log(error)
      window.alert(error.message)
      return
    }

    const nuova: Comunicazione = {
      id: data.id,
      titolo: data.titolo || "",
      destinatario: data.destinatario || "",
      testo: data.testo || "",
      data: data.data || payload.data,
    }

    setComunicazioni((prev) => [nuova, ...prev])
    setForm({ titolo: "", destinatario: "", testo: "" })
  }

  const salvaModifica = async (id: string) => {
    if (!userId) return

    const { error } = await supabase
      .from("documenti")
      .update({
        titolo: editData.titolo.trim(),
        destinatario: editData.destinatario.trim(),
        testo: editData.testo.trim(),
      })
      .eq("id", id)
      .eq("user_id", userId)

    if (error) {
      window.alert("Errore durante la modifica.")
      return
    }

    const updated = comunicazioni.map((c) =>
      c.id === id
        ? {
            ...c,
            titolo: editData.titolo.trim(),
            destinatario: editData.destinatario.trim(),
            testo: editData.testo.trim(),
          }
        : c,
    )

    setComunicazioni(updated)
    setEditingId(null)
  }

  const cancellaComunicazione = async (id: string) => {
    if (!userId) return
    if (!window.confirm("Confermi cancellazione comunicazione?")) return

    const { error } = await supabase
      .from("documenti")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)

    if (error) {
      window.alert("Errore durante la cancellazione.")
      return
    }

    setComunicazioni(comunicazioni.filter((c) => c.id !== id))
  }

  const scaricaPdf = (c: Comunicazione) => {
    const blob = generaPdfBlob(c.titolo, c.destinatario, c.testo)
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${c.titolo.replace(/\s+/g, "_") || "comunicazione"}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button
        onClick={() => router.push("/dashboard")}
        style={{
          background: "#1d4ed8",
          color: "white",
          border: "none",
          padding: "10px 14px",
          borderRadius: 10,
          marginBottom: 20,
          cursor: "pointer",
          fontWeight: 700,
        }}
      >
        ← Dashboard
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Comunicazioni</h1>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 20, display: "grid", gap: 8 }}>
        <input placeholder="Titolo comunicazione" value={form.titolo} onChange={(e) => setForm({ ...form, titolo: e.target.value })} />
        <input placeholder="Destinatario" value={form.destinatario} onChange={(e) => setForm({ ...form, destinatario: e.target.value })} />
        <textarea placeholder="Testo da convertire in PDF" value={form.testo} onChange={(e) => setForm({ ...form, testo: e.target.value })} rows={8} style={{ resize: "vertical" }} />
        <button onClick={creaComunicazione} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Salva comunicazione</button>
      </div>

      {comunicazioni.length === 0 && <p style={{ color: "#475569" }}>Nessuna comunicazione salvata.</p>}

      {comunicazioni.map((c) => (
        <div key={c.id} style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 12 }}>
          {editingId === c.id ? (
            <div style={{ display: "grid", gap: 8 }}>
              <input value={editData.titolo} onChange={(e) => setEditData({ ...editData, titolo: e.target.value })} />
              <input value={editData.destinatario} onChange={(e) => setEditData({ ...editData, destinatario: e.target.value })} />
              <textarea value={editData.testo} onChange={(e) => setEditData({ ...editData, testo: e.target.value })} rows={8} style={{ resize: "vertical" }} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => salvaModifica(c.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                <button onClick={() => setEditingId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
              </div>
            </div>
          ) : (
            <>
              <p style={{ margin: "4px 0" }}><strong>{c.titolo}</strong></p>
              <p style={{ margin: "4px 0" }}>Destinatario: {c.destinatario || "-"} • Data: {c.data}</p>
              <p style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{c.testo}</p>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button onClick={() => { setEditingId(c.id); setEditData({ titolo: c.titolo, destinatario: c.destinatario, testo: c.testo }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Modifica</button>
                <button onClick={() => cancellaComunicazione(c.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
                <button onClick={() => scaricaPdf(c)} style={{ background: "#7c3aed", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Genera PDF</button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
