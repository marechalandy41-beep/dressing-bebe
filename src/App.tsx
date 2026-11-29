import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Equipement from './Equipement'
import { abonner, estInstallee, estIOS, lancerInstallation, peutInviter } from './installer'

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

type Foyer = { id: string; nom: string; acces_famille: string[]; role: 'parent' | 'famille' }
type Enfant = { id: string; foyer_id: string; prenom: string; date_prevue: string | null; saison: string | null }
type Vetement = { id: string; enfant_id: string; categorie: string; taille: string; description: string | null; quantite: number; provenance: string; offert_par: string | null; lave: boolean; photo_path: string | null }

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
  const [foyers, setFoyers] = useState<Foyer[] | undefined>(undefined)
  const [foyerId, setFoyerIdState] = useState<string | null>(memo.get('foyer'))
  const setFoyerId = (id: string) => { setFoyerIdState(id); memo.set('foyer', id) }
  const [enfants, setEnfants] = useState<Enfant[]>([])
  const [enfantId, setEnfantIdState] = useState<string | null>(memo.get('enfant'))
  const setEnfantId = (id: string) => { setEnfantIdState(id); memo.set('enfant', id) }

  async function chargerEnfants(fid: string) {
    const { data } = await supabase.from('enfants').select('*').eq('foyer_id', fid).order('created_at')
    setEnfants((data ?? []) as Enfant[])
  }
  async function charger() {
    await supabase.rpc('accepter_invitations')
    const { data: u } = await supabase.auth.getUser()
    const { data } = await supabase.from('membres').select('role, created_at, foyers(id, nom, acces_famille)').eq('user_id', u.user?.id ?? '').order('created_at')
    const fs = ((data ?? []) as unknown as { role: Foyer['role']; foyers: Omit<Foyer, 'role'> | null }[])
      .filter(m => m.foyers).map(m => ({ ...(m.foyers as Omit<Foyer, 'role'>), role: m.role }))
    const choisi = fs.find(f => f.id === foyerId) ?? fs[0]
    if (choisi) await chargerEnfants(choisi.id)
    setFoyers(fs)
  }
  useEffect(() => { charger() }, [])

  if (foyers === undefined) return <div className="centre">Chargement…</div>
  if (foyers.length === 0) return <CreerFoyer onOk={charger} />
  const foyer = foyers.find(f => f.id === foyerId) ?? foyers[0]
  const changerFoyer = async (id: string) => { setFoyerId(id); await chargerEnfants(id) }
  if (enfants.length === 0) return (
    <div className="page etroit">
      <SelecteurFoyer foyers={foyers} foyer={foyer} choisir={changerFoyer} />
      {foyer.role === 'parent' ? <>
        <h1 className="logo">Premier dressing 🍼</h1>
        <EnfantForm foyerId={foyer.id} onSaved={async e => { await chargerEnfants(foyer.id); setEnfantId(e.id) }} />
      </> : <div className="carte"><h2>Bienvenue 💛</h2><p>Les parents n'ont pas encore créé de dressing. Reviens un peu plus tard !</p></div>}
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </div>
  )
  const enfant = enfants.find(e => e.id === enfantId) ?? enfants[0]
  return <Dressing key={foyer.id} foyer={foyer} foyers={foyers} changerFoyer={changerFoyer} rechargerTout={charger} enfants={enfants} enfant={enfant} choisir={setEnfantId} rechargerEnfants={() => chargerEnfants(foyer.id)} />
}

