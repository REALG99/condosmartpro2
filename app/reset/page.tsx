"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../supabase"

export default function ResetPage() {
  const router = useRouter()
  const [newPassword, setNewPassword] = useState("")
  const [message, setMessage] = useState("")

  const aggiornaPassword = async () => {
    if (!newPassword.trim()) return

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    if (error) {
      setMessage("Errore durante aggiornamento password")
      return
    }

    setMessage("Password aggiornata con successo")
    setTimeout(() => {
      router.push("/")
    }, 1200)
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#f8fafc",
      }}
    >
      <div
        style={{
          width: 400,
          background: "white",
          padding: 40,
          borderRadius: 12,
          boxShadow: "0 10px 30px rgba(0,0,0,0.05)",
        }}
      >
        <h1 style={{ marginBottom: 20 }}>Reset password</h1>

        <input
          type="password"
          placeholder="Nuova password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          style={{
            width: "100%",
            padding: 12,
            marginBottom: 12,
            borderRadius: 8,
            border: "1px solid #e2e8f0",
          }}
        />

        <button
          onClick={aggiornaPassword}
          style={{
            width: "100%",
            padding: 12,
            borderRadius: 8,
            border: "none",
            background: "#2563eb",
            color: "white",
          }}
        >
          Aggiorna password
        </button>

        {message && <p style={{ marginTop: 12 }}>{message}</p>}
      </div>
    </div>
  )
}
