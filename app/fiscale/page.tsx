"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Fornitore = { id: string; ragioneSociale: string; partitaIva: string; email: string; telefono: string }
type Fattura = {
  id: string
  fornitoreId: string
  fornitoreNome: string
  tipo: "fattura" | "nota_credito" | "f24" | "ritenuta"
  numeroDocumento: string
  descrizione: string
  imponibile: number
  iva: number
  totale: number
  scadenza: string
  pagata: boolean
}

export default function FiscalePage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [fornitori, setFornitori] = useState<Fornitore[]>([])
  const [fatture, setFatture] = useState<Fattura[]>([])

  const [fornitoreForm, setFornitoreForm] = useState({ ragioneSociale: "", partitaIva: "", email: "", telefono: "" })
  const [fatturaForm, setFatturaForm] = useState({ fornitoreId: "", tipo: "fattura" as Fattura["tipo"], numeroDocumento: "", descrizione: "", imponibile: "" as number | "", iva: "" as number | "", scadenza: "", pagata: false })

  const [editingFornitoreId, setEditingFornitoreId] = useState<string | null>(null)
  const [editFornitoreData, setEditFornitoreData] = useState({ ragioneSociale: "", partitaIva: "", email: "", telefono: "" })

  const [editingFatturaId, setEditingFatturaId] = useState<string | null>(null)
  const [editFatturaData, setEditFatturaData] = useState({ tipo: "fattura" as Fattura["tipo"], numeroDocumento: "", descrizione: "", imponibile: 0, iva: 0, scadenza: "", pagata: false })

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
      const [{ data: fornitoriRows }, { data: fattureRows }] = await Promise.all([
        supabase.from("fornitori").select("id,ragione_sociale,partita_iva,email,telefono").eq("user_id", userId),
        supabase.from("fatture").select("id,fornitore_id,fornitore_nome,tipo,numero_documento,descrizione,imponibile,iva,totale,scadenza,pagata").eq("user_id", userId).order("created_at", { ascending: false }),
      ])

      const mappedFornitori: Fornitore[] = ((fornitoriRows || []) as Array<Record<string, string>>).map((f) => ({
        id: f.id,
        ragioneSociale: f.ragione_sociale,
        partitaIva: f.partita_iva,
        email: f.email || "",
        telefono: f.telefono || "",
      }))
      setFornitori(mappedFornitori)

      const mappedFatture: Fattura[] = ((fattureRows || []) as Array<Record<string, string | number | boolean>>).map((f) => ({
        id: String(f.id),
        fornitoreId: String(f.fornitore_id),
        fornitoreNome: String(f.fornitore_nome),
        tipo: f.tipo as Fattura["tipo"],
        numeroDocumento: String(f.numero_documento),
        descrizione: String(f.descrizione || ""),
        imponibile: Number(f.imponibile || 0),
        iva: Number(f.iva || 0),
        totale: Number(f.totale || 0),
        scadenza: String(f.scadenza || ""),
        pagata: Boolean(f.pagata),
      }))
      setFatture(mappedFatture)
    }

    loadData()
  }, [userId])

  const totaleDaPagare = useMemo(() => fatture.filter((f) => !f.pagata).reduce((acc, f) => acc + Number(f.totale || 0), 0), [fatture])

  const aggiungiFornitore = async () => {
    if (!fornitoreForm.ragioneSociale.trim() || !fornitoreForm.partitaIva.trim()) {
      window.alert("Inserisci almeno ragione sociale e partita IVA.")
      return
    }
    if (!userId) return

    const payload = {
      ragione_sociale: fornitoreForm.ragioneSociale.trim(),
      partita_iva: fornitoreForm.partitaIva.trim(),
      email: fornitoreForm.email.trim(),
      telefono: fornitoreForm.telefono.trim(),
      user_id: userId,
    }

    const { data, error } = await supabase.from("fornitori").insert(payload).select("id,ragione_sociale,partita_iva,email,telefono").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante il salvataggio fornitore.")
      return
    }

    const nuovo: Fornitore = { id: data.id, ragioneSociale: data.ragione_sociale, partitaIva: data.partita_iva, email: data.email || "", telefono: data.telefono || "" }
    setFornitori((prev) => [nuovo, ...prev])
    setFornitoreForm({ ragioneSociale: "", partitaIva: "", email: "", telefono: "" })
  }

  const salvaModificaFornitore = async (id: string) => {
    if (!userId) return

    const payload = {
      ragione_sociale: editFornitoreData.ragioneSociale.trim(),
      partita_iva: editFornitoreData.partitaIva.trim(),
      email: editFornitoreData.email.trim(),
      telefono: editFornitoreData.telefono.trim(),
    }

    const { data, error } = await supabase.from("fornitori").update(payload).eq("id", id).eq("user_id", userId).select("id,ragione_sociale,partita_iva,email,telefono").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante la modifica fornitore.")
      return
    }

    const updated: Fornitore = { id: data.id, ragioneSociale: data.ragione_sociale, partitaIva: data.partita_iva, email: data.email || "", telefono: data.telefono || "" }
    setFornitori((prev) => prev.map((f) => (f.id === id ? updated : f)))
    setEditingFornitoreId(null)
  }

  const cancellaFornitore = async (id: string) => {
    if (!window.confirm("Confermi eliminazione fornitore?")) return
    if (!userId) return

    const { error } = await supabase.from("fornitori").delete().eq("id", id).eq("user_id", userId)
    if (error) {
      window.alert(error?.message || "Errore durante la cancellazione fornitore.")
      return
    }

    setFornitori((prev) => prev.filter((f) => f.id !== id))
    setFatture((prev) => prev.filter((f) => f.fornitoreId !== id))
  }

  const aggiungiFattura = async () => {
    if (!fatturaForm.fornitoreId || !fatturaForm.numeroDocumento.trim() || fatturaForm.imponibile === "" || fatturaForm.iva === "") {
      window.alert("Compila fornitore, numero documento, imponibile e IVA.")
      return
    }

    const fornitore = fornitori.find((f) => f.id === fatturaForm.fornitoreId)
    if (!fornitore) {
      window.alert("Fornitore non valido.")
      return
    }
    if (!userId) return

    const imponibile = Number(fatturaForm.imponibile)
    const iva = Number(fatturaForm.iva)
    const totale = Number((imponibile + iva).toFixed(2))

    const payload = {
      fornitore_id: fornitore.id,
      fornitore_nome: fornitore.ragioneSociale,
      tipo: fatturaForm.tipo,
      numero_documento: fatturaForm.numeroDocumento.trim(),
      descrizione: fatturaForm.descrizione.trim(),
      imponibile,
      iva,
      totale,
      scadenza: fatturaForm.scadenza,
      pagata: fatturaForm.pagata,
      user_id: userId,
    }

    const { data, error } = await supabase.from("fatture").insert(payload).select("id,fornitore_id,fornitore_nome,tipo,numero_documento,descrizione,imponibile,iva,totale,scadenza,pagata").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante il salvataggio fattura.")
      return
    }

    const nuova: Fattura = {
      id: data.id,
      fornitoreId: data.fornitore_id,
      fornitoreNome: data.fornitore_nome,
      tipo: data.tipo,
      numeroDocumento: data.numero_documento,
      descrizione: data.descrizione,
      imponibile: data.imponibile,
      iva: data.iva,
      totale: data.totale,
      scadenza: data.scadenza,
      pagata: data.pagata,
    }

    setFatture((prev) => [nuova, ...prev])
    setFatturaForm({ fornitoreId: "", tipo: "fattura", numeroDocumento: "", descrizione: "", imponibile: "", iva: "", scadenza: "", pagata: false })
  }

  const salvaModificaFattura = async (id: string) => {
    if (!userId) return

    const payload = {
      tipo: editFatturaData.tipo,
      numero_documento: editFatturaData.numeroDocumento.trim(),
      descrizione: editFatturaData.descrizione.trim(),
      imponibile: Number(editFatturaData.imponibile),
      iva: Number(editFatturaData.iva),
      totale: Number((Number(editFatturaData.imponibile) + Number(editFatturaData.iva)).toFixed(2)),
      scadenza: editFatturaData.scadenza,
      pagata: editFatturaData.pagata,
    }

    const { data, error } = await supabase.from("fatture").update(payload).eq("id", id).eq("user_id", userId).select("id,fornitore_id,fornitore_nome,tipo,numero_documento,descrizione,imponibile,iva,totale,scadenza,pagata").single()
    if (error || !data) {
      window.alert(error?.message || "Errore durante la modifica fattura.")
      return
    }

    const updated: Fattura = {
      id: data.id,
      fornitoreId: data.fornitore_id,
      fornitoreNome: data.fornitore_nome,
      tipo: data.tipo,
      numeroDocumento: data.numero_documento,
      descrizione: data.descrizione,
      imponibile: data.imponibile,
      iva: data.iva,
      totale: data.totale,
      scadenza: data.scadenza,
      pagata: data.pagata,
    }

    setFatture((prev) => prev.map((f) => (f.id === id ? updated : f)))
    setEditingFatturaId(null)
  }

  const cancellaFattura = async (id: string) => {
    if (!window.confirm("Confermi eliminazione documento fiscale?")) return
    if (!userId) return

    const { error } = await supabase.from("fatture").delete().eq("id", id).eq("user_id", userId)
    if (error) {
      window.alert(error?.message || "Errore durante la cancellazione fattura.")
      return
    }

    setFatture((prev) => prev.filter((f) => f.id !== id))
  }

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <button onClick={() => router.push("/dashboard")} style={{ background: "#1d4ed8", color: "white", border: "none", padding: "10px 14px", borderRadius: 10, marginBottom: 20, cursor: "pointer", fontWeight: 700 }}>
        ← Dashboard
      </button>

      <h1 style={{ marginTop: 0, color: "#0f172a" }}>Fiscale</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }}>
        <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
          <h3 style={{ marginTop: 0 }}>Fornitori</h3>

          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            <input placeholder="Ragione sociale" value={fornitoreForm.ragioneSociale} onChange={(e) => setFornitoreForm({ ...fornitoreForm, ragioneSociale: e.target.value })} />
            <input placeholder="Partita IVA" value={fornitoreForm.partitaIva} onChange={(e) => setFornitoreForm({ ...fornitoreForm, partitaIva: e.target.value })} />
            <input placeholder="Email" value={fornitoreForm.email} onChange={(e) => setFornitoreForm({ ...fornitoreForm, email: e.target.value })} />
            <input placeholder="Telefono" value={fornitoreForm.telefono} onChange={(e) => setFornitoreForm({ ...fornitoreForm, telefono: e.target.value })} />
            <button onClick={aggiungiFornitore} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Aggiungi fornitore</button>
          </div>

          {fornitori.map((f) => (
            <div key={f.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10, marginTop: 10 }}>
              {editingFornitoreId === f.id ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <input value={editFornitoreData.ragioneSociale} onChange={(e) => setEditFornitoreData({ ...editFornitoreData, ragioneSociale: e.target.value })} />
                  <input value={editFornitoreData.partitaIva} onChange={(e) => setEditFornitoreData({ ...editFornitoreData, partitaIva: e.target.value })} />
                  <input value={editFornitoreData.email} onChange={(e) => setEditFornitoreData({ ...editFornitoreData, email: e.target.value })} />
                  <input value={editFornitoreData.telefono} onChange={(e) => setEditFornitoreData({ ...editFornitoreData, telefono: e.target.value })} />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => salvaModificaFornitore(f.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                    <button onClick={() => setEditingFornitoreId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: "4px 0" }}><strong>{f.ragioneSociale}</strong></p>
                  <p style={{ margin: "4px 0" }}>P.IVA: {f.partitaIva}</p>
                  <p style={{ margin: "4px 0" }}>{f.email} {f.telefono ? `• ${f.telefono}` : ""}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => { setEditingFornitoreId(f.id); setEditFornitoreData({ ragioneSociale: f.ragioneSociale, partitaIva: f.partitaIva, email: f.email, telefono: f.telefono }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Modifica</button>
                    <button onClick={() => cancellaFornitore(f.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        <div style={{ background: "white", borderRadius: 14, padding: 16, boxShadow: "0 8px 20px rgba(15,23,42,0.08)" }}>
          <h3 style={{ marginTop: 0 }}>Documenti fiscali / Fatture</h3>
          <p style={{ marginTop: 0, color: "#475569" }}>Totale da pagare: <strong>€ {totaleDaPagare.toFixed(2)}</strong></p>

          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            <select value={fatturaForm.fornitoreId} onChange={(e) => setFatturaForm({ ...fatturaForm, fornitoreId: e.target.value })}>
              <option value="">Seleziona fornitore</option>
              {fornitori.map((f) => <option key={f.id} value={f.id}>{f.ragioneSociale}</option>)}
            </select>
            <select value={fatturaForm.tipo} onChange={(e) => setFatturaForm({ ...fatturaForm, tipo: e.target.value as Fattura["tipo"] })}>
              <option value="fattura">Fattura</option>
              <option value="nota_credito">Nota di credito</option>
              <option value="f24">F24</option>
              <option value="ritenuta">Ritenuta</option>
            </select>
            <input placeholder="Numero documento" value={fatturaForm.numeroDocumento} onChange={(e) => setFatturaForm({ ...fatturaForm, numeroDocumento: e.target.value })} />
            <input placeholder="Descrizione" value={fatturaForm.descrizione} onChange={(e) => setFatturaForm({ ...fatturaForm, descrizione: e.target.value })} />
            <input type="number" placeholder="Imponibile €" value={fatturaForm.imponibile} onChange={(e) => setFatturaForm({ ...fatturaForm, imponibile: e.target.value === "" ? "" : Number(e.target.value) })} />
            <input type="number" placeholder="IVA €" value={fatturaForm.iva} onChange={(e) => setFatturaForm({ ...fatturaForm, iva: e.target.value === "" ? "" : Number(e.target.value) })} />
            <input type="date" value={fatturaForm.scadenza} onChange={(e) => setFatturaForm({ ...fatturaForm, scadenza: e.target.value })} />
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={fatturaForm.pagata} onChange={(e) => setFatturaForm({ ...fatturaForm, pagata: e.target.checked })} />
              Documento già pagato
            </label>
            <button onClick={aggiungiFattura} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "10px 12px", cursor: "pointer", fontWeight: 700 }}>Aggiungi documento</button>
          </div>

          {fatture.map((f) => (
            <div key={f.id} style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10, marginTop: 10 }}>
              {editingFatturaId === f.id ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <select value={editFatturaData.tipo} onChange={(e) => setEditFatturaData({ ...editFatturaData, tipo: e.target.value as Fattura["tipo"] })}>
                    <option value="fattura">Fattura</option>
                    <option value="nota_credito">Nota di credito</option>
                    <option value="f24">F24</option>
                    <option value="ritenuta">Ritenuta</option>
                  </select>
                  <input value={editFatturaData.numeroDocumento} onChange={(e) => setEditFatturaData({ ...editFatturaData, numeroDocumento: e.target.value })} />
                  <input value={editFatturaData.descrizione} onChange={(e) => setEditFatturaData({ ...editFatturaData, descrizione: e.target.value })} />
                  <input type="number" value={editFatturaData.imponibile} onChange={(e) => setEditFatturaData({ ...editFatturaData, imponibile: Number(e.target.value) })} />
                  <input type="number" value={editFatturaData.iva} onChange={(e) => setEditFatturaData({ ...editFatturaData, iva: Number(e.target.value) })} />
                  <input type="date" value={editFatturaData.scadenza} onChange={(e) => setEditFatturaData({ ...editFatturaData, scadenza: e.target.value })} />
                  <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={editFatturaData.pagata} onChange={(e) => setEditFatturaData({ ...editFatturaData, pagata: e.target.checked })} />
                    Pagata
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => salvaModificaFattura(f.id)} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Salva</button>
                    <button onClick={() => setEditingFatturaId(null)} style={{ background: "#475569", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Annulla</button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: "4px 0" }}><strong>{f.tipo.toUpperCase()}</strong> — {f.numeroDocumento}</p>
                  <p style={{ margin: "4px 0" }}>{f.fornitoreNome}</p>
                  <p style={{ margin: "4px 0" }}>{f.descrizione || "-"}</p>
                  <p style={{ margin: "4px 0" }}>Imponibile € {f.imponibile} • IVA € {f.iva} • Totale € {f.totale}</p>
                  <p style={{ margin: "4px 0" }}>Scadenza: {f.scadenza || "-"} • Stato: {f.pagata ? "PAGATA" : "DA PAGARE"}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => { setEditingFatturaId(f.id); setEditFatturaData({ tipo: f.tipo, numeroDocumento: f.numeroDocumento, descrizione: f.descrizione, imponibile: f.imponibile, iva: f.iva, scadenza: f.scadenza, pagata: f.pagata }) }} style={{ background: "#0ea5e9", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Modifica</button>
                    <button onClick={() => cancellaFattura(f.id)} style={{ background: "#dc2626", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer" }}>Cancella</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
