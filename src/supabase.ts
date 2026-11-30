import { createClient } from '@supabase/supabase-js'

export const URL_SUPABASE: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://wnhcqwohgfdkmmueluyk.supabase.co'
export const CLE_SUPABASE: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_lx8vC2rJyEjG8W19XouCsA_ZyaRKJ9s'

export const supabase = createClient(URL_SUPABASE, CLE_SUPABASE)
