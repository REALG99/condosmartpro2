import { createClient } from '@supabase/supabase-js'

const supabaseUrl = "https://yzzkemgjswhwcqmemdpu.supabase.co";
const supabaseKey = "sb_publishable_2a_vIVVxLZKevZqRuFnZkQ_TDVhPBoZ";

export const supabase = createClient(supabaseUrl, supabaseKey)