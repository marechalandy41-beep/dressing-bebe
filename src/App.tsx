import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Equipement from './Equipement'

export const TAILLES = ['Prématuré', 'Naissance', '1 mois', '3 mois', '6 mois', '9 mois', '12 mois', '18 mois', '24 mois', 'Taille unique']
export const CATEGORIES = [
  'Body manches longues', 'Body manches courtes', 'Pyjama / grenouillère', 'Brassière / gilet',
  'Pantalon', 'Haut / t-shirt', 'Ensemble', 'Chaussettes', 'Chaussons', 'Bonnet',
  'Gigoteuse', "Nid d'ange", 'Combinaison / manteau', 'Bavoir', 'Autre',
]
const SAISONS = ['Printemps', 'Été', 'Automne', 'Hiver']
const PROVENANCES: Record<string, string> = { achat: 'Acheté', cadeau: 'Cadeau', pret: 'Prêt / seconde main' }


// Quantités recommandées (synthèse des listes de maternités et guides de trousseau :
// Elsan, MAIF, Greenweez, Gambin…), ajustées selon la saison où la taille sera portée.
const MOIS_PORT: Record<string, number> = { 'Prématuré': 0, 'Naissance': 0, '1 mois': 1, '3 mois': 2, '6 mois': 4, '9 mois': 7, '12 mois': 10, '18 mois': 14, '24 mois': 20 }
function saisonDuMois(m: number) { return [11, 0, 1].includes(m) ? 'Hiver' : m <= 4 ? 'Printemps' : m <= 7 ? 'Été' : 'Automne' }
export function saisonPour(enfant: { date_prevue: string | null; saison: string | null }, taille: string) {
  if (enfant.date_prevue) {
    const d = new Date(enfant.date_prevue + 'T00:00:00')
    d.setMonth(d.getMonth() + (MOIS_PORT[taille] ?? 0))
    return saisonDuMois(d.getMonth())
  }
  return enfant.saison || 'Printemps'
}
export function recommandation(taille: string, saison: string): Record<string, number> {
  const froid = saison === 'Hiver' || saison === 'Automne'
  const chaud = saison === 'Été'
  const base: Record<string, [number, number, number, number, number, number, number, number]> = {
    //             bodies pyj brass chaus bonnet gigot bavoir ensembles
    'Prématuré': [4, 4, 2, 3, 1, 1, 2, 0],
    'Naissance': [5, 5, 2, 4, 2, 1, 3, 0],
    '1 mois':    [8, 6, 2, 5, 1, 2, 5, 1],
    '3 mois':    [10, 7, 2, 5, 1, 2, 6, 2],
    '6 mois':    [12, 8, 2, 6, 1, 2, 8, 3],
    '9 mois':    [12, 8, 2, 6, 1, 2, 8, 3],
    '12 mois':   [10, 7, 2, 6, 1, 2, 6, 4],
    '18 mois':   [8, 6, 2, 6, 1, 2, 4, 4],
    '24 mois':   [8, 6, 2, 6, 1, 2, 4, 4],
  }
  const [bodies, pyj, brass, chaus, bonnet, gig, bav, ens] = base[taille] ?? base['3 mois']
  const mc = chaud ? Math.round(bodies * 0.6) : froid ? 0 : Math.round(bodies * 0.3)
  const r: Record<string, number> = {
    'Body manches longues': bodies - mc,
    'Body manches courtes': mc,
    'Pyjama / grenouillère': pyj,
    'Brassière / gilet': chaud ? 1 : brass,
    'Chaussettes': chaud ? Math.max(2, chaus - 2) : chaus,
    'Bonnet': froid ? Math.max(bonnet, 2) : 1,
    'Gigoteuse': gig,
    'Bavoir': bav,
    'Ensemble': ens,
  }
  if (froid && taille !== 'Prématuré') r['Combinaison / manteau'] = 1
  if (froid && MOIS_PORT[taille] >= 1) r['Chaussons'] = 1
  if (MOIS_PORT[taille] >= 4) { r['Pantalon'] = 3; r['Haut / t-shirt'] = chaud ? 4 : 3 }
  return Object.fromEntries(Object.entries(r).filter(([, n]) => n > 0))
}

