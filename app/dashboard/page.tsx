"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"
import { getUserRole } from "../lib/roles"

type Pagamento = {
  id: string
  pagato: boolean
}

type Unita = {
  id: string
  interno: string
  proprietario: string
  pagamenti: Pagamento[]
}

type Condominio = {
  id: string
  nome: string
  indirizzo: string
  unita: Unita[]
}

type RigaMorosita = {
  condominio: string
  indirizzo: string
  interno: string
  proprietario: string
}

type Evento = {
  id: string
  titolo: string
  data: string
  ora: string
  luogo: string
  note: string
}

export default function DashboardPage() {
  const router = useRouter()

  const [email, setEmail] = useState("")
  const [ready, setReady] = useState(false)
  const [condomini, setCondomini] = useState<Condominio[]>([])
  const [impegniOggi, setImpegniOggi] = useState<Evento[]>([])

  useEffect(() => {
    let isMounted = true

    const checkSession = async () => {
      const { data } = await supabase.auth.getUser()

      if (!isMounted) return

      if (!data.user) {
        router.push("/")
        return
      }

      const role = await getUserRole()
      if (role === "condomino") {
        router.push("/area-condomino")
        return
      }

      setEmail(data.user.email || "")
      setReady(true)
    }

    checkSession()

    return () => {
      isMounted = false
    }
  }, [router])

  useEffect(() => {
    const readCondomini = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        setCondomini([])
        return
      }

      const userId = auth.user.id

      const [{ data: condominiRows }, { data: unitaRows }, { data: pagamentiRows }] = await Promise.all([
        supabase
          .from("condomini")
          .select("id,nome,indirizzo")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("unita")
          .select("id,condominio_id,interno,proprietario")
          .eq("user_id", userId),
        supabase
          .from("pagamenti")
          .select("id,unita_id,pagato")
          .eq("user_id", userId),
      ])

      const unita = (unitaRows || []) as Array<{ id: string; condominio_id: string; interno: string; proprietario: string }>
      const pagamenti = (pagamentiRows || []) as Array<{ id: string; unita_id: string; pagato: boolean }>

      const parsed = ((condominiRows || []) as Array<{ id: string; nome: string; indirizzo: string }>).map((row) => {
        const unitaCondominio = unita.filter((u) => u.condominio_id === row.id)

        return {
          id: row.id,
          nome: row.nome,
          indirizzo: row.indirizzo,
          unita: unitaCondominio.map((u) => ({
            id: u.id,
            interno: u.interno,
            proprietario: u.proprietario,
            pagamenti: pagamenti
              .filter((p) => p.unita_id === u.id)
              .map((p) => ({ id: p.id, pagato: p.pagato })),
          })),
        }
      })

      setCondomini(parsed)
    }

    readCondomini()
  }, [])

  useEffect(() => {
    const readCalendario = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        setImpegniOggi([])
        return
      }

      const { data } = await supabase
        .from("calendario_eventi")
        .select("id,titolo,data,ora,luogo,note")
        .eq("user_id", auth.user.id)

      const oggi = new Date().toISOString().slice(0, 10)
      const parsed = (data || []) as Evento[]
      setImpegniOggi(parsed.filter((e) => e.data === oggi))
    }

    readCalendario()
  }, [])

  const totaleCondomini = condomini.length

  const totaleUnita = useMemo(
    () => condomini.reduce((acc, c) => acc + c.unita.length, 0),
    [condomini],
  )

  const righeMorosita = useMemo<RigaMorosita[]>(
    () =>
      condomini.flatMap((c) =>
        c.unita
          .filter((u) => u.pagamenti.some((p) => !p.pagato))
          .map((u) => ({
            condominio: c.nome,
            indirizzo: c.indirizzo,
            interno: u.interno,
            proprietario: u.proprietario,
          })),
      ),
    [condomini],
  )

  const logout = async () => {
    await supabase.auth.signOut()
    router.push("/")
  }

  if (!ready) return null

  return (
    <div style={{ minHeight: "100vh", background: "#eef2ff", padding: 36 }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, color: "#0f172a" }}>Dashboard</h1>
          <p style={{ margin: "6px 0 0", color: "#475569" }}>Benvenuto {email}</p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => router.push("/condomini")}
            style={{
              background: "#2563eb",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Condomini
          </button>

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
            Pagamenti
          </button>

          <button
            onClick={() => router.push("/ripartizioni")}
            style={{
              background: "#0f766e",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Ripartizioni
          </button>

          <button
            onClick={() => router.push("/fiscale")}
            style={{
              background: "#b45309",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Fiscale
          </button>

          <button
            onClick={() => router.push("/calendario")}
            style={{
              background: "#0ea5a4",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Calendario
          </button>

          <button
            onClick={() => router.push("/comunicazioni")}
            style={{
              background: "#6d28d9",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Comunicazioni
          </button>

          <button
            onClick={() => router.push("/assistente")}
            style={{
              background: "#be123c",
              color: "white",
              border: "none",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Assistente
          </button>

          <button
            onClick={logout}
            style={{
              background: "white",
              color: "#ef4444",
              border: "1px solid #ef4444",
              borderRadius: 10,
              padding: "10px 14px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Logout
          </button>
        </div>
      </header>

      <section
        style={{
          display: "grid",
          gap: 16,
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        <article
          style={{
            background: "white",
            borderRadius: 14,
            padding: 18,
            boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Condomini</h3>
          <p style={{ marginBottom: 0, fontSize: 28, fontWeight: 800 }}>{totaleCondomini}</p>
        </article>

        <article
          style={{
            background: "white",
            borderRadius: 14,
            padding: 18,
            boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Unità totali</h3>
          <p style={{ marginBottom: 0, fontSize: 28, fontWeight: 800 }}>{totaleUnita}</p>
        </article>

        <article
          style={{
            background: "white",
            borderRadius: 14,
            padding: 18,
            boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Alert morosi</h3>
          <p
            style={{
              marginBottom: 0,
              fontSize: 28,
              fontWeight: 800,
              color: righeMorosita.length > 0 ? "#dc2626" : "#16a34a",
            }}
          >
            {righeMorosita.length}
          </p>
        </article>
      </section>

      <section
        style={{
          marginTop: 20,
          background: "white",
          borderRadius: 14,
          padding: 18,
          boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
        }}
      >
        <h3 style={{ marginTop: 0 }}>Impegni di oggi</h3>

        {impegniOggi.length === 0 ? (
          <p style={{ marginBottom: 0, color: "#475569" }}>Nessun impegno registrato per oggi.</p>
        ) : (
          impegniOggi.map((ev) => (
            <p key={ev.id} style={{ margin: "6px 0", color: "#0f172a" }}>
              • {ev.ora || "--:--"} — {ev.titolo}
              {ev.luogo ? ` (${ev.luogo})` : ""}
            </p>
          ))
        )}
      </section>

      <section
        style={{
          marginTop: 20,
          background: "white",
          borderRadius: 14,
          padding: 18,
          boxShadow: "0 8px 20px rgba(15,23,42,0.08)",
        }}
      >
        <h3 style={{ marginTop: 0 }}>Unità con pagamenti non saldati</h3>

        {righeMorosita.length === 0 ? (
          <p style={{ marginBottom: 0, color: "#16a34a" }}>
            Nessun alert: tutte le unità sono in regola ✅
          </p>
        ) : (
          righeMorosita.map((row) => (
            <p
              key={`${row.condominio}-${row.interno}-${row.proprietario}`}
              style={{ margin: "6px 0", color: "#b91c1c" }}
            >
              • {row.condominio} ({row.indirizzo}) — Interno {row.interno} · {row.proprietario}
            </p>
          ))
        )}
      </section>
    </div>
  )
}