import { supabase } from "../supabase"

export type UserRole = "admin" | "condomino"

type UtenteRow = {
  role: UserRole | null
}

export const getUserRole = async (): Promise<UserRole> => {
  const { data } = await supabase.auth.getUser()
  const user = data.user

  if (!user) return "admin"

  const metadataRole = user.user_metadata?.role
  if (metadataRole === "admin" || metadataRole === "condomino") {
    return metadataRole
  }

  const { data: row } = await supabase
    .from("utenti")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle<UtenteRow>()

  if (row?.role === "condomino") return "condomino"
  return "admin"
}