type Foyer = { id: string; nom: string; code_invitation: string }
type Enfant = { id: string; foyer_id: string; prenom: string; date_prevue: string | null; saison: string | null }
type Vetement = { id: string; enfant_id: string; categorie: string; taille: string; description: string | null; quantite: number; provenance: string; offert_par: string | null; lave: boolean; photo_path: string | null }
type Objectif = { categorie: string; taille: string; cible: number }

const memo = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } },
}

// Compresse la photo avant envoi : 1024 px max, JPEG, qualité baissée jusqu'à passer sous ~200 Ko
async function compresser(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => createImageBitmap(file)).catch(() => null)
  if (!img) return file
  const max = 1024
  const r = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  img.close?.()
  const enJpeg = (q: number) => new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', q))
  let meilleur: Blob | null = null
  for (const q of [0.72, 0.6, 0.5, 0.4]) {
    const b = await enJpeg(q)
    if (b) meilleur = b
    if (b && b.size <= 200 * 1024) break
  }
  return meilleur ?? file
}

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
  return <Accueil key={session.user.id} />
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
      <p className="sous">Prépare la garde-robe de tes enfants, taille par taille, à deux.</p>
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
  const [enfants, setEnfants] = useState<Enfant[]>([])
  const [enfantId, setEnfantIdState] = useState<string | null>(memo.get('enfant'))
  const setEnfantId = (id: string) => { setEnfantIdState(id); memo.set('enfant', id) }

  async function chargerEnfants(fid: string) {
    const { data } = await supabase.from('enfants').select('*').eq('foyer_id', fid).order('created_at')
    setEnfants((data ?? []) as Enfant[])
  }
  async function charger() {
    await supabase.rpc('accepter_invitations')
    const { data } = await supabase.from('foyers').select('*').order('created_at').limit(1)
    const f = data && data.length ? (data[0] as Foyer) : null
    if (f) await chargerEnfants(f.id)
    setFoyer(f)
  }
  useEffect(() => { charger() }, [])

  if (foyer === undefined) return <div className="centre">Chargement…</div>
  if (foyer === null) return <CreerFoyer onOk={charger} />
  if (enfants.length === 0) return (
    <div className="page etroit">
      <h1 className="logo">Premier dressing 🍼</h1>
      <EnfantForm foyerId={foyer.id} onSaved={async e => { await chargerEnfants(foyer.id); setEnfantId(e.id) }} />
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </div>
  )
  const enfant = enfants.find(e => e.id === enfantId) ?? enfants[0]
  return <Dressing foyer={foyer} enfants={enfants} enfant={enfant} choisir={setEnfantId} rechargerEnfants={() => chargerEnfants(foyer.id)} />
}

