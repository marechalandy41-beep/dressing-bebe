// Tâche planifiée Vercel (une fois par jour) : réveille la base Supabase
// pour éviter la mise en pause après 7 jours d'inactivité (offre gratuite).
const URL_SUPABASE = process.env.VITE_SUPABASE_URL || 'https://wnhcqwohgfdkmmueluyk.supabase.co'
const CLE = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_lx8vC2rJyEjG8W19XouCsA_ZyaRKJ9s'

export default async function handler(req, res) {
  try {
    const r = await fetch(`${URL_SUPABASE}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const texte = await r.text()
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, statut: r.status, reponse: texte.slice(0, 200) })
  } catch (e) {
    res.status(500).json({ ok: false, erreur: String(e) })
  }
}
