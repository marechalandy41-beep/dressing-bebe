import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export const TAILLES = ['Prématuré', 'Naissance', '1 mois', '3 mois', '6 mois', '9 mois', '12 mois', '18 mois', '24 mois']
export const CATEGORIES = [
  'Body manches longues', 'Body manches courtes', 'Pyjama / grenouillère', 'Brassière / gilet',
  'Pantalon', 'Haut / t-shirt', 'Ensemble', 'Chaussettes', 'Chaussons', 'Bonnet',
  'Gigoteuse', 'Combinaison / manteau', 'Bavoir', 'Autre',
]
const PROVENANCES: Record<string, string> = { achat: 'Acheté', cadeau: 'Cadeau', pret: 'Prêt / seconde main' }

type Foyer = { id: string; nom: string; prenom_bebe: string | null; date_prevue: string | null; saison: string | null; code_invitation: string }
type Vetement = { id: string; categorie: string; taille: string; description: string | null; quantite: number; provenance: string; offert_par: string | null; lave: boolean }
type Objectif = { categorie: string; taille: string; cible: number }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [pret, setPret] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setPret(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!pret) return <div className="centre">Chargement…</div>
  if (!session) return <Connexion />
  return <Accueil />
}

function Connexion() {
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('')
    const r = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password: mdp })
      : await supabase.auth.signUp({ email, password: mdp, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (r.error) setMsg(r.error.message)
    else if (mode === 'signup' && !r.data.session) setMsg('Compte créé ! Clique sur le lien reçu par e-mail, puis connecte-toi.')
  }
  return (
    <div className="page etroit">
      <h1 className="logo">👶 Dressing de bébé</h1>
      <p className="sous">Prépare la garde-robe de l'arrivée, taille par taille, à deux.</p>
      <form className="carte" onSubmit={go}>
        <input type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
        <input type="password" placeholder="Mot de passe (6 caractères min.)" value={mdp} onChange={e => setMdp(e.target.value)} minLength={6} required />
        <button disabled={busy}>{mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
        {msg && <p className="info">{msg}</p>}
        <button type="button" className="lien" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Pas encore de compte ? Inscription' : 'Déjà un compte ? Connexion'}
        </button>
      </form>
    </div>
  )
}

function Accueil() {
  const [foyer, setFoyer] = useState<Foyer | null | undefined>(undefined)
  async function charger() {
    const { data } = await supabase.from('foyers').select('*').order('created_at').limit(1)
    setFoyer(data && data.length ? (data[0] as Foyer) : null)
  }
  useEffect(() => { charger() }, [])
  if (foyer === undefined) return <div className="centre">Chargement…</div>
  if (foyer === null) return <CreerFoyer onOk={charger} />
  return <Dressing foyer={foyer} onFoyer={setFoyer} />
}

function CreerFoyer({ onOk }: { onOk: () => void }) {
  const [prenom, setPrenom] = useState('')
  const [date, setDate] = useState('')
  const [saison, setSaison] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  async function creer(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('creer_foyer', { p_nom: prenom ? `Dressing de ${prenom}` : 'Notre bébé', p_prenom: prenom, p_date: date || null, p_saison: saison })
    error ? setErr(error.message) : onOk()
  }
  async function rejoindre(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('rejoindre_foyer', { p_code: code })
    error ? setErr(error.message) : onOk()
  }
  return (
    <div className="page etroit">
      <h1 className="logo">Bienvenue 🍼</h1>
      <form className="carte" onSubmit={creer}>
        <h2>Créer le dressing</h2>
        <input placeholder="Prénom du bébé (facultatif)" value={prenom} onChange={e => setPrenom(e.target.value)} />
        <label>Date prévue d'arrivée<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <select value={saison} onChange={e => setSaison(e.target.value)}>
          <option value="">Saison de naissance…</option>
          {['Printemps', 'Été', 'Automne', 'Hiver'].map(s => <option key={s}>{s}</option>)}
        </select>
        <button>Créer</button>
      </form>
      <form className="carte" onSubmit={rejoindre}>
        <h2>Rejoindre l'autre parent</h2>
        <input placeholder="Code d'invitation (6 caractères)" value={code} onChange={e => setCode(e.target.value)} required />
        <button className="secondaire">Rejoindre</button>
      </form>
      {err && <p className="erreur">{err}</p>}
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </div>
  )
}

function joursAvant(d: string | null) {
  if (!d) return null
  return Math.ceil((new Date(d + 'T00:00:00').getTime() - Date.now()) / 86400000)
}

function Dressing({ foyer, onFoyer }: { foyer: Foyer; onFoyer: (f: Foyer) => void }) {
  const [onglet, setOnglet] = useState<'prep' | 'dressing' | 'reglages'>('prep')
  const [vetements, setVetements] = useState<Vetement[]>([])
  const [objectifs, setObjectifs] = useState<Objectif[]>([])
  const [ajout, setAjout] = useState<Partial<Vetement> | null>(null)

  async function charger() {
    const [v, o] = await Promise.all([
      supabase.from('vetements').select('*').eq('foyer_id', foyer.id).order('created_at', { ascending: false }),
      supabase.from('objectifs').select('categorie,taille,cible').eq('foyer_id', foyer.id),
    ])
    setVetements((v.data ?? []) as Vetement[]); setObjectifs((o.data ?? []) as Objectif[])
  }
  useEffect(() => {
    charger()
    const ch = supabase.channel('v-' + foyer.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vetements', filter: `foyer_id=eq.${foyer.id}` }, charger)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [foyer.id])

  const j = joursAvant(foyer.date_prevue)
  const total = vetements.reduce((s, v) => s + v.quantite, 0)
  return (
    <div className="page">
      <header className="entete">
        <div>
          <h1>{foyer.prenom_bebe ? `Le dressing de ${foyer.prenom_bebe}` : foyer.nom}</h1>
          <p className="sous">{total} pièce{total > 1 ? 's' : ''}{j !== null && (j > 0 ? ` · arrivée dans ${j} jour${j > 1 ? 's' : ''}` : j === 0 ? ' · c\'est le grand jour !' : ' · bébé est là 💛')}{foyer.saison ? ` · ${foyer.saison}` : ''}</p>
        </div>
      </header>
      <nav className="onglets">
        <button className={onglet === 'prep' ? 'actif' : ''} onClick={() => setOnglet('prep')}>Préparation</button>
        <button className={onglet === 'dressing' ? 'actif' : ''} onClick={() => setOnglet('dressing')}>Dressing</button>
        <button className={onglet === 'reglages' ? 'actif' : ''} onClick={() => setOnglet('reglages')}>Réglages</button>
      </nav>
      {onglet === 'prep' && <Preparation foyer={foyer} vetements={vetements} objectifs={objectifs} onChange={charger} onAjout={(c, t) => setAjout({ categorie: c, taille: t })} />}
      {onglet === 'dressing' && <Liste vetements={vetements} onChange={charger} onEdit={v => setAjout(v)} />}
      {onglet === 'reglages' && <Reglages foyer={foyer} onFoyer={onFoyer} />}
      {onglet !== 'reglages' && <button className="fab" onClick={() => setAjout({})}>＋</button>}
      {ajout && <Formulaire foyerId={foyer.id} init={ajout} onClose={() => setAjout(null)} onSaved={() => { setAjout(null); charger() }} />}
    </div>
  )
}

function Preparation({ foyer, vetements, objectifs, onChange, onAjout }: { foyer: Foyer; vetements: Vetement[]; objectifs: Objectif[]; onChange: () => void; onAjout: (c: string, t: string) => void }) {
  const taillesObj = TAILLES.filter(t => objectifs.some(o => o.taille === t))
  const [taille, setTaille] = useState(taillesObj[0] ?? 'Naissance')
  const [nouvelle, setNouvelle] = useState('')
  const possede = (c: string, t: string) => vetements.filter(v => v.categorie === c && v.taille === t).reduce((s, v) => s + v.quantite, 0)
  const lignes = objectifs.filter(o => o.taille === taille).sort((a, b) => CATEGORIES.indexOf(a.categorie) - CATEGORIES.indexOf(b.categorie))
  const cible = lignes.reduce((s, o) => s + o.cible, 0)
  const ok = lignes.reduce((s, o) => s + Math.min(o.cible, possede(o.categorie, taille)), 0)
  const pct = cible ? Math.round((ok / cible) * 100) : 0
  const aLaver = vetements.filter(v => v.taille === taille && !v.lave).reduce((s, v) => s + v.quantite, 0)

  async function setCible(c: string, n: number) {
    if (n <= 0) await supabase.from('objectifs').delete().match({ foyer_id: foyer.id, categorie: c, taille })
    else await supabase.from('objectifs').upsert({ foyer_id: foyer.id, categorie: c, taille, cible: n })
    onChange()
  }
  const dispo = CATEGORIES.filter(c => !lignes.some(l => l.categorie === c))

  return (
    <section>
      <div className="puces">
        {TAILLES.map(t => <button key={t} className={t === taille ? 'puce actif' : 'puce'} onClick={() => setTaille(t)}>{t}</button>)}
      </div>
      <div className="carte">
        <div className="progres-titre"><strong>{taille}</strong><span>{ok}/{cible} · {pct}%</span></div>
        <div className="barre"><div style={{ width: pct + '%' }} /></div>
        {aLaver > 0 && <p className="info">🧺 {aLaver} pièce{aLaver > 1 ? 's' : ''} encore à laver dans cette taille</p>}
      </div>
      {lignes.length === 0 && <p className="vide">Aucun objectif pour cette taille. Ajoute une catégorie ci-dessous.</p>}
      <ul className="liste">
        {lignes.map(o => {
          const p = possede(o.categorie, taille)
          const fini = p >= o.cible
          return (
            <li key={o.categorie} className={fini ? 'fini' : ''}>
              <div className="ligne-txt">
                <span>{fini ? '✅' : '⬜️'} {o.categorie}</span>
                <small>{p} / {o.cible}{!fini && ` · manque ${o.cible - p}`}</small>
              </div>
              <div className="stepper">
                <button onClick={() => setCible(o.categorie, o.cible - 1)}>−</button>
                <button onClick={() => setCible(o.categorie, o.cible + 1)}>+</button>
                <button className="ajout" onClick={() => onAjout(o.categorie, taille)}>J'en ai</button>
              </div>
            </li>
          )
        })}
      </ul>
      {dispo.length > 0 && (
        <div className="ajout-cat">
          <select value={nouvelle} onChange={e => setNouvelle(e.target.value)}>
            <option value="">Ajouter une catégorie à prévoir…</option>
            {dispo.map(c => <option key={c}>{c}</option>)}
          </select>
          <button disabled={!nouvelle} onClick={() => { setCible(nouvelle, 1); setNouvelle('') }}>Ajouter</button>
        </div>
      )}
    </section>
  )
}

function Liste({ vetements, onChange, onEdit }: { vetements: Vetement[]; onChange: () => void; onEdit: (v: Vetement) => void }) {
  const [filtre, setFiltre] = useState('')
  const [q, setQ] = useState('')
  const liste = useMemo(() => vetements.filter(v => (!filtre || v.taille === filtre) &&
    (!q || `${v.categorie} ${v.description ?? ''} ${v.offert_par ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [vetements, filtre, q])
  const groupes = TAILLES.map(t => ({ t, items: liste.filter(v => v.taille === t) })).filter(g => g.items.length)

  async function toggleLave(v: Vetement) { await supabase.from('vetements').update({ lave: !v.lave }).eq('id', v.id); onChange() }
  async function qte(v: Vetement, d: number) {
    if (v.quantite + d <= 0) { if (confirm('Supprimer cet article ?')) await supabase.from('vetements').delete().eq('id', v.id) }
    else await supabase.from('vetements').update({ quantite: v.quantite + d }).eq('id', v.id)
    onChange()
  }
  return (
    <section>
      <div className="filtres">
        <input placeholder="Rechercher…" value={q} onChange={e => setQ(e.target.value)} />
        <select value={filtre} onChange={e => setFiltre(e.target.value)}>
          <option value="">Toutes tailles</option>
          {TAILLES.map(t => <option key={t}>{t}</option>)}
        </select>
      </div>
      {groupes.length === 0 && <p className="vide">Rien ici pour l'instant. Appuie sur ＋ pour ajouter un vêtement.</p>}
      {groupes.map(g => (
        <div key={g.t}>
          <h3 className="groupe">{g.t} <small>({g.items.reduce((s, v) => s + v.quantite, 0)})</small></h3>
          <ul className="liste">
            {g.items.map(v => (
              <li key={v.id}>
                <div className="ligne-txt" onClick={() => onEdit(v)}>
                  <span>{v.categorie}{v.description ? ` — ${v.description}` : ''}</span>
                  <small>{PROVENANCES[v.provenance] ?? v.provenance}{v.offert_par ? ` · ${v.offert_par}` : ''}</small>
                </div>
                <div className="stepper">
                  <button className={v.lave ? 'lave oui' : 'lave'} title="Lavé" onClick={() => toggleLave(v)}>{v.lave ? '🫧' : '🧺'}</button>
                  <button onClick={() => qte(v, -1)}>−</button>
                  <span className="qte">{v.quantite}</span>
                  <button onClick={() => qte(v, 1)}>+</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function Formulaire({ foyerId, init, onClose, onSaved }: { foyerId: string; init: Partial<Vetement>; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<Partial<Vetement>>({ categorie: CATEGORIES[0], taille: 'Naissance', quantite: 1, provenance: 'achat', lave: false, ...init })
  const [err, setErr] = useState('')
  const set = (k: keyof Vetement, val: unknown) => setV(p => ({ ...p, [k]: val }))
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const row = { foyer_id: foyerId, categorie: v.categorie, taille: v.taille, description: v.description || null, quantite: v.quantite ?? 1, provenance: v.provenance, offert_par: v.provenance === 'achat' ? null : (v.offert_par || null), lave: !!v.lave }
    const { error } = v.id ? await supabase.from('vetements').update(row).eq('id', v.id) : await supabase.from('vetements').insert(row)
    error ? setErr(error.message) : onSaved()
  }
  async function suppr() {
    if (!v.id || !confirm('Supprimer cet article ?')) return
    await supabase.from('vetements').delete().eq('id', v.id); onSaved()
  }
  return (
    <div className="modal" onClick={onClose}>
      <form className="carte feuille" onClick={e => e.stopPropagation()} onSubmit={save}>
        <h2>{v.id ? 'Modifier' : 'Ajouter un vêtement'}</h2>
        <select value={v.categorie} onChange={e => set('categorie', e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
        <div className="puces">{TAILLES.map(t => <button type="button" key={t} className={v.taille === t ? 'puce actif' : 'puce'} onClick={() => set('taille', t)}>{t}</button>)}</div>
        <input placeholder="Description (couleur, marque…)" value={v.description ?? ''} onChange={e => set('description', e.target.value)} />
        <label>Quantité<input type="number" min={1} value={v.quantite} onChange={e => set('quantite', Math.max(1, +e.target.value))} /></label>
        <div className="puces">{Object.entries(PROVENANCES).map(([k, l]) => <button type="button" key={k} className={v.provenance === k ? 'puce actif' : 'puce'} onClick={() => set('provenance', k)}>{l}</button>)}</div>
        {v.provenance !== 'achat' && <input placeholder={v.provenance === 'cadeau' ? 'Offert par…' : 'Prêté par…'} value={v.offert_par ?? ''} onChange={e => set('offert_par', e.target.value)} />}
        <label className="check"><input type="checkbox" checked={!!v.lave} onChange={e => set('lave', e.target.checked)} /> Déjà lavé</label>
        {err && <p className="erreur">{err}</p>}
        <div className="actions">
          {v.id && <button type="button" className="danger" onClick={suppr}>Supprimer</button>}
          <button type="button" className="secondaire" onClick={onClose}>Annuler</button>
          <button>Enregistrer</button>
        </div>
      </form>
    </div>
  )
}

function Reglages({ foyer, onFoyer }: { foyer: Foyer; onFoyer: (f: Foyer) => void }) {
  const [f, setF] = useState(foyer)
  const [ok, setOk] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const { data, error } = await supabase.from('foyers').update({ prenom_bebe: f.prenom_bebe || null, date_prevue: f.date_prevue || null, saison: f.saison || null }).eq('id', f.id).select().single()
    if (!error && data) { onFoyer(data as Foyer); setOk('Enregistré ✔') }
  }
  return (
    <section>
      <div className="carte">
        <h2>Inviter l'autre parent</h2>
        <p>Il/elle crée son compte puis saisit ce code :</p>
        <div className="code">{foyer.code_invitation}</div>
        <button className="secondaire" onClick={() => navigator.clipboard?.writeText(foyer.code_invitation)}>Copier le code</button>
      </div>
      <form className="carte" onSubmit={save}>
        <h2>Bébé</h2>
        <input placeholder="Prénom" value={f.prenom_bebe ?? ''} onChange={e => setF({ ...f, prenom_bebe: e.target.value })} />
        <label>Date prévue<input type="date" value={f.date_prevue ?? ''} onChange={e => setF({ ...f, date_prevue: e.target.value })} /></label>
        <select value={f.saison ?? ''} onChange={e => setF({ ...f, saison: e.target.value })}>
          <option value="">Saison…</option>
          {['Printemps', 'Été', 'Automne', 'Hiver'].map(s => <option key={s}>{s}</option>)}
        </select>
        <button>Enregistrer</button>
        {ok && <p className="info">{ok}</p>}
      </form>
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </section>
  )
}
