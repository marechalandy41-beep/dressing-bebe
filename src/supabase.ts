import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://wnhcqwohgfdkmmueluyk.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_lx8vC2rJyEjG8W19XouCsA_ZyaRKJ9s'

export const supabase = createClient(url, key)
