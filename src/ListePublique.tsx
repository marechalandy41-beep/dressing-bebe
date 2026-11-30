import { useEffect, useState } from 'react'
import { URL_SUPABASE, CLE_SUPABASE } from './supabase'

type Item = { id: string; section: string; nom: string; quantite: number; statut: 'a_trouver' | 'reserve' | 'obtenu'; prix: number | null; lien: string | null; note: string | null; essentiel: boolean; photo: string | null }
type Donnees = { enfant: { prenom: string; date_prevue: string | null }; items: Item[] }

const ORDRE = ['Vêtements', 'Sommeil', 'Balades & voiture', 'Repas', 'Bain & change', 'Jouets & éveil', 'Chambre & déco', 'Livres']
const API = `${URL_SUPABASE}/functions/v1/liste-publique`
const entetes = { apikey: CLE_SUPABASE, 'Content-Type': 'application/json' }

const mesResa = {
  get: (): Record<string, string> => { try { return JSON.parse(localStorage.getItem('mes-reservations') || '{}') } catch { return {} } },
  set: (m: Record<string, string>) => { try { localStorage.setItem('mes-reservations', JSON.stringify(m)) } catch { /* ignore */ } },
}

export default function ListePublique({ jeton }: { jeton: string }) {
  const [d, setD] = useState<Donnees | null>(null)
  const [err, setErr] = useState('')
  const [filtre, setFiltre] = useState<'dispo' | 'tout'>('dispo')
  const [choix, setChoix] = useState<Item | null>(null)
  const [zoom, setZoom] = useState<string | null>(null)
  const [miennes, setMiennes] = useState<Record<string, string>>(mesResa.get())
  const [merci, setMerci] = useState('')

  async function charger() {
    try {
      const r = await fetch(`${API}?t=${encodeURIComponent(jeton)}`, { headers: { apikey: CLE_SUPABASE } })
      const j = await r.json()
      if (!r.ok) setErr(j.erreur || 'Liste introuvable.')
      else { setD(j); document.title = `Liste de naissance de ${j.enfant.prenom}` }
    } catch { setErr('Connexion impossible. Vérifie ta connexion internet.') }
  }
  useEffect(() => { charger() }, [jeton])

  async function annuler(it: Item) {
    if (!confirm(`Annuler ta réservation de « ${it.nom} » ?`)) return
    const r = await fetch(API, { method: 'POST', headers: entetes, body: JSON.stringify({ jeton, action: 'annuler', item: it.id, code: miennes[it.id] }) })
    const j = await r.json()
    if (!r.ok) { alert(j.erreur); return }
    const m = { ...miennes }; delete m[it.id]; setMiennes(m); mesResa.set(m)
    charger()
  }

  if (err) return <div className="page etroit"><h1 className="logo">🎁</h1><div className="carte"><p>{err}</p></div></div>
  if (!d) return <div className="centre">Chargement…</div>

  const visibles = d.items.filter(i => filtre === 'tout' || i.statut === 'a_trouver' || miennes[i.id])
  const sections = [...ORDRE, ...d.items.map(i => i.section).filter(s => !ORDRE.includes(s) && s !== 'Autre'), 'Autre']
  const groupes = [...new Set(sections)].map(s => ({ s, l: visibles.filter(i => i.section === s) })).filter(g => g.l.length)
  const dispo = d.items.filter(i => i.statut === 'a_trouver').length
  const date = d.enfant.date_prevue ? new Date(d.enfant.date_prevue + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null

  return (
    <div className="page publique">
      <header className="entete-publique">
        <div className="emoji-titre">👶🎁</div>
        <h1>Liste de naissance de {d.enfant.prenom}</h1>
        {date && <p className="sous">Arrivée prévue le {date}</p>}
        <p>Merci de penser à {d.enfant.prenom} 💛 Choisis un cadeau et réserve-le en indiquant ton prénom : les autres verront qu'il est déjà pris.</p>
      </header>
      {merci && <div className="carte merci"><p>{merci}</p><button className="secondaire" onClick={() => setMerci('')}>OK</button></div>}
      <div className="puces">
        <button className={filtre === 'dispo' ? 'puce actif' : 'puce'} onClick={() => setFiltre('dispo')}>Encore disponibles ({dispo})</button>
        <button className={filtre === 'tout' ? 'puce actif' : 'puce'} onClick={() => setFiltre('tout')}>Tous les cadeaux ({d.items.length})</button>
      </div>
      {groupes.length === 0 && <p className="vide">{d.items.length ? 'Tous les cadeaux sont réservés, merci à tous ! 🎉' : 'La liste est encore vide.'}</p>}
      {groupes.map(g => (
        <div key={g.s}>
          <h3 className="groupe">{g.s}</h3>
          <div className="grille">
            {g.l.map(it => {
              const pris = it.statut !== 'a_trouver'
              const mien = !!miennes[it.id] && it.statut === 'reserve'
              return (
                <div key={it.id} className={pris && !mien ? 'piece pris' : 'piece'}>
                  {it.photo ? <img src={it.photo} alt="" onClick={() => setZoom(it.photo)} /> : <div className="piece-photo"><span>🎁</span></div>}
                  <div className="piece-txt">
                    <span>{it.essentiel && '⭐ '}{it.nom}{it.quantite > 1 ? ` × ${it.quantite}` : ''}</span>
                    <small>{it.prix ? `≈ ${Number(it.prix).toLocaleString('fr-FR')} €` : ''}{it.note ? `${it.prix ? ' · ' : ''}${it.note}` : ''}</small>
                  </div>
                  {it.lien && <a className="bouton-site centre-txt" href={it.lien} target="_blank" rel="noreferrer">🔗 Voir le produit</a>}
                  {mien ? <>
                    <span className="etiquette lave">🎁 Réservé par toi</span>
                    <button className="lien petit-lien" onClick={() => annuler(it)}>Annuler ma réservation</button>
                  </> : pris
                    ? <span className="etiquette">{it.statut === 'obtenu' ? '✅ Déjà offert' : '🎁 Déjà réservé'}</span>
                    : <button className="reserver" onClick={() => setChoix(it)}>Je l'offre 🎁</button>}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      <p className="note centre-txt">Liste créée avec Dressing de bébé</p>
      {choix && <Reserver jeton={jeton} item={choix} onClose={() => setChoix(null)} onOk={(code, nom) => {
        const m = { ...miennes, [choix.id]: code }; setMiennes(m); mesResa.set(m)
        setMerci(`Merci ${nom} ! « ${choix.nom} » est réservé pour toi. 💛`)
        setChoix(null); charger()
      }} onPris={() => { setChoix(null); charger() }} />}
      {zoom && <div className="modal zoom" onClick={() => setZoom(null)}><img src={zoom} alt="" /></div>}
    </div>
  )
}

function Reserver({ jeton, item, onClose, onOk, onPris }: { jeton: string; item: Item; onClose: () => void; onOk: (code: string, nom: string) => void; onPris: () => void }) {
  const [nom, setNom] = useState(() => { try { return localStorage.getItem('mon-prenom') || '' } catch { return '' } })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try { localStorage.setItem('mon-prenom', nom.trim()) } catch { /* ignore */ }
    const r = await fetch(API, { method: 'POST', headers: entetes, body: JSON.stringify({ jeton, action: 'reserver', item: item.id, nom, message }) })
    const j = await r.json()
    setBusy(false)
    if (r.ok) onOk(j.code, nom.trim())
    else if (r.status === 409) { alert(j.erreur); onPris() }
    else setErr(j.erreur || 'Erreur, réessaie.')
  }
  return (
    <div className="modal" onClick={onClose}>
      <form className="carte feuille" onClick={e => e.stopPropagation()} onSubmit={go}>
        <h2>Offrir « {item.nom} »</h2>
        {item.photo && <img className="apercu-cadeau" src={item.photo} alt="" />}
        <input placeholder="Ton prénom (ex : Mamie, Julie & Tom…)" value={nom} onChange={e => setNom(e.target.value)} maxLength={60} required autoFocus />
        <textarea className="texte-copie" placeholder="Un petit mot pour les parents (facultatif)" value={message} onChange={e => setMessage(e.target.value)} maxLength={300} />
        <p className="note">Les parents verront que c'est toi. Les autres invités verront seulement « Déjà réservé ».</p>
        {err && <p className="erreur">{err}</p>}
        <div className="actions">
          <button type="button" className="secondaire" onClick={onClose}>Annuler</button>
          <button disabled={busy}>{busy ? 'Réservation…' : 'Je réserve 🎁'}</button>
        </div>
      </form>
    </div>
  )
}