function CreerFoyer({ onOk }: { onOk: () => void }) {
  const [prenom, setPrenom] = useState('')
  const [date, setDate] = useState('')
  const [saison, setSaison] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  async function creer(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('creer_foyer', { p_prenom: prenom, p_date: date || null, p_saison: saison })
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
        <h2>Créer le premier dressing</h2>
        <input placeholder="Prénom de l'enfant (facultatif)" value={prenom} onChange={e => setPrenom(e.target.value)} />
        <label>Date prévue d'arrivée<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <select value={saison} onChange={e => setSaison(e.target.value)}>
          <option value="">Saison de naissance…</option>
          {SAISONS.map(s => <option key={s}>{s}</option>)}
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

function EnfantForm({ foyerId, init, onSaved, onCancel }: { foyerId: string; init?: Enfant; onSaved: (e: Enfant) => void; onCancel?: () => void }) {
  const [prenom, setPrenom] = useState(init?.prenom ?? '')
  const [date, setDate] = useState(init?.date_prevue ?? '')
  const [saison, setSaison] = useState(init?.saison ?? '')
  const [msg, setMsg] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const row = { foyer_id: foyerId, prenom: prenom.trim() || 'Bébé', date_prevue: date || null, saison: saison || null }
    const r = init
      ? await supabase.from('enfants').update(row).eq('id', init.id).select().single()
      : await supabase.from('enfants').insert(row).select().single()
    if (r.error) setMsg(r.error.message)
    else { if (init) setMsg('Enregistré ✔'); onSaved(r.data as Enfant) }
  }
  return (
    <form className="carte" onSubmit={save}>
      <h2>{init ? 'Enfant' : 'Nouvel enfant'}</h2>
      <input placeholder="Prénom" value={prenom} onChange={e => setPrenom(e.target.value)} />
      <label>Date de naissance (prévue ou réelle)<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <select value={saison} onChange={e => setSaison(e.target.value)}>
        <option value="">Saison…</option>
        {SAISONS.map(s => <option key={s}>{s}</option>)}
      </select>
      <div className="actions">
        {onCancel && <button type="button" className="secondaire" onClick={onCancel}>Annuler</button>}
        <button>{init ? 'Enregistrer' : 'Créer le dressing'}</button>
      </div>
      {msg && <p className="info">{msg}</p>}
    </form>
  )
}

function joursAvant(d: string | null) {
  if (!d) return null
  return Math.ceil((new Date(d + 'T00:00:00').getTime() - Date.now()) / 86400000)
}

function Dressing({ foyer, enfants, enfant, choisir, rechargerEnfants }: { foyer: Foyer; enfants: Enfant[]; enfant: Enfant; choisir: (id: string) => void; rechargerEnfants: () => Promise<void> }) {
  const [onglet, setOnglet] = useState<'prep' | 'dressing' | 'equip' | 'reglages'>('prep')
  const [vetements, setVetements] = useState<Vetement[]>([])
  const [objectifs, setObjectifs] = useState<Objectif[]>([])
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [ajout, setAjout] = useState<Partial<Vetement> | null>(null)
  const [nouvelEnfant, setNouvelEnfant] = useState(false)
  const [zoom, setZoom] = useState<string | null>(null)
  const [perso, setPerso] = useState<string[]>([])
  const categories = useMemo(() => {
    const base = CATEGORIES.filter(c => c !== 'Autre')
    return [...base, ...perso.filter(p => !base.includes(p)), 'Autre']
  }, [perso])
  async function chargerPerso() {
    const { data } = await supabase.from('categories_perso').select('nom').eq('foyer_id', foyer.id).order('created_at')
    setPerso((data ?? []).map(d => d.nom as string))
  }
  useEffect(() => { chargerPerso() }, [foyer.id])
  async function nouvelleCategorie(): Promise<string | null> {
    const nom = prompt('Nom de la nouvelle catégorie (ex : Nid d\'ange, Turbulette, Robe…)')?.trim()
    if (!nom) return null
    if (!categories.includes(nom)) {
      const { error } = await supabase.from('categories_perso').insert({ foyer_id: foyer.id, nom })
      if (error && error.code !== '23505') { alert(error.message); return null }
      await chargerPerso()
    }
    return nom
  }

  async function charger() {
    const [v, o] = await Promise.all([
      supabase.from('vetements').select('*').eq('enfant_id', enfant.id).order('created_at', { ascending: false }),
      supabase.from('objectifs').select('categorie,taille,cible').eq('enfant_id', enfant.id),
    ])
    const vs = (v.data ?? []) as Vetement[]
    setVetements(vs); setObjectifs((o.data ?? []) as Objectif[])
    const chemins = vs.map(x => x.photo_path).filter((p): p is string => !!p)
    if (chemins.length) {
      const { data } = await supabase.storage.from('photos').createSignedUrls(chemins, 3600)
      const m: Record<string, string> = {}
      data?.forEach(d => { if (d.path && d.signedUrl) m[d.path] = d.signedUrl })
      setPhotos(m)
    } else setPhotos({})
  }
  useEffect(() => {
    charger()
    const ch = supabase.channel('v-' + enfant.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vetements', filter: `enfant_id=eq.${enfant.id}` }, charger)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [enfant.id])

  const j = joursAvant(enfant.date_prevue)
  const total = vetements.reduce((s, v) => s + v.quantite, 0)
  return (
    <div className="page">
      <div className="puces enfants">
        {enfants.map(e => <button key={e.id} className={e.id === enfant.id ? 'puce actif' : 'puce'} onClick={() => choisir(e.id)}>{e.prenom}</button>)}
        <button className="puce plus" onClick={() => setNouvelEnfant(true)}>＋ Enfant</button>
      </div>
      <header className="entete">
        <h1>Le dressing de {enfant.prenom}</h1>
        <p className="sous">{total} pièce{total > 1 ? 's' : ''}{j !== null && (j > 0 ? ` · arrivée dans ${j} jour${j > 1 ? 's' : ''}` : j === 0 ? ' · c\'est le grand jour !' : '')}{enfant.saison ? ` · ${enfant.saison}` : ''}</p>
      </header>
      <nav className="onglets">
        <button className={onglet === 'prep' ? 'actif' : ''} onClick={() => setOnglet('prep')}>Préparation</button>
        <button className={onglet === 'dressing' ? 'actif' : ''} onClick={() => setOnglet('dressing')}>Dressing</button>
        <button className={onglet === 'equip' ? 'actif' : ''} onClick={() => setOnglet('equip')}>Équipement</button>
        <button className={onglet === 'reglages' ? 'actif' : ''} onClick={() => setOnglet('reglages')}>Réglages</button>
      </nav>
      {onglet === 'prep' && <Preparation categories={categories} nouvelleCategorie={nouvelleCategorie} enfant={enfant} vetements={vetements} objectifs={objectifs} onChange={charger} onAjout={(c, t) => setAjout({ categorie: c, taille: t })} />}
      {onglet === 'dressing' && <Liste categories={categories} enfant={enfant} vetements={vetements} photos={photos} onChange={charger} onEdit={v => setAjout(v)} onAjout={(c, t) => setAjout({ categorie: c, taille: t ?? 'Naissance' })} onZoom={setZoom} />}
      {onglet === 'equip' && <Equipement enfant={enfant} saison={saisonPour(enfant, 'Naissance')} />}
      {onglet === 'reglages' && <Reglages foyer={foyer} enfant={enfant} nbEnfants={enfants.length} rechargerEnfants={rechargerEnfants} />}
      {(onglet === 'prep' || onglet === 'dressing') && <button className="fab" onClick={() => setAjout({})}>＋</button>}
      {ajout && <Formulaire categories={categories} nouvelleCategorie={nouvelleCategorie} enfant={enfant} init={ajout} photoUrl={ajout.photo_path ? photos[ajout.photo_path] : undefined} onClose={() => setAjout(null)} onSaved={() => { setAjout(null); charger() }} />}
      {nouvelEnfant && (
        <div className="modal" onClick={() => setNouvelEnfant(false)}>
          <div className="feuille-wrap" onClick={e => e.stopPropagation()}>
            <EnfantForm foyerId={foyer.id} onCancel={() => setNouvelEnfant(false)} onSaved={async e => { await rechargerEnfants(); choisir(e.id); setNouvelEnfant(false); setOnglet('prep') }} />
          </div>
        </div>
      )}
      {zoom && <div className="modal zoom" onClick={() => setZoom(null)}><img src={zoom} alt="" /></div>}
    </div>
  )
}

function Preparation({ categories, nouvelleCategorie, enfant, vetements, objectifs, onChange, onAjout }: { categories: string[]; nouvelleCategorie: () => Promise<string | null>; enfant: Enfant; vetements: Vetement[]; objectifs: Objectif[]; onChange: () => void; onAjout: (c: string, t: string) => void }) {
  const [taille, setTaille] = useState('Naissance')
  const [nouvelle, setNouvelle] = useState('')
  const possede = (c: string, t: string) => vetements.filter(v => v.categorie === c && v.taille === t).reduce((s, v) => s + v.quantite, 0)
  const lignes = objectifs.filter(o => o.taille === taille).sort((a, b) => categories.indexOf(a.categorie) - categories.indexOf(b.categorie))
  const cible = lignes.reduce((s, o) => s + o.cible, 0)
  const ok = lignes.reduce((s, o) => s + Math.min(o.cible, possede(o.categorie, taille)), 0)
  const pct = cible ? Math.round((ok / cible) * 100) : 0
  const aLaver = vetements.filter(v => v.taille === taille && !v.lave).reduce((s, v) => s + v.quantite, 0)

  async function setCible(c: string, n: number) {
    if (n <= 0) await supabase.from('objectifs').delete().match({ enfant_id: enfant.id, categorie: c, taille })
    else await supabase.from('objectifs').upsert({ foyer_id: enfant.foyer_id, enfant_id: enfant.id, categorie: c, taille, cible: n })
    onChange()
  }
  const dispo = categories.filter(c => !lignes.some(l => l.categorie === c))
  const saisonT = saisonPour(enfant, taille)
  async function remplir() {
    const reco = recommandation(taille, saisonT)
    const resume = Object.entries(reco).map(([c, n]) => `${n} × ${c}`).join('\n')
    if (!confirm(`Liste recommandée pour ${taille} (porté en ${saisonT.toLowerCase()}) :\n\n${resume}\n\nRemplacer la liste de cette taille ?`)) return
    await supabase.from('objectifs').delete().match({ enfant_id: enfant.id, taille })
    await supabase.from('objectifs').insert(Object.entries(reco).map(([categorie, cible]) => ({ foyer_id: enfant.foyer_id, enfant_id: enfant.id, categorie, taille, cible })))
    onChange()
  }

  return (
    <section>
      <div className="puces">
        {TAILLES.map(t => <button key={t} className={t === taille ? 'puce actif' : 'puce'} onClick={() => setTaille(t)}>{t}</button>)}
      </div>
      <div className="carte">
        <div className="progres-titre"><strong>{taille}</strong><span>{ok}/{cible} · {pct}%</span></div>
        <div className="barre"><div style={{ width: pct + '%' }} /></div>
        {aLaver > 0 && <p className="info">🧺 {aLaver} pièce{aLaver > 1 ? 's' : ''} encore à laver dans cette taille</p>}
        {taille !== 'Taille unique' && <>
          <button className="secondaire" onClick={remplir}>✨ Liste recommandée pour {taille}</button>
          <small className="note">D'après les listes des maternités, adaptée à la saison où cette taille sera portée ({saisonT.toLowerCase()}).</small>
        </>}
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
      {(
        <div className="ajout-cat">
          <select value={nouvelle} onChange={async e => {
            if (e.target.value === '__new__') { const n = await nouvelleCategorie(); if (n) setNouvelle(n) }
            else setNouvelle(e.target.value)
          }}>
            <option value="">Ajouter une catégorie à prévoir…</option>
            {dispo.map(c => <option key={c}>{c}</option>)}
            {nouvelle && !dispo.includes(nouvelle) && <option>{nouvelle}</option>}
            <option value="__new__">＋ Créer une nouvelle catégorie…</option>
          </select>
          <button disabled={!nouvelle} onClick={() => { setCible(nouvelle, 1); setNouvelle('') }}>Ajouter</button>
        </div>
      )}
    </section>
  )
}

async function supprimerVetement(v: Vetement) {
  if (v.photo_path) await supabase.storage.from('photos').remove([v.photo_path])
  await supabase.from('vetements').delete().eq('id', v.id)
}

async function envoyerPhoto(foyerId: string, f: File) {
  const blob = await compresser(f)
  const chemin = `${foyerId}/${crypto.randomUUID()}.jpg`
  const up = await supabase.storage.from('photos').upload(chemin, blob, { contentType: 'image/jpeg' })
  if (up.error) throw up.error
  return chemin
}

function Liste({ categories, enfant, vetements, photos, onChange, onEdit, onAjout, onZoom }: { categories: string[]; enfant: Enfant; vetements: Vetement[]; photos: Record<string, string>; onChange: () => void; onEdit: (v: Vetement) => void; onAjout: (c: string, t?: string) => void; onZoom: (u: string) => void }) {
  const [filtre, setFiltre] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState<string | null>(null)
  const liste = useMemo(() => vetements.filter(v => (!filtre || v.taille === filtre) &&
    (!q || `${v.categorie} ${v.description ?? ''} ${v.offert_par ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [vetements, filtre, q])
  const nb = (vs: Vetement[]) => vs.reduce((s, v) => s + v.quantite, 0)

  async function toggleLave(v: Vetement) { await supabase.from('vetements').update({ lave: !v.lave }).eq('id', v.id); onChange() }
  async function photoRapide(v: Vetement, f: File | undefined) {
    if (!f) return
    setEnvoi(v.id)
    try {
      const chemin = await envoyerPhoto(enfant.foyer_id, f)
      await supabase.from('vetements').update({ photo_path: chemin }).eq('id', v.id)
      onChange()
    } catch (e) { alert('Photo : ' + (e as Error).message) }
    setEnvoi(null)
  }

  const filtres = (
    <div className="filtres">
      <input placeholder="Rechercher…" value={q} onChange={e => setQ(e.target.value)} />
      <select value={filtre} onChange={e => setFiltre(e.target.value)}>
        <option value="">Toutes tailles</option>
        {TAILLES.map(t => <option key={t}>{t}</option>)}
      </select>
    </div>
  )

  if (cat) {
    const items = liste.filter(v => v.categorie === cat)
    const groupes = TAILLES.map(t => ({ t, items: items.filter(v => v.taille === t) })).filter(g => g.items.length)
    return (
      <section>
        <button className="retour" onClick={() => setCat(null)}>‹ Toutes les catégories</button>
        <h2 className="titre-cat">{cat} <small>({nb(items)})</small></h2>
        {filtres}
        {groupes.length === 0 && <p className="vide">Aucune pièce ici.</p>}
        {groupes.map(g => (
          <div key={g.t}>
            <h3 className="groupe">{g.t} <small>({nb(g.items)})</small></h3>
            <div className="grille">
              {g.items.map(v => {
                const url = v.photo_path ? photos[v.photo_path] : undefined
                return (
                  <div key={v.id} className="piece">
                    {url
                      ? <img src={url} alt="" onClick={() => onZoom(url)} />
                      : <div className="piece-photo">{envoi === v.id ? <span>Envoi…</span> : <>
                          <label>📷<span>Photo</span><input type="file" accept="image/*" capture="environment" hidden onChange={e => photoRapide(v, e.target.files?.[0])} /></label>
                          <label>🖼️<span>Galerie</span><input type="file" accept="image/*" hidden onChange={e => photoRapide(v, e.target.files?.[0])} /></label>
                        </>}</div>}
                    <div className="piece-txt" onClick={() => onEdit(v)}>
                      <span>{v.description || v.categorie}{v.quantite > 1 ? ` · lot de ${v.quantite}` : ''}</span>
                      <small>{PROVENANCES[v.provenance] ?? v.provenance}{v.offert_par ? ` · ${v.offert_par}` : ''}</small>
                    </div>
                    <button className={v.lave ? 'etiquette lave' : 'etiquette'} onClick={() => toggleLave(v)}>{v.lave ? 'Lavé ✓' : 'À laver'}</button>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        <button className="secondaire plein" onClick={() => onAjout(cat, filtre || undefined)}>＋ Ajouter des {cat.toLowerCase()}</button>
      </section>
    )
  }

  const toutes = [...categories, ...vetements.map(v => v.categorie).filter(c => !categories.includes(c))]
  const cats = [...new Set(toutes)].map(c => ({ c, items: liste.filter(v => v.categorie === c) })).filter(x => x.items.length)
  return (
    <section>
      {filtres}
      {cats.length === 0 && <p className="vide">Rien ici pour l'instant. Appuie sur ＋ pour ajouter un vêtement.</p>}
      <ul className="liste">
        {cats.map(({ c, items }) => {
          const vignettes = items.map(v => v.photo_path && photos[v.photo_path]).filter((u): u is string => !!u).slice(0, 3)
          const tailles = TAILLES.map(t => ({ t, n: nb(items.filter(v => v.taille === t)) })).filter(x => x.n).map(x => `${x.n} en ${x.t}`).join(' · ')
          const aLaver = nb(items.filter(v => !v.lave))
          return (
            <li key={c} className="cat" onClick={() => setCat(c)}>
              <div className="pile">{vignettes.length ? vignettes.map((u, i) => <img key={i} src={u} alt="" />) : <span>👕</span>}</div>
              <div className="ligne-txt">
                <span><strong>{c}</strong> <small>({nb(items)})</small></span>
                <small>{tailles}{aLaver ? ` · ${aLaver} à laver` : ''}</small>
              </div>
              <span className="chevron">›</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Formulaire({ categories, nouvelleCategorie, enfant, init, photoUrl, onClose, onSaved }: { categories: string[]; nouvelleCategorie: () => Promise<string | null>; enfant: Enfant; init: Partial<Vetement>; photoUrl?: string; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<Partial<Vetement>>({ categorie: CATEGORIES[0], taille: 'Naissance', quantite: 1, provenance: 'achat', lave: false, ...init })
  const [fichier, setFichier] = useState<File | null>(null)
  const [apercu, setApercu] = useState<string | undefined>(photoUrl)
  const [retirer, setRetirer] = useState(false)
  const [separer, setSeparer] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof Vetement, val: unknown) => setV(p => ({ ...p, [k]: val }))

  function choisirPhoto(f: File | undefined) {
    if (!f) return
    setFichier(f); setRetirer(false); setApercu(URL.createObjectURL(f))
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const nbPieces = Number(v.quantite) || 0
    if (nbPieces < 1) { setErr('Indique une quantité d\'au moins 1.'); return }
    setBusy(true)
    let photo_path = v.photo_path ?? null
    const ancienne = init.photo_path ?? null
    if (fichier) {
      try { photo_path = await envoyerPhoto(enfant.foyer_id, fichier) }
      catch (e) { setErr('Photo : ' + (e as Error).message); setBusy(false); return }
    } else if (retirer) photo_path = null
    const row = { foyer_id: enfant.foyer_id, enfant_id: enfant.id, categorie: v.categorie, taille: v.taille, description: v.description || null, quantite: separer && !v.id ? 1 : nbPieces, provenance: v.provenance, offert_par: v.provenance === 'achat' ? null : (v.offert_par || null), lave: !!v.lave, photo_path }
    const n = v.id || !separer ? 1 : Math.min(50, nbPieces)
    const lignes = Array.from({ length: n }, (_, i) => ({ ...row, photo_path: i === 0 ? photo_path : null }))
    const { error } = v.id ? await supabase.from('vetements').update(row).eq('id', v.id) : await supabase.from('vetements').insert(lignes)
    if (error) { setErr(error.message); setBusy(false); return }
    if (ancienne && ancienne !== photo_path) await supabase.storage.from('photos').remove([ancienne])
    onSaved()
  }
  async function suppr() {
    if (!v.id || !confirm('Supprimer cet article ?')) return
    await supprimerVetement(v as Vetement); onSaved()
  }
  return (
    <div className="modal" onClick={onClose}>
      <form className="carte feuille" onClick={e => e.stopPropagation()} onSubmit={save}>
        <h2>{v.id ? 'Modifier' : 'Ajouter un vêtement'}</h2>
        <div className="photo-zone">
          {apercu && !retirer
            ? <><img src={apercu} alt="" /><button type="button" className="secondaire petit" onClick={() => { setRetirer(true); setFichier(null); setApercu(undefined) }}>Retirer la photo</button></>
            : null}
          <div className="photo-choix">
            <label className="photo-btn">📷 {apercu && !retirer ? 'Reprendre' : 'Prendre une photo'}<input type="file" accept="image/*" capture="environment" hidden onChange={e => choisirPhoto(e.target.files?.[0])} /></label>
            <label className="photo-btn">🖼️ Galerie<input type="file" accept="image/*" hidden onChange={e => choisirPhoto(e.target.files?.[0])} /></label>
          </div>
        </div>
        <select value={v.categorie} onChange={async e => {
          if (e.target.value === '__new__') { const n = await nouvelleCategorie(); if (n) set('categorie', n) }
          else set('categorie', e.target.value)
        }}>
          {categories.map(c => <option key={c}>{c}</option>)}
          {v.categorie && !categories.includes(v.categorie) && <option>{v.categorie}</option>}
          <option value="__new__">＋ Créer une nouvelle catégorie…</option>
        </select>
        <div className="puces">{TAILLES.map(t => <button type="button" key={t} className={v.taille === t ? 'puce actif' : 'puce'} onClick={() => set('taille', t)}>{t}</button>)}</div>
        <input placeholder="Description (couleur, marque…)" value={v.description ?? ''} onChange={e => set('description', e.target.value)} />
        <label>Quantité (ex : nombre de paires dans un lot)<input type="number" min={0} max={99} inputMode="numeric" value={(v.quantite as number | '' | undefined) ?? ''} onChange={e => set('quantite', e.target.value === '' ? '' : Math.min(99, Math.max(0, Math.floor(+e.target.value))))} /></label>
        {!v.id && (Number(v.quantite) || 0) > 1 && <label className="check"><input type="checkbox" checked={separer} onChange={e => setSeparer(e.target.checked)} /> Créer une fiche par pièce (pour photographier chacune)</label>}
        <div className="puces">{Object.entries(PROVENANCES).map(([k, l]) => <button type="button" key={k} className={v.provenance === k ? 'puce actif' : 'puce'} onClick={() => set('provenance', k)}>{l}</button>)}</div>
        {v.provenance !== 'achat' && <input placeholder={v.provenance === 'cadeau' ? 'Offert par…' : 'Prêté par…'} value={v.offert_par ?? ''} onChange={e => set('offert_par', e.target.value)} />}
        <label className="check"><input type="checkbox" checked={!!v.lave} onChange={e => set('lave', e.target.checked)} /> Déjà lavé</label>
        {err && <p className="erreur">{err}</p>}
        <div className="actions">
          {v.id && <button type="button" className="danger" onClick={suppr}>Supprimer</button>}
          <button type="button" className="secondaire" onClick={onClose}>Annuler</button>
          <button disabled={busy}>{busy ? 'Envoi…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  )
}

function Reglages({ foyer, enfant, nbEnfants, rechargerEnfants }: { foyer: Foyer; enfant: Enfant; nbEnfants: number; rechargerEnfants: () => Promise<void> }) {
  const [invites, setInvites] = useState<string[]>([])
  const [mail, setMail] = useState('')
  const [msg, setMsg] = useState('')
  async function chargerInvites() {
    const { data } = await supabase.from('invitations').select('email').eq('foyer_id', foyer.id)
    setInvites((data ?? []).map(d => d.email as string))
  }
  useEffect(() => { chargerInvites() }, [foyer.id])

  async function inviter(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    const { error } = await supabase.from('invitations').insert({ foyer_id: foyer.id, email: mail.trim().toLowerCase() })
    if (error) setMsg(error.code === '23505' ? 'Déjà invité(e).' : error.message)
    else { setMail(''); setMsg('Invitation enregistrée : il/elle rejoindra la famille en créant son compte avec cette adresse.'); chargerInvites() }
  }
  async function annuler(email: string) {
    await supabase.from('invitations').delete().match({ foyer_id: foyer.id, email }); chargerInvites()
  }
  async function supprimerEnfant() {
    if (!confirm(`Supprimer le dressing de ${enfant.prenom} avec tous ses vêtements et photos ? C'est définitif.`)) return
    const { data } = await supabase.from('vetements').select('photo_path').eq('enfant_id', enfant.id).not('photo_path', 'is', null)
    const chemins = (data ?? []).map(d => d.photo_path as string)
    if (chemins.length) await supabase.storage.from('photos').remove(chemins)
    await supabase.from('enfants').delete().eq('id', enfant.id)
    await rechargerEnfants()
  }
  return (
    <section>
      <EnfantForm key={enfant.id} foyerId={foyer.id} init={enfant} onSaved={() => { rechargerEnfants() }} />
      <div className="carte">
        <h2>Partager avec la famille</h2>
        <p>Tous les dressings de la famille sont partagés. Invite quelqu'un par e-mail :</p>
        <form className="ajout-cat" onSubmit={inviter}>
          <input type="email" placeholder="adresse@exemple.fr" value={mail} onChange={e => setMail(e.target.value)} required />
          <button>Inviter</button>
        </form>
        {msg && <p className="info">{msg}</p>}
        {invites.length > 0 && <ul className="invites">{invites.map(m => <li key={m}><span>⏳ {m}</span><button className="lien" onClick={() => annuler(m)}>Annuler</button></li>)}</ul>}
        <p className="sous">Ou donne ce code, à saisir après la création du compte :</p>
        <div className="code">{foyer.code_invitation}</div>
      </div>
      <button className="danger plein" onClick={supprimerEnfant}>Supprimer le dressing de {enfant.prenom}</button>
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </section>
  )
}
