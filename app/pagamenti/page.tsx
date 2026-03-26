"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Pagamento = {
  id: string
  unita_id: string
  tipo: "ordinario" | "straordinario"
  importo: number
  pagato: boolean
  data?: string
  mese?: string
  anno?: string
  motivazione?: string
}

type Unita = {
  id: string
  condominio_id: string
  interno: string
  proprietario: string
}

type Condominio = {
  id: string
  nome: string
  indirizzo: string
}

const mesi = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"]
const anniDisponibili = ["2024", "2025", "2026", "2027"]

export default function PagamentiPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  const [condomini, setCondomini] = useState<Condominio[]>([])
  const [unita, setUnita] = useState<Unita[]>([])
  const [pagamenti, setPagamenti] = useState<Pagamento[]>([])

  const [selectedCondominioId, setSelectedCondominioId] = useState("")
  const [selectedUnitaId, setSelectedUnitaId] = useState("")

  const [tipo, setTipo] = useState<"ordinario" | "straordinario">("ordinario")
  const [importo, setImporto] = useState<number | "">("")
  const [mese, setMese] = useState("")
  const [anno, setAnno] = useState("")
  const [motivazione, setMotivazione] = useState("")
  const [pagato, setPagato] = useState(false)

  const [editingPagamentoId, setEditingPagamentoId] = useState<string | null>(null)
  const [editData, setEditData] = useState({
    tipo: "ordinario" as "ordinario" | "straordinario",
    importo: 0,
    mese: "",
    anno: "",
    motivazione: "",
    pagato: false,
  })

  useEffect(() => {
    const checkRole = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push("/")
        return
      }

      const role = await getUserRole()
      if (role === "condomino") {
        router.push("/area-condomino")
        return
      }

      setUserId(user.id)
      setIsAdmin(true)
      setMounted(true)
    }

    checkRole()
  }, [router])

  useEffect(() => {
    const loadData = async () => {
      if (!userId) return

      const [{ data: condominiData }, { data: unitaData }, { data: pagamentiData }] = await Promise.all([
        supabase.from("condomini").select("id,nome,indirizzo").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("unita").select("id,condominio_id,interno,proprietario").eq("user_id", userId),
        supabase.from("pagamenti").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      ])

      setCondomini((condominiData || []) as Condominio[])
      setUnita((unitaData || []) as Unita[])
      setPagamenti((pagamentiData || []) as Pagamento[])
    }

    loadData()
  }, [userId])

  const unitaFiltrate = useMemo(
    () => unita.filter((u) => u.condominio_id === selectedCondominioId),
    [unita, selectedCondominioId],
  )

  const unitaSelezionata = useMemo(
    () => unita.find((u) => u.id === selectedUnitaId),
    [unita, selectedUnitaId],
  )

  const pagamentiUnita = useMemo(
    () => pagamenti.filter((p) => p.unita_id === selectedUnitaId),
    [pagamenti, selectedUnitaId],
  )

  const resetForm = () => {
    setTipo("ordinario")
    setImporto("")
    setMese("")
    setAnno("")
    setMotivazione("")
    setPagato(false)
  }

  const aggiungiPagamento = async () => {
    if (!selectedCondominioId || !selectedUnitaId || importo === "") {
      window.alert("Seleziona condominio, unità e importo.")
      return
    }

    if (tipo === "ordinario" && (!mese || !anno)) {
      window.alert("Per i pagamenti ordinari inserisci mese e anno.")
      return
    }

    if (tipo === "straordinario" && !motivazione.trim()) {
      window.alert("Per i pagamenti straordinari inserisci la motivazione.")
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
      unita_id: selectedUnitaId,
      importo: Number(importo),
      tipo,
      pagato,
      mese: tipo === "ordinario" ? mese : null,
      anno: tipo === "ordinario" ? anno : null,
      motivazione: tipo === "straordinario" ? motivazione.trim() : null,
      data: tipo === "ordinario" ? `${mese} ${anno}` : new Date().toLocaleDateString("it-IT"),
      user_id: user.id,
    }

    const { data, error } = await supabase
      .from("pagamenti")
      .insert(payload)
      .select("*")
      .single()

    if (error || !data) {
      window.alert(error?.message || "Errore durante il salvataggio su database.")
      return
    }

    setPagamenti((prev) => [data as Pagamento, ...prev])
    resetForm()
  }

  const cancellaPagamento = async (pagamentoId: string) => {
    if (!window.confirm("Confermi eliminazione pagamento?")) return

    const { error } = await supabase
      .from("pagamenti")
      .delete()
      .eq("id", pagamentoId)

    if (error) {
      window.alert("Errore durante la cancellazione.")
      return
    }

    setPagamenti((prev) => prev.filter((p) => p.id !== pagamentoId))
  }

  const salvaModificaPagamento = async () => {
    if (!editingPagamentoId) return

    if (editData.tipo === "ordinario" && (!editData.mese || !editData.anno)) {
      window.alert("Per i pagamenti ordinari inserisci mese e anno.")
      return
    }

    if (editData.tipo === "straordinario" && !editData.motivazione.trim()) {
      window.alert("Per i pagamenti straordinari inserisci la motivazione.")
      return
    }

    const updatePayload = {
      tipo: editData.tipo,
      importo: Number(editData.importo),
      pagato: editData.pagato,
      mese: editData.tipo === "ordinario" ? editData.mese : null,
      anno: editData.tipo === "ordinario" ? editData.anno : null,
      motivazione: editData.tipo === "straordinario" ? editData.motivazione.trim() : null,
      data: editData.tipo === "ordinario" ? `${editData.mese} ${editData.anno}` : new Date().toLocaleDateString("it-IT"),
    }

    const { data, error } = await supabase
      .from("pagamenti")
      .update(updatePayload)
      .eq("id", editingPagamentoId)
      .select("*")
      .single()

    if (error || !data) {
      window.alert("Errore durante la modifica.")
      return
    }

    setPagamenti((prev) => prev.map((p) => (p.id === editingPagamentoId ? (data as Pagamento) : p)))
    setEditingPagamentoId(null)
  }

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ padding: 40, background: "#eef2ff", minHeight: "100vh" }}>
      <button
        onClick={() => router.push("/dashboard")}
        style={{ background: "#1d4ed8", color: "white", border: "none", padding: "10px 14px", borderRadius: 10, marginBottom: 20, cursor: "pointer", fontWeight: 600 }}
      >
        ← Dashboard
      </button>

      <h1 style={{ marginBottom: 18, color: "#0f172a" }}>Pagamenti</h1>

      <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)", marginBottom: 20, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
        <select value={selectedCondominioId} onChange={(e) => { setSelectedCondominioId(e.target.value); setSelectedUnitaId("") }}>
          <option value="">Seleziona condominio</option>
          {condomini.map((c) => (
            <option key={c.id} value={c.id}>{c.nome} - {c.indirizzo}</option>
          ))}
        </select>

        <select value={selectedUnitaId} onChange={(e) => setSelectedUnitaId(e.target.value)}>
          <option value="">Seleziona unità</option>
          {unitaFiltrate.map((u) => (
            <option key={u.id} value={u.id}>Interno {u.interno} - {u.proprietario}</option>
          ))}
        </select>

        <select value={tipo} onChange={(e) => setTipo(e.target.value as "ordinario" | "straordinario")}>
          <option value="ordinario">Ordinario</option>
          <option value="straordinario">Straordinario</option>
        </select>

        <input type="number" placeholder="Importo €" value={importo} onChange={(e) => setImporto(e.target.value === "" ? "" : Number(e.target.value))} />

        {tipo === "ordinario" ? (
          <>
            <select value={mese} onChange={(e) => setMese(e.target.value)}>
              <option value="">Mese</option>
              {mesi.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={anno} onChange={(e) => setAnno(e.target.value)}>
              <option value="">Anno</option>
              {anniDisponibili.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </>
        ) : (
          <input placeholder="Motivazione (es. rifacimento facciata, ascensore...)" value={motivazione} onChange={(e) => setMotivazione(e.target.value)} />
        )}

        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={pagato} onChange={(e) => setPagato(e.target.checked)} />
          Già pagato
        </label>

        <button onClick={aggiungiPagamento} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 700, cursor: "pointer" }}>
          Aggiungi pagamento
        </button>
      </div>

      {!unitaSelezionata && <p style={{ color: "#475569" }}>Seleziona un condominio e un&apos;unità per gestire i pagamenti.</p>}

      {unitaSelezionata && (
        <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
          <h3 style={{ marginTop: 0, marginBottom: 12 }}>Pagamenti unità {unitaSelezionata.interno} — {unitaSelezionata.proprietario}</h3>
          {pagamentiUnita.length === 0 && <p>Nessun pagamento registrato.</p>}

          {pagamentiUnita.map((p) => (
            <div key={p.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 12, marginTop: 12 }}>
              {editingPagamentoId === p.id ? (
                <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
                  <select value={editData.tipo} onChange={(e) => setEditData({ ...editData, tipo: e.target.value as "ordinario" | "straordinario" })}>
                    <option value="ordinario">Ordinario</option>
                    <option value="straordinario">Straordinario</option>
                  </select>

                  <input type="number" value={editData.importo} onChange={(e) => setEditData({ ...editData, importo: Number(e.target.value) })} />

                  {editData.tipo === "ordinario" ? (
                    <>
                      <select value={editData.mese} onChange={(e) => setEditData({ ...editData, mese: e.target.value })}>
                        <option value="">Mese</option>
                        {mesi.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                      <select value={editData.anno} onChange={(e) => setEditData({ ...editData, anno: e.target.value })}>
                        <option value="">Anno</option>
                        {anniDisponibili.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </>
                  ) : (
                    <input value={editData.motivazione} onChange={(e) => setEditData({ ...editData, motivazione: e.target.value })} placeholder="Motivazione" />
                  )}

                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={editData.pagato} onChange={(e) => setEditData({ ...editData, pagato: e.target.checked })} />
                    Pagato
                  </label>

                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={salvaModificaPagamento} style={{ padding: "6px 10px", fontSize: 12, background: "#16a34a", color: "white", border: "none", borderRadius: 6, cursor: "pointer" }}>Salva</button>
                    <button onClick={() => setEditingPagamentoId(null)} style={{ padding: "6px 10px", fontSize: 12, background: "#475569", color: "white", border: "none", borderRadius: 6, cursor: "pointer" }}>Annulla</button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: 0 }}><strong>{p.tipo === "ordinario" ? "Ordinario" : "Straordinario"}</strong> — € {p.importo}</p>
                  <p style={{ margin: "6px 0" }}><strong>Stato:</strong> {p.pagato ? <span style={{ color: "#16a34a" }}>PAGATO</span> : <span style={{ color: "#dc2626" }}>NON PAGATO</span>}</p>
                  {p.tipo === "ordinario" && <p style={{ margin: "6px 0" }}><strong>Periodo:</strong> {p.mese} {p.anno}</p>}
                  {p.tipo === "straordinario" && <p style={{ margin: "6px 0" }}><strong>Motivazione:</strong> {p.motivazione}</p>}

                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      onClick={() => {
                        setEditingPagamentoId(p.id)
                        setEditData({ tipo: p.tipo, importo: p.importo, mese: p.mese || "", anno: p.anno || "", motivazione: p.motivazione || "", pagato: p.pagato })
                      }}
                      style={{ padding: "5px 10px", fontSize: 12, background: "#0ea5e9", color: "white", border: "none", borderRadius: 6, cursor: "pointer" }}
                    >
                      Modifica
                    </button>
                    <button onClick={() => cancellaPagamento(p.id)} style={{ padding: "5px 10px", fontSize: 12, background: "#dc2626", color: "white", border: "none", borderRadius: 6, cursor: "pointer" }}>Cancella</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
