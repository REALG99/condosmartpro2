"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getUserRole } from "./lib/roles"
import { supabase } from "./supabase"

export default function Home() {
  const router = useRouter()

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loginError, setLoginError] = useState("")
  const [resetMessage, setResetMessage] = useState("")

  const redirectByRole = useCallback(async () => {
    const role = await getUserRole()

    if (role === "condomino") {
      router.push("/area-condomino")
      return
    }

    router.push("/dashboard")
  }, [router])

  useEffect(() => {
    let mounted = true

    const checkSession = async () => {
      const { data } = await supabase.auth.getSession()

      if (mounted && data.session) {
        await redirectByRole()
      }
    }

    void checkSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session) {
        await redirectByRole()
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [redirectByRole])

  const login = async () => {
    setLoginError("")
    setResetMessage("")

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      setLoginError("Email o password non corretta")
      return
    }

    await redirectByRole()
  }

  const resetPassword = async () => {
    setLoginError("")
    setResetMessage("")

    if (!email.trim()) {
      setLoginError("Email o password non corretta")
      return
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email)

    if (error) {
      setLoginError("Email o password non corretta")
      return
    }

    setResetMessage("Controlla la tua email per reimpostare la password")
  }

  const register = async () => {
    await supabase.auth.signUp({
      email,
      password,
    })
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
        <h1 style={{ marginBottom: 30 }}>CondoSmart</h1>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{
            width: "100%",
            padding: 12,
            marginBottom: 15,
            borderRadius: 8,
            border: "1px solid #e2e8f0",
          }}
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{
            width: "100%",
            padding: 12,
            marginBottom: 20,
            borderRadius: 8,
            border: "1px solid #e2e8f0",
          }}
        />

        <button
          onClick={login}
          style={{
            width: "100%",
            padding: 12,
            borderRadius: 8,
            border: "none",
            background: "#2563eb",
            color: "white",
            marginBottom: 10,
          }}
        >
          Login
        </button>

        <button
          onClick={resetPassword}
          style={{
            background: "transparent",
            border: "none",
            color: "#2563eb",
            cursor: "pointer",
            padding: 0,
            marginBottom: 10,
          }}
        >
          Password dimenticata?
        </button>

        {loginError && <p style={{ marginTop: 0, marginBottom: 10, color: "#dc2626" }}>{loginError}</p>}
        {resetMessage && <p style={{ marginTop: 0, marginBottom: 10, color: "#16a34a" }}>{resetMessage}</p>}

        <button
          onClick={register}
          style={{
            width: "100%",
            padding: 12,
            borderRadius: 8,
            border: "1px solid #2563eb",
            background: "white",
            color: "#2563eb",
          }}
        >
          Registrati
        </button>
      </div>
    </div>
  )
}