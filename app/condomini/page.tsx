"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Pagamento = {
  id: string
  tipo: string
  importo: number
  pagato: boolean
  data: string
}

type Unita = {
  id: string
  interno: string
  proprietario: string
  millesimi: number
  quota: number
  pagamenti: Pagamento[]
}

type Condominio = {
  id: string
  nome: string
  indirizzo: string
  unita: Unita[]
}


type CondominioRow = {
  id: string
  nome: string
  indirizzo: string
  user_id: string
  created_at: string
}

type NuovoCondominioForm = {
  nomeCondominio: string
  via: string
  interno: string
  nomeProprietario: string
  millesimi: number | ""
  importo: number | ""
}

const defaultNuovoCondominio: NuovoCondominioForm = {
  nomeCondominio: "",
  via: "",
  interno: "",
  nomeProprietario: "",
  millesimi: "",
  importo: "",
}

export default function CondominiPage() {
  const router = useRouter()

  const [mounted, setMounted] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [condomini, setCondomini] = useState<Condominio[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [editingCondominio, setEditingCondominio] = useState<string | null>(null)
  const [showSearch, setShowSearch] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")

  const [editData, setEditData] = useState({
    interno: "",
    proprietario: "",
    millesimi: 0,
    quota: 0,
  })

  const [editCondominioData, setEditCondominioData] = useState({
    nome: "",
    indirizzo: "",
  })

  const [nuovoCondominio, setNuovoCondominio] =
    useState<NuovoCondominioForm>(defaultNuovoCondominio)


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

      setIsAdmin(true)
    }

    checkRole()
  }, [router])
  useEffect(() => {
    const init = async () => {
      setMounted(true)
      const { data } = await supabase.auth.getUser()
      const user = data.user
      if (!user) return

      setUserId(user.id)

      const { data: rows } = await supabase
        .from("condomini")
        .select("id,nome,indirizzo,user_id,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })

      const mapped = (rows || []).map((row: CondominioRow) => ({
        id: row.id,
        nome: row.nome,
        indirizzo: row.indirizzo,
        unita: [],
      }))

      setCondomini(mapped)
    }

    init()
  }, [])

  const salva = (data: Condominio[]) => {
    setCondomini(data)
  }

  const statoPagamento = (u: Unita) => {
    const moroso = u.pagamenti.some((p) => !p.pagato)
    return moroso ? "MOROSO" : "IN REGOLA"
  }

  const salvaModifica = (condominioId: string) => {
    const updated = condomini.map((c) => {
      if (c.id !== condominioId) return c

      return {
        ...c,
        unita: c.unita.map((u) => (u.id === editing ? { ...u, ...editData } : u)),
      }
    })

    salva(updated)
    setEditing(null)
  }

  const cancellaUnita = (condominioId: string, unitaId: string) => {
    if (!window.confirm("Sei sicuro?")) return

    const updated = condomini.map((c) => {
      if (c.id !== condominioId) return c

      return {
        ...c,
        unita: c.unita.filter((u) => u.id !== unitaId),
      }
    })

    salva(updated)
  }

  const salvaModificaCondominio = async (condominioId: string) => {
    const nome = editCondominioData.nome.trim()
    const indirizzo = editCondominioData.indirizzo.trim()

    if (!nome || !indirizzo) {
      window.alert("Inserisci nome condominio e via prima di salvare.")
      return
    }

    const { error } = await supabase
      .from("condomini")
      .update({ nome, indirizzo })
      .eq("id", condominioId)
      .eq("user_id", userId)

    if (error) {
      window.alert("Errore nel salvataggio su database.")
      return
    }

    const updated = condomini.map((c) =>
      c.id === condominioId
        ? {
            ...c,
            nome,
            indirizzo,
          }
        : c,
    )

    salva(updated)
    setEditingCondominio(null)
  }

  const cancellaCondominio = async (condominioId: string) => {
    if (!window.confirm("Vuoi cancellare questo condominio?")) return

    const { error } = await supabase
      .from("condomini")
      .delete()
      .eq("id", condominioId)
      .eq("user_id", userId)

    if (error) {
      window.alert("Errore durante la cancellazione dal database.")
      return
    }

    const updated = condomini.filter((c) => c.id !== condominioId)
    salva(updated)
    if (editingCondominio === condominioId) {
      setEditingCondominio(null)
    }
  }

  const aggiungiCondominio = async () => {
    if (
      !nuovoCondominio.nomeCondominio.trim() ||
      !nuovoCondominio.via.trim() ||
      !nuovoCondominio.interno.trim() ||
      !nuovoCondominio.nomeProprietario.trim() ||
      nuovoCondominio.millesimi === "" ||
      nuovoCondominio.importo === ""
    ) {
      window.alert("Compila tutti i campi obbligatori prima di salvare.")
      return
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      window.alert("Utente non autenticato.")
      return
    }

    const { data, error } = await supabase
      .from("condomini")
      .insert({
        nome: nuovoCondominio.nomeCondominio.trim(),
        indirizzo: nuovoCondominio.via.trim(),
        user_id: user.id,
      })
      .select("id,nome,indirizzo")
      .single()

    if (error || !data) {
      window.alert("Errore durante il salvataggio su database.")
      return
    }

    const { data: unitaData, error: unitaError } = await supabase
      .from("unita")
      .insert({
        condominio_id: data.id,
        interno: nuovoCondominio.interno.trim(),
        proprietario: nuovoCondominio.nomeProprietario.trim(),
        millesimi: Number(nuovoCondominio.millesimi),
        quota: Number(nuovoCondominio.importo),
        user_id: user.id,
      })
      .select("id")
      .single()

    if (unitaError || !unitaData) {
      window.alert("Errore durante il salvataggio dell'unità su database.")
      return
    }

    const now = Date.now()
    const nuovo: Condominio = {
      id: data.id,
      nome: data.nome,
      indirizzo: data.indirizzo,
      unita: [
        {
          id: unitaData.id,
          interno: nuovoCondominio.interno.trim(),
          proprietario: nuovoCondominio.nomeProprietario.trim(),
          millesimi: Number(nuovoCondominio.millesimi),
          quota: Number(nuovoCondominio.importo),
          pagamenti: [
            {
              id: `p-${now}`,
              tipo: "ordinario",
              importo: Number(nuovoCondominio.importo),
              pagato: false,
              data: new Date().getFullYear().toString(),
            },
          ],
        },
      ],
    }

    salva([nuovo, ...condomini])
    setNuovoCondominio(defaultNuovoCondominio)
    setShowAddForm(false)
  }

  const condominiFiltrati = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return condomini

    return condomini.filter((c) => {
      const proprietari = c.unita.map((u) => u.proprietario.toLowerCase()).join(" ")
      return (
        c.nome.toLowerCase().includes(query) ||
        c.indirizzo.toLowerCase().includes(query) ||
        proprietari.includes(query)
      )
    })
  }, [condomini, searchTerm])

  if (!mounted || !isAdmin) return null

  return (
    <div style={{ padding: 40, background: "#eef2ff", minHeight: "100vh" }}>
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
          fontWeight: 600,
        }}
      >
        ← Dashboard
      </button>

      <h1 style={{ marginBottom: 18, color: "#0f172a" }}>Condomini</h1>

      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <button
          onClick={() => router.push("/pagamenti")}
          style={{
            background: "#7c3aed",
            color: "white",
            border: "none",
            borderRadius: 10,
            padding: "10px 14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Vai a pagamenti
        </button>

        <button
          onClick={() => setShowSearch((value) => !value)}
          style={{
            background: "#0ea5e9",
            color: "white",
            border: "none",
            borderRadius: 10,
            padding: "10px 14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Cerca condomini
        </button>

        <button
          onClick={() => setShowAddForm((value) => !value)}
          style={{
            background: "#16a34a",
            color: "white",
            border: "none",
            borderRadius: 10,
            padding: "10px 14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Aggiungi condominio
        </button>
      </div>

      {showSearch && (
        <div style={{ marginBottom: 16 }}>
          <input
            placeholder="Cerca per nome condominio, via o proprietario"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: "100%",
              maxWidth: 520,
              padding: "10px 12px",
              border: "1px solid #cbd5e1",
              borderRadius: 10,
              fontSize: 14,
              background: "white",
            }}
          />
        </div>
      )}

      {showAddForm && (
        <div
          style={{
            background: "white",
            borderRadius: 14,
            padding: 16,
            boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
            marginBottom: 20,
          }}
        >
          <h3 style={{ marginTop: 0 }}>Nuovo condominio</h3>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
            <input
              placeholder="Nome condominio"
              value={nuovoCondominio.nomeCondominio}
              onChange={(e) =>
                setNuovoCondominio({ ...nuovoCondominio, nomeCondominio: e.target.value })
              }
            />
            <input
              placeholder="Via"
              value={nuovoCondominio.via}
              onChange={(e) => setNuovoCondominio({ ...nuovoCondominio, via: e.target.value })}
            />
            <input
              placeholder="Interno"
              value={nuovoCondominio.interno}
              onChange={(e) =>
                setNuovoCondominio({ ...nuovoCondominio, interno: e.target.value })
              }
            />
            <input
              placeholder="Nome proprietario"
              value={nuovoCondominio.nomeProprietario}
              onChange={(e) =>
                setNuovoCondominio({ ...nuovoCondominio, nomeProprietario: e.target.value })
              }
            />
            <input
              type="number"
              placeholder="Millesimi"
              value={nuovoCondominio.millesimi}
              onChange={(e) =>
                setNuovoCondominio({ ...nuovoCondominio, millesimi: Number(e.target.value) })
              }
            />
            <input
              type="number"
              placeholder="Importo €"
              value={nuovoCondominio.importo}
              onChange={(e) =>
                setNuovoCondominio({ ...nuovoCondominio, importo: Number(e.target.value) })
              }
            />
          </div>

          <button
            onClick={aggiungiCondominio}
            style={{
              marginTop: 12,
              background: "#16a34a",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 16px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Salvataggio
          </button>
        </div>
      )}

      {condominiFiltrati.length === 0 && (
        <p style={{ color: "#475569", marginBottom: 20 }}>Nessun condominio trovato.</p>
      )}

      {condominiFiltrati.map((c) => (
        <div
          key={c.id}
          style={{
            background: "white",
            padding: 20,
            borderRadius: 14,
            boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
            marginBottom: 16,
          }}
        >
          {editingCondominio === c.id ? (
            <div style={{ marginBottom: 12, display: "grid", gap: 8 }}>
              <input
                value={editCondominioData.nome}
                onChange={(e) =>
                  setEditCondominioData({ ...editCondominioData, nome: e.target.value })
                }
                placeholder="Nome condominio"
              />
              <input
                value={editCondominioData.indirizzo}
                onChange={(e) =>
                  setEditCondominioData({ ...editCondominioData, indirizzo: e.target.value })
                }
                placeholder="Via"
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  style={{
                    padding: "6px 10px",
                    fontSize: 12,
                    background: "#16a34a",
                    color: "white",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                  onClick={() => salvaModificaCondominio(c.id)}
                >
                  Salva condominio
                </button>
                <button
                  style={{
                    padding: "6px 10px",
                    fontSize: 12,
                    background: "#475569",
                    color: "white",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                  onClick={() => setEditingCondominio(null)}
                >
                  Annulla
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <div>
                <h3 style={{ marginBottom: 8 }}>{c.nome}</h3>
                <p style={{ marginTop: 0, marginBottom: 0, color: "#475569" }}>{c.indirizzo}</p>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  style={{
                    padding: "5px 10px",
                    fontSize: 12,
                    background: "#1d4ed8",
                    color: "white",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setEditingCondominio(c.id)
                    setEditCondominioData({ nome: c.nome, indirizzo: c.indirizzo })
                  }}
                >
                  Modifica condominio
                </button>
                <button
                  style={{
                    padding: "5px 10px",
                    fontSize: 12,
                    background: "#b91c1c",
                    color: "white",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                  onClick={() => cancellaCondominio(c.id)}
                >
                  Cancella condominio
                </button>
              </div>
            </div>
          )}

          {c.unita.map((u) => (
            <div key={u.id} style={{ padding: 12, borderTop: "1px solid #e2e8f0" }}>
              {editing === u.id ? (
                <>
                  <input
                    value={editData.interno}
                    onChange={(e) => setEditData({ ...editData, interno: e.target.value })}
                  />
                  <input
                    value={editData.proprietario}
                    onChange={(e) => setEditData({ ...editData, proprietario: e.target.value })}
                  />
                  <input
                    type="number"
                    value={editData.millesimi}
                    onChange={(e) => setEditData({ ...editData, millesimi: Number(e.target.value) })}
                  />
                  <input
                    type="number"
                    value={editData.quota}
                    onChange={(e) => setEditData({ ...editData, quota: Number(e.target.value) })}
                  />
                  <button
                    style={{
                      padding: "6px 10px",
                      fontSize: 12,
                      background: "#16a34a",
                      color: "white",
                      border: "none",
                      borderRadius: 6,
                      marginLeft: 8,
                      cursor: "pointer",
                    }}
                    onClick={() => salvaModifica(c.id)}
                  >
                    Salva
                  </button>
                </>
              ) : (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{ cursor: "pointer", fontWeight: 600 }}
                      onClick={() => setExpanded(expanded === u.id ? null : u.id)}
                    >
                      Unità {u.interno} — {u.proprietario}
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        style={{
                          padding: "5px 10px",
                          fontSize: 12,
                          background: "#0ea5e9",
                          color: "white",
                          border: "none",
                          borderRadius: 6,
                          cursor: "pointer",
                        }}
                        onClick={() => {
                          setEditing(u.id)
                          setEditData({
                            interno: u.interno,
                            proprietario: u.proprietario,
                            millesimi: u.millesimi,
                            quota: u.quota,
                          })
                        }}
                      >
                        Modifica
                      </button>

                      <button
                        style={{
                          padding: "5px 10px",
                          fontSize: 12,
                          background: "#dc2626",
                          color: "white",
                          border: "none",
                          borderRadius: 6,
                          cursor: "pointer",
                        }}
                        onClick={() => cancellaUnita(c.id, u.id)}
                      >
                        Cancella
                      </button>
                    </div>
                  </div>

                  {expanded === u.id && (
                    <div
                      style={{
                        marginTop: 10,
                        background: "#f8fafc",
                        padding: 10,
                        borderRadius: 8,
                        fontSize: 14,
                      }}
                    >
                      <p>
                        <strong>Stato pagamento:</strong>{" "}
                        {statoPagamento(u) === "MOROSO" ? (
                          <span style={{ color: "#dc2626" }}>MOROSO</span>
                        ) : (
                          <span style={{ color: "#16a34a" }}>REGOLARE</span>
                        )}
                      </p>
                      <p>
                        <strong>Quota:</strong> € {u.quota}
                      </p>
                      <p>
                        <strong>Millesimi:</strong> {u.millesimi}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}