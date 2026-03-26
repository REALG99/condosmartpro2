"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type PagamentoCondomino = {
  id: string
  descrizione: string
  importo: number
  scadenza: string
  pagato: boolean
  user_id: string
}

type DocumentoCondomino = {
  id: string
  titolo: string
  file_url: string
  user_id: string
  created_at: string
}

type ComunicazioneCondomino = {
  id: string
  titolo: string
  messaggio: string
  user_id: string
  created_at: string
}

export default function AreaCondominoPage() {
  const router = useRouter()

  const [ready, setReady] = useState(false)
  const [pagamenti, setPagamenti] = useState<PagamentoCondomino[]>([])
  const [documenti, setDocumenti] = useState<DocumentoCondomino[]>([])
  const [comunicazioni, setComunicazioni] = useState<ComunicazioneCondomino[]>([])

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.auth.getUser()
      const user = data.user

      if (!user) {
        router.push("/")
        return
      }

      const role = await getUserRole()
      if (role !== "condomino") {
        router.push("/dashboard")
        return
      }

      const [{ data: pag }, { data: doc }, { data: com }] = await Promise.all([
        supabase
          .from("pagamenti_condomino")
          .select("id,descrizione,importo,scadenza,pagato,user_id")
          .eq("user_id", user.id)
          .order("scadenza", { ascending: true }),
        supabase
          .from("documenti_condomino")
          .select("id,titolo,file_url,user_id,created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("comunicazioni_condominio")
          .select("id,titolo,messaggio,user_id,created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ])

      setPagamenti((pag as PagamentoCondomino[]) || [])
      setDocumenti((doc as DocumentoCondomino[]) || [])
      setComunicazioni((com as ComunicazioneCondomino[]) || [])
      setReady(true)
    }

    load()
  }, [router])

  const scaduti = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return pagamenti.filter((p) => !p.pagato && p.scadenza < today)
  }, [pagamenti])

  if (!ready) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button
        onClick={() => router.push("/")}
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
        ← Esci area condòmino
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Area Condòmino</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
          <h3 style={{ marginTop: 0 }}>Pagamenti totali</h3>
          <p style={{ fontSize: 26, fontWeight: 800, marginBottom: 0 }}>{pagamenti.length}</p>
        </div>

        <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
          <h3 style={{ marginTop: 0 }}>Scaduti</h3>
          <p style={{ fontSize: 26, fontWeight: 800, marginBottom: 0, color: scaduti.length > 0 ? "#dc2626" : "#16a34a" }}>
            {scaduti.length}
          </p>
        </div>
      </div>

      <div style={{ marginTop: 18, background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
        <h3 style={{ marginTop: 0 }}>Riepilogo pagamenti</h3>
        {pagamenti.length === 0 && <p style={{ color: "#475569" }}>Nessun pagamento disponibile.</p>}

        {pagamenti.map((p) => (
          <div key={p.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, marginTop: 8 }}>
            <p style={{ margin: "4px 0" }}><strong>{p.descrizione}</strong></p>
            <p style={{ margin: "4px 0" }}>Importo: € {p.importo}</p>
            <p style={{ margin: "4px 0" }}>Scadenza: {p.scadenza || "-"}</p>
            <p style={{ margin: "4px 0" }}>
              Stato: {p.pagato ? <span style={{ color: "#16a34a" }}>IN REGOLA</span> : <span style={{ color: "#dc2626" }}>MOROSO</span>}
            </p>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 18, background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
        <h3 style={{ marginTop: 0 }}>Documenti disponibili</h3>
        {documenti.length === 0 && <p style={{ color: "#475569" }}>Nessun documento pubblicato.</p>}

        {documenti.map((d) => (
          <div key={d.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, marginTop: 8 }}>
            <p style={{ margin: "4px 0" }}><strong>{d.titolo}</strong></p>
            <a href={d.file_url} target="_blank" rel="noreferrer" style={{ color: "#2563eb" }}>
              Scarica PDF
            </a>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 18, background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
        <h3 style={{ marginTop: 0 }}>Comunicazioni del condominio</h3>
        {comunicazioni.length === 0 && <p style={{ color: "#475569" }}>Nessuna comunicazione disponibile.</p>}

        {comunicazioni.map((c) => (
          <div key={c.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, marginTop: 8 }}>
            <p style={{ margin: "4px 0" }}><strong>{c.titolo}</strong></p>
            <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{c.messaggio}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