function SelecteurFoyer({ foyers, foyer, choisir }: { foyers: Foyer[]; foyer: Foyer; choisir: (id: string) => void }) {
  if (foyers.length < 2) return null
  return (
    <div className="puces foyers">
      {foyers.map((f, i) => <button key={f.id} className={f.id === foyer.id ? 'puce actif' : 'puce'} onClick={() => choisir(f.id)}>{f.role === 'parent' ? '🏠 Ma famille' : `👪 Famille ${i + 1}`}</button>)}
    </div>
  )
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
        <h2>J'ai un code</h2>
        <p className="note">Code « couple » pour l'autre parent, ou code « famille » reçu des parents.</p>
        <input placeholder="Code (6 caractères)" value={code} onChange={e => setCode(e.target.value)} required />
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

function Dressing({ foyer, foyers, changerFoyer, rechargerTout, enfants, enfant, choisir, rechargerEnfants }: { foyer: Foyer; foyers: Foyer[]; changerFoyer: (id: string) => void; rechargerTout: () => Promise<void>; enfants: Enfant[]; enfant: Enfant; choisir: (id: string) => void; rechargerEnfants: () => Promise<void> }) {
  type Onglet = 'dressing' | 'equip' | 'naissance' | 'reglages'
  const parent = foyer.role === 'parent'
  const voit = (sec: string) => parent || foyer.acces_famille.includes(sec)
  const ongletsDispo: Onglet[] = [...(voit('dressing') ? ['dressing' as Onglet] : []), ...(voit('equipement') ? ['equip' as Onglet] : []), ...(voit('naissance') ? ['naissance' as Onglet] : []), 'reglages']
  const [onglet, setOnglet] = useState<Onglet>(ongletsDispo[0])
  const [vetements, setVetements] = useState<Vetement[]>([])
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
    const { data } = await supabase.from('categories_perso').select('nom').eq('foyer_id', foyer.id).eq('type', 'vetement').order('created_at')
    setPerso((data ?? []).map(d => d.nom as string))
  }
  useEffect(() => { chargerPerso() }, [foyer.id])
  async function nouvelleCategorie(): Promise<string | null> {
    const nom = prompt('Nom de la nouvelle catégorie (ex : Nid d\'ange, Turbulette, Robe…)')?.trim()
    if (!nom) return null
    if (!categories.includes(nom)) {
      const { error } = await supabase.from('categories_perso').insert({ foyer_id: foyer.id, nom, type: 'vetement' })
      if (error && error.code !== '23505') { alert(error.message); return null }
      await chargerPerso()
    }
    return nom
  }

  async function charger() {
    const v = await supabase.from('vetements').select('*').eq('enfant_id', enfant.id).order('created_at', { ascending: false })
    const vs = (v.data ?? []) as Vetement[]
    setVetements(vs)
    const chemins = vs.map(x => x.photo_path).filter((p): p is string => !!p)
    if (chemins.length) {
      const { data } = await supabase.storage.from('photos').createSignedUrls(chemins, 3600)
      const m: Record<string, string> = {}
      data?.forEach(d => { if (d.path && d.signedUrl) m[d.path] = d.signedUrl })
      setPhotos(m)
    } else setPhotos({})
  }
  useEffect(() => {
    if (!voit('dressing')) return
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
      <BandeauInstall />
      <SelecteurFoyer foyers={foyers} foyer={foyer} choisir={changerFoyer} />
      <div className="puces enfants">
        {enfants.map(e => <button key={e.id} className={e.id === enfant.id ? 'puce actif' : 'puce'} onClick={() => choisir(e.id)}>{e.prenom}</button>)}
        {parent && <button className="puce plus" onClick={() => setNouvelEnfant(true)}>＋ Enfant</button>}
      </div>
      <header className="entete">
        <h1>{voit('dressing') ? `Le dressing de ${enfant.prenom}` : `Pour ${enfant.prenom} 💛`}</h1>
        <p className="sous">{voit('dressing') ? `${total} pièce${total > 1 ? 's' : ''}` : ''}{j !== null && (j > 0 ? ` · arrivée dans ${j} jour${j > 1 ? 's' : ''}` : j === 0 ? ' · c\'est le grand jour !' : '')}{enfant.saison ? ` · ${enfant.saison}` : ''}</p>
      </header>
      <nav className="onglets">
        {ongletsDispo.map(o => <button key={o} className={onglet === o ? 'actif' : ''} onClick={() => setOnglet(o)}>{({ dressing: 'Dressing', equip: 'Équipement', naissance: 'Liste de naissance', reglages: 'Réglages' } as Record<Onglet, string>)[o]}</button>)}
      </nav>
      {onglet === 'dressing' && <Liste lecture={!parent} categories={categories} enfant={enfant} vetements={vetements} photos={photos} onChange={charger} onEdit={v => setAjout(v)} onAjout={(c, t) => setAjout({ categorie: c, taille: t ?? 'Naissance' })} onZoom={setZoom} />}
      {onglet === 'equip' && <Equipement key={'e' + enfant.id} lecture={!parent} enfant={enfant} saison={saisonPour(enfant, 'Naissance')} />}
      {onglet === 'naissance' && <Equipement key={'n' + enfant.id} lecture={!parent} mode="naissance" enfant={enfant} saison={saisonPour(enfant, 'Naissance')} />}
      {onglet === 'reglages' && <Reglages rechargerTout={rechargerTout} foyer={foyer} enfant={enfant} nbEnfants={enfants.length} rechargerEnfants={rechargerEnfants} />}
      {onglet === 'dressing' && parent && <button className="fab" onClick={() => setAjout({})}>＋</button>}
      {ajout && <Formulaire categories={categories} nouvelleCategorie={nouvelleCategorie} enfant={enfant} init={ajout} photoUrl={ajout.photo_path ? photos[ajout.photo_path] : undefined} onClose={() => setAjout(null)} onSaved={() => { setAjout(null); charger() }} />}
      {nouvelEnfant && (
        <div className="modal" onClick={() => setNouvelEnfant(false)}>
          <div className="feuille-wrap" onClick={e => e.stopPropagation()}>
            <EnfantForm foyerId={foyer.id} onCancel={() => setNouvelEnfant(false)} onSaved={async e => { await rechargerEnfants(); choisir(e.id); setNouvelEnfant(false); setOnglet('dressing') }} />
          </div>
        </div>
      )}
      {zoom && <div className="modal zoom" onClick={() => setZoom(null)}><img src={zoom} alt="" /></div>}
    </div>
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

function Liste({ lecture, categories, enfant, vetements, photos, onChange, onEdit, onAjout, onZoom }: { lecture: boolean; categories: string[]; enfant: Enfant; vetements: Vetement[]; photos: Record<string, string>; onChange: () => void; onEdit: (v: Vetement) => void; onAjout: (c: string, t?: string) => void; onZoom: (u: string) => void }) {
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
                      : lecture ? <div className="piece-photo"><span>👕</span></div>
                      : <div className="piece-photo">{envoi === v.id ? <span>Envoi…</span> : <>
                          <label>📷<span>Photo</span><input type="file" accept="image/*" capture="environment" hidden onChange={e => photoRapide(v, e.target.files?.[0])} /></label>
                          <label>🖼️<span>Galerie</span><input type="file" accept="image/*" hidden onChange={e => photoRapide(v, e.target.files?.[0])} /></label>
                        </>}</div>}
                    <div className="piece-txt" onClick={() => { if (!lecture) onEdit(v) }}>
                      <span>{v.description || v.categorie}{v.quantite > 1 ? ` · lot de ${v.quantite}` : ''}</span>
                      <small>{PROVENANCES[v.provenance] ?? v.provenance}{v.offert_par ? ` · ${v.offert_par}` : ''}</small>
                    </div>
                    <button className={v.lave ? 'etiquette lave' : 'etiquette'} disabled={lecture} onClick={() => toggleLave(v)}>{v.lave ? 'Lavé ✓' : 'À laver'}</button>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {!lecture && <button className="secondaire plein" onClick={() => onAjout(cat, filtre || undefined)}>＋ Ajouter des {cat.toLowerCase()}</button>}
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


function useInstall() {
  const [, maj] = useState(0)
  useEffect(() => abonner(() => maj(x => x + 1)), [])
  return { installee: estInstallee(), android: peutInviter(), ios: estIOS() }
}

function CarteInstall() {
  const { installee, android, ios } = useInstall()
  const [aide, setAide] = useState(false)
  if (installee) return <div className="carte"><h2>Application</h2><p className="info">✔ L'application est installée sur cet appareil.</p></div>
  return (
    <div className="carte">
      <h2>📲 Installer l'application</h2>
      <p>Une icône sur l'écran d'accueil, en plein écran, sans passer par le navigateur.</p>
      {android && <button onClick={() => lancerInstallation()}>Installer l'application</button>}
      {!android && ios && <p className="note">Sur iPhone : touche le bouton <strong>Partager</strong> (carré avec une flèche) en bas de Safari, puis <strong>« Sur l'écran d'accueil »</strong>.</p>}
      {!android && !ios && <>
        <button className="secondaire" onClick={() => setAide(!aide)}>Comment l'installer ?</button>
        {aide && <p className="note">Dans Chrome, ouvre le menu ⋮ puis <strong>« Ajouter à l'écran d'accueil »</strong> ou <strong>« Installer l'application »</strong>. Sur iPhone, utilise Safari puis Partager → « Sur l'écran d'accueil ».</p>}
      </>}
    </div>
  )
}

function BandeauInstall() {
  const { installee, android } = useInstall()
  const [ferme, setFerme] = useState(memo.get('bandeau-install') === 'non')
  if (installee || !android || ferme) return null
  return (
    <div className="bandeau">
      <span>📲 Installer l'appli sur ce téléphone ?</span>
      <button onClick={() => lancerInstallation()}>Installer</button>
      <button className="lien" onClick={() => { memo.set('bandeau-install', 'non'); setFerme(true) }}>Plus tard</button>
    </div>
  )
}

function Reglages({ rechargerTout, foyer, enfant, rechargerEnfants }: { rechargerTout: () => Promise<void>; foyer: Foyer; enfant: Enfant; nbEnfants: number; rechargerEnfants: () => Promise<void> }) {
  const parent = foyer.role === 'parent'
  const [invites, setInvites] = useState<string[]>([])
  const [mail, setMail] = useState('')
  const [msg, setMsg] = useState('')
  const [codes, setCodes] = useState<{ code_couple: string; code_famille: string } | null>(null)
  const [acces, setAcces] = useState<string[]>(foyer.acces_famille)
  const [autreCode, setAutreCode] = useState('')
  const [msgCode, setMsgCode] = useState('')
  const [msgPartage, setMsgPartage] = useState('')
  const [texteManuel, setTexteManuel] = useState('')
  async function partagerInvitation(code: string) {
    setMsgPartage(''); setTexteManuel('')
    if (!code) return
    const texte = `Rejoins-nous sur Dressing de bébé 👶 : ${location.origin}\nCrée ton compte, puis dans « J'ai un code », entre : ${code}`
    // 1) menu de partage du téléphone (WhatsApp, SMS…)
    if (navigator.share) {
      try { await navigator.share({ title: 'Dressing de bébé', text: texte }); return }
      catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    // 2) presse-papiers
    try { await navigator.clipboard.writeText(texte); setMsgPartage('Invitation copiée ✔ Colle-la dans un message.'); return } catch { /* suite */ }
    // 3) ancienne méthode de copie
    const t = document.createElement('textarea'); t.value = texte; t.style.position = 'fixed'; t.style.opacity = '0'
    document.body.appendChild(t); t.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    t.remove()
    if (ok) { setMsgPartage('Invitation copiée ✔ Colle-la dans un message.'); return }
    // 4) dernier recours : texte à sélectionner à la main
    setMsgPartage('Copie impossible ici : sélectionne le texte ci-dessous et copie-le.')
    setTexteManuel(texte)
  }
  async function chargerInvites() {
    if (!parent) return
    const [{ data }, c] = await Promise.all([
      supabase.from('invitations').select('email').eq('foyer_id', foyer.id),
      supabase.rpc('codes_foyer', { f: foyer.id }),
    ])
    setInvites((data ?? []).map(d => d.email as string))
    setCodes(((c.data ?? []) as { code_couple: string; code_famille: string }[])[0] ?? null)
  }
  useEffect(() => { chargerInvites() }, [foyer.id])

  async function inviter(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    const { error } = await supabase.from('invitations').insert({ foyer_id: foyer.id, email: mail.trim().toLowerCase() })
    if (error) setMsg(error.code === '23505' ? 'Déjà invité(e).' : error.message)
    else { setMail(''); setMsg('Invitation enregistrée : il/elle aura un accès complet en créant son compte avec cette adresse.'); chargerInvites() }
  }
  async function annuler(email: string) {
    await supabase.from('invitations').delete().match({ foyer_id: foyer.id, email }); chargerInvites()
  }
  async function basculer(sec: string) {
    const n = acces.includes(sec) ? acces.filter(a => a !== sec) : [...acces, sec]
    setAcces(n)
    const { error } = await supabase.from('foyers').update({ acces_famille: n }).eq('id', foyer.id)
    if (error) { alert(error.message); setAcces(acces) }
  }
  async function regenerer(type: 'couple' | 'famille') {
    if (!confirm(`Créer un nouveau code ${type} ? L'ancien ne marchera plus (les personnes déjà inscrites gardent leur accès).`)) return
    await supabase.rpc('nouveau_code', { f: foyer.id, p_type: type }); chargerInvites()
  }
  async function rejoindre(e: React.FormEvent) {
    e.preventDefault(); setMsgCode('')
    const { error } = await supabase.rpc('rejoindre_foyer', { p_code: autreCode })
    if (error) setMsgCode(error.message)
    else { setAutreCode(''); setMsgCode('C\'est fait ✔'); await rechargerTout() }
  }
  async function supprimerEnfant() {
    if (!confirm(`Supprimer le dressing de ${enfant.prenom} avec tous ses vêtements et photos ? C'est définitif.`)) return
    const { data } = await supabase.from('vetements').select('photo_path').eq('enfant_id', enfant.id).not('photo_path', 'is', null)
    const chemins = (data ?? []).map(d => d.photo_path as string)
    if (chemins.length) await supabase.storage.from('photos').remove(chemins)
    await supabase.from('enfants').delete().eq('id', enfant.id)
    await rechargerEnfants()
  }
  const SECTIONS_PARTAGE: [string, string][] = [['dressing', '👕 Dressing (lecture seule)'], ['equipement', '🛒 Équipement (lecture seule)'], ['naissance', '🎁 Liste de naissance (peut réserver)']]
  const rejoindreForm = (
    <form className="carte" onSubmit={rejoindre}>
      <h2>Rejoindre une autre famille</h2>
      <input placeholder="Code reçu (6 caractères)" value={autreCode} onChange={e => setAutreCode(e.target.value)} required />
      <button className="secondaire">Rejoindre</button>
      {msgCode && <p className="info">{msgCode}</p>}
    </form>
  )
  if (!parent) return (
    <section>
      <CarteInstall />
      <div className="carte"><h2>Accès famille 💛</h2><p>Les parents ont partagé avec toi : {foyer.acces_famille.map(a => ({ dressing: 'le dressing', equipement: "l'équipement", naissance: 'la liste de naissance' } as Record<string, string>)[a]).join(', ') || 'rien pour le moment'}.</p>{foyer.acces_famille.includes('naissance') && <p className="note">Dans la liste de naissance, touche un cadeau pour le réserver : les autres verront qu'il est pris.</p>}</div>
      {rejoindreForm}
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </section>
  )
  return (
    <section>
      <CarteInstall />
      <EnfantForm key={enfant.id} foyerId={foyer.id} init={enfant} onSaved={() => { rechargerEnfants() }} />
      <div className="carte">
        <h2>💑 Code couple</h2>
        <p>Accès complet, pour l'autre parent : tout voir et tout modifier.</p>
        <div className="code">{codes?.code_couple ?? '······'}</div>
        <form className="ajout-cat" onSubmit={inviter}>
          <input type="email" placeholder="ou inviter par e-mail" value={mail} onChange={e => setMail(e.target.value)} required />
          <button>Inviter</button>
        </form>
        {msg && <p className="info">{msg}</p>}
        {invites.length > 0 && <ul className="invites">{invites.map(m => <li key={m}><span>⏳ {m}</span><button className="lien" onClick={() => annuler(m)}>Annuler</button></li>)}</ul>}
        <button className="lien petit-lien" onClick={() => regenerer('couple')}>Changer ce code</button>
      </div>
      <div className="carte">
        <h2>👪 Code famille</h2>
        <p>Pour les grands-parents, oncles, amis… Choisis ce qu'ils peuvent voir :</p>
        {SECTIONS_PARTAGE.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={acces.includes(k)} onChange={() => basculer(k)} /> {l}</label>)}
        <div className="code">{codes?.code_famille ?? '······'}</div>
        <p className="note">Ils créent leur compte sur l'appli, puis saisissent ce code. Ils ne peuvent rien modifier, sauf réserver un cadeau dans la liste de naissance. Tes choix s'appliquent tout de suite, même aux personnes déjà inscrites.</p>
        <button className="secondaire" onClick={() => partagerInvitation(codes?.code_famille ?? '')}>📤 Partager l'invitation</button>
        {msgPartage && <p className="info">{msgPartage}</p>}
        {texteManuel && <textarea className="texte-copie" readOnly value={texteManuel} onFocus={e => e.currentTarget.select()} />}
        <button className="lien petit-lien" onClick={() => regenerer('famille')}>Changer ce code</button>
      </div>
      {rejoindreForm}
      <button className="danger plein" onClick={supprimerEnfant}>Supprimer le dressing de {enfant.prenom}</button>
      <button className="lien" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
    </section>
  )
}
