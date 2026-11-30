import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { envoyerPhoto, urlsSignees } from './photos'

type Enfant = { id: string; foyer_id: string; prenom: string; jeton_liste?: string | null }
type Statut = 'a_trouver' | 'reserve' | 'obtenu'
type Equip = { id: string; section: string; nom: string; quantite: number; statut: Statut; offert_par: string | null; prix: number | null; lien: string | null; note: string | null; essentiel: boolean; ordre: number; photo_path: string | null; message: string | null }

export type Mode = 'equipement' | 'naissance'
type Config = { titre: string; sections: string[]; statuts: Record<Statut, { label: string; icone: string }>; exemple: string; exempleCat: string }
const CONFIG: Record<Mode, Config> = {
  equipement: {
    titre: 'Équipement',
    sections: ['Sommeil', 'Balades & voiture', 'Change & toilette', 'Repas', 'Santé & soins', 'Éveil & maison', 'Autre'],
    statuts: { a_trouver: { label: 'À trouver', icone: '⬜️' }, reserve: { label: 'Réservé', icone: '🎁' }, obtenu: { label: "On l'a", icone: '✅' } },
    exemple: 'Nom (ex : Poussette, Lit cododo…)', exempleCat: 'Chambre, Sécurité, Voyage…',
  },
  naissance: {
    titre: 'Liste de naissance',
    sections: ['Vêtements', 'Sommeil', 'Balades & voiture', 'Repas', 'Bain & change', 'Jouets & éveil', 'Chambre & déco', 'Livres', 'Autre'],
    statuts: { a_trouver: { label: 'Souhaité', icone: '💭' }, reserve: { label: 'Réservé', icone: '🎁' }, obtenu: { label: 'Reçu', icone: '✅' } },
    exemple: 'Produit (ex : Mobile musical, Tapis d\'éveil…)', exempleCat: 'Bijoux, Souvenirs, Cadeaux de naissance…',
  },
}
export const SECTIONS = CONFIG.equipement.sections
const SUIVANT: Record<Statut, Statut> = { a_trouver: 'reserve', reserve: 'obtenu', obtenu: 'a_trouver' }

// [section, nom, quantité, indispensable]
type Ligne = [string, string, number, boolean]
function listeRecommandee(saison: string): Ligne[] {
  const froid = saison === 'Hiver' || saison === 'Automne'
  const chaud = saison === 'Été'
  const l: Ligne[] = [
    ['Sommeil', 'Lit cododo (ou berceau)', 1, true],
    ['Sommeil', 'Matelas ferme adapté au lit', 1, true],
    ['Sommeil', 'Draps housse', 3, true],
    ['Sommeil', 'Alèses', 2, false],
    ['Sommeil', 'Lit à barreaux (pour plus tard)', 1, false],
    ['Sommeil', 'Babyphone', 1, false],
    ['Sommeil', 'Veilleuse', 1, false],
    ['Sommeil', 'Thermomètre de chambre', 1, false],
    ['Balades & voiture', 'Siège auto coque (groupe 0+), obligatoire pour la sortie de maternité', 1, true],
    ['Balades & voiture', 'Poussette', 1, true],
    ['Balades & voiture', 'Nacelle (ou poussette qui s\'allonge à plat)', 1, false],
    ['Balades & voiture', 'Porte-bébé ou écharpe de portage', 1, false],
    ['Balades & voiture', 'Sac à langer', 1, false],
    ['Balades & voiture', 'Matelas à langer nomade', 1, false],
    ['Balades & voiture', 'Pare-soleil de voiture', 2, false],
    ['Change & toilette', 'Table ou commode à langer', 1, true],
    ['Change & toilette', 'Matelas à langer + housses', 1, true],
    ['Change & toilette', 'Couches taille 1 (ou lavables)', 1, true],
    ['Change & toilette', 'Liniment oléo-calcaire', 1, true],
    ['Change & toilette', 'Carrés de coton / lingettes lavables', 1, true],
    ['Change & toilette', 'Poubelle à couches', 1, false],
    ['Change & toilette', 'Baignoire bébé ou transat de bain', 1, true],
    ['Change & toilette', 'Thermomètre de bain', 1, true],
    ['Change & toilette', 'Capes de bain', 3, true],
    ['Change & toilette', 'Gant de toilette', 3, false],
    ['Change & toilette', 'Savon / gel lavant doux bébé', 1, true],
    ['Change & toilette', 'Brosse douce et peigne', 1, false],
    ['Change & toilette', 'Ciseaux à bouts ronds ou coupe-ongles bébé', 1, false],
    ['Repas', 'Biberons', 4, false],
    ['Repas', 'Goupillon', 1, false],
    ['Repas', 'Stérilisateur (facultatif)', 1, false],
    ['Repas', 'Chauffe-biberon (facultatif)', 1, false],
    ['Repas', 'Coussin d\'allaitement', 1, false],
    ['Repas', 'Tire-lait', 1, false],
    ['Repas', 'Coussinets d\'allaitement', 1, false],
    ['Repas', 'Langes en coton', 6, true],
    ['Santé & soins', 'Thermomètre bébé', 1, true],
    ['Santé & soins', 'Sérum physiologique en dosettes', 1, true],
    ['Santé & soins', 'Mouche-bébé', 1, true],
    ['Santé & soins', 'Compresses stériles', 1, true],
    ['Santé & soins', 'Antiseptique (soin du cordon, selon la maternité)', 1, false],
    ['Santé & soins', 'Crème pour le change', 1, false],
    ['Éveil & maison', 'Transat', 1, false],
    ['Éveil & maison', 'Tapis d\'éveil', 1, false],
    ['Éveil & maison', 'Doudou', 1, false],
    ['Éveil & maison', 'Tétines (si vous en voulez)', 2, false],
    ['Éveil & maison', 'Mobile pour le lit', 1, false],
  ]
  if (froid) l.push(['Balades & voiture', 'Chancelière ou nid d\'ange de poussette', 1, true], ['Balades & voiture', 'Habillage pluie de poussette', 1, false])
  if (chaud) l.push(['Balades & voiture', 'Ombrelle de poussette', 1, false], ['Balades & voiture', 'Moustiquaire de poussette', 1, false], ['Sommeil', 'Ventilateur silencieux', 1, false])
  return l
}

export default function Equipement({ enfant, saison, mode = 'equipement', lecture = false }: { enfant: Enfant; saison: string; mode?: Mode; lecture?: boolean }) {
  const cfg = CONFIG[mode]
  const STATUTS = cfg.statuts
  const [items, setItems] = useState<Equip[] | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [zoom, setZoom] = useState<string | null>(null)
  const [filtre, setFiltre] = useState<Statut | ''>('')
  const [edit, setEdit] = useState<Partial<Equip> | null>(null)
  const [perso, setPerso] = useState<string[]>([])
  async function chargerPerso() {
    const { data } = await supabase.from('categories_perso').select('nom').eq('foyer_id', enfant.foyer_id).eq('type', mode).order('created_at')
    setPerso((data ?? []).map(d => d.nom as string))
  }
  useEffect(() => { chargerPerso() }, [enfant.foyer_id, mode])
  const toutesSections = [...cfg.sections.filter(s => s !== 'Autre'), ...perso.filter(p => !cfg.sections.includes(p)), 'Autre']
  async function nouvelleSection(): Promise<string | null> {
    const nom = prompt(`Nom de la nouvelle catégorie (ex : ${cfg.exempleCat})`)?.trim()
    if (!nom) return null
    if (!toutesSections.includes(nom)) {
      const { error } = await supabase.from('categories_perso').insert({ foyer_id: enfant.foyer_id, nom, type: mode })
      if (error && error.code !== '23505') { alert(error.message); return null }
      await chargerPerso()
    }
    return nom
  }

  async function charger() {
    const { data } = await supabase.from('equipements').select('*').eq('enfant_id', enfant.id).eq('liste', mode).order('ordre').order('created_at')
    const l = (data ?? []) as Equip[]
    setItems(l)
    setPhotos(await urlsSignees(l.map(i => i.photo_path).filter((p): p is string => !!p)))
  }
  useEffect(() => {
    charger()
    const ch = supabase.channel(mode + '-' + enfant.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipements', filter: `enfant_id=eq.${enfant.id}` }, charger)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [enfant.id, mode])

  async function remplir() {
    const existants = new Set((items ?? []).map(i => i.nom.toLowerCase()))
    const lignes = listeRecommandee(saison).filter(([, nom]) => !existants.has(nom.toLowerCase()))
    if (!lignes.length) { alert('Tout est déjà dans la liste.'); return }
    if (items?.length && !confirm(`Ajouter ${lignes.length} article(s) recommandé(s) qui manquent ? Rien de ce que vous avez déjà ne sera modifié.`)) return
    await supabase.from('equipements').insert(lignes.map(([section, nom, quantite, essentiel], i) => ({ foyer_id: enfant.foyer_id, enfant_id: enfant.id, liste: 'equipement', section, nom, quantite, essentiel, ordre: i })))
    charger()
  }
  async function changerStatut(e: Equip) {
    if (lecture) {
      if (mode !== 'naissance') return
      if (e.statut === 'a_trouver') {
        const qui = prompt(`Réserver « ${e.nom} » ? Indique ton prénom pour que les autres sachent qu'il est pris :`)?.trim()
        if (!qui) return
        await supabase.from('equipements').update({ statut: 'reserve', offert_par: qui }).eq('id', e.id)
      } else if (e.statut === 'reserve') {
        if (!confirm(`Annuler la réservation de « ${e.nom} »${e.offert_par ? ` (par ${e.offert_par})` : ''} ?`)) return
        await supabase.from('equipements').update({ statut: 'a_trouver', offert_par: null }).eq('id', e.id)
      }
      charger(); return
    }
    await supabase.from('equipements').update({ statut: SUIVANT[e.statut] }).eq('id', e.id); charger()
  }

  if (items === null) return <p className="vide">Chargement…</p>
  if (items.length === 0 && lecture) return <p className="vide">Rien ici pour le moment.</p>
  if (items.length === 0) return (
    <section>
      {mode === 'equipement' ? (
        <div className="carte">
          <h2>Équipement</h2>
          <p>Tout l'équipement pour l'arrivée de {enfant.prenom} : poussette, cododo, siège auto, change, bain, repas… Les indispensables sont signalés, et la liste s'adapte à la saison ({saison.toLowerCase()}).</p>
          <button onClick={remplir}>✨ Créer la liste recommandée</button>
          <button className="secondaire" onClick={() => setEdit({ section: toutesSections[0] })}>Commencer avec une liste vide</button>
        </div>
      ) : (
        <div className="carte">
          <h2>Liste de naissance</h2>
          <p>Les cadeaux que vous aimeriez recevoir pour {enfant.prenom}. Pour chaque produit : sa catégorie, un lien, un prix, et qui l'a réservé.</p>
          <button onClick={() => setEdit({ section: toutesSections[0] })}>＋ Ajouter un produit</button>
        </div>
      )}
      {edit && <Fiche mode={mode} sections={toutesSections} nouvelleSection={nouvelleSection} enfant={enfant} init={edit} photoUrl={edit.photo_path ? photos[edit.photo_path] : undefined} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); charger() }} />}
    </section>
  )

  const compte = (s: Statut) => items.filter(i => i.statut === s).length
  const ok = compte('obtenu') + compte('reserve')
  const pct = Math.round((ok / items.length) * 100)
  const essentielsManquants = items.filter(i => i.essentiel && i.statut === 'a_trouver').length
  const budget = items.filter(i => i.statut === 'a_trouver' && i.prix).reduce((s, i) => s + Number(i.prix) * Math.max(1, i.quantite), 0)
  const visibles = items.filter(i => !filtre || i.statut === filtre)
  const sections = [...toutesSections, ...items.map(i => i.section).filter(s => !toutesSections.includes(s))]
  const groupes = [...new Set(sections)].map(s => ({ s, l: visibles.filter(i => i.section === s) })).filter(g => g.l.length)

  return (
    <section>
      {mode === 'naissance' && !lecture && <PartageLien enfant={enfant} />}
      <div className="carte">
        <div className="progres-titre"><strong>{cfg.titre}</strong><span>{ok}/{items.length} · {pct}%</span></div>
        <div className="barre"><div style={{ width: pct + '%' }} /></div>
        <small className="note">{(['obtenu', 'reserve', 'a_trouver'] as Statut[]).map(st => `${STATUTS[st].icone} ${compte(st)} ${STATUTS[st].label.toLowerCase()}`).join(' · ')}</small>
        {essentielsManquants > 0 && <p className="info">⭐ {essentielsManquants} indispensable{essentielsManquants > 1 ? 's' : ''} encore à trouver</p>}
        {budget > 0 && <p className="info">💶 {mode === 'naissance' ? 'Reste non réservé' : 'Reste à acheter'} : environ {budget.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €</p>}
      </div>
      <div className="puces">
        <button className={filtre === '' ? 'puce actif' : 'puce'} onClick={() => setFiltre('')}>Tout</button>
        {(Object.keys(STATUTS) as Statut[]).map(s => <button key={s} className={filtre === s ? 'puce actif' : 'puce'} onClick={() => setFiltre(s)}>{STATUTS[s].icone} {STATUTS[s].label}</button>)}
      </div>
      {groupes.length === 0 && <p className="vide">Rien dans ce filtre.</p>}
      {groupes.map(g => (
        <div key={g.s}>
          <h3 className="groupe">{g.s}</h3>
          <ul className="liste">
            {g.l.map(e => (
              <li key={e.id} className={e.statut === 'obtenu' ? 'fini' : ''}>
                <button className="statut" onClick={() => changerStatut(e)} title="Changer l'état">{STATUTS[e.statut].icone}</button>
                {e.photo_path && photos[e.photo_path] && <img className="vignette" src={photos[e.photo_path]} alt="" onClick={() => setZoom(photos[e.photo_path!])} />}
                <div className="ligne-txt" onClick={() => lecture ? changerStatut(e) : setEdit(e)}>
                  <span>{e.essentiel && <span title="Indispensable">⭐ </span>}{e.nom}{e.quantite > 1 ? ` × ${e.quantite}` : ''}</span>
                  <small>{STATUTS[e.statut].label}{e.offert_par ? ` · ${e.offert_par}` : ''}{e.prix ? ` · ${Number(e.prix).toLocaleString('fr-FR')} €` : ''}{e.note ? ` · ${e.note}` : ''}</small>
                  {e.message && !lecture && <small className="mot">💌 « {e.message} »</small>}
                </div>
                {e.lien && <a className="bouton-site" href={e.lien} target="_blank" rel="noreferrer">🔗 Site</a>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {lecture && mode === 'naissance' && <p className="note centre-txt">Touche un cadeau 💭 pour le réserver.</p>}
      {!lecture && <div className="actions-bas">
        <button className="secondaire" onClick={() => setEdit({ section: toutesSections[0] })}>{mode === 'naissance' ? '＋ Ajouter un produit' : '＋ Ajouter un article'}</button>
        {mode === 'equipement' && <button className="secondaire" onClick={remplir}>✨ Compléter avec la liste recommandée</button>}
      </div>}
      {zoom && <div className="modal zoom" onClick={() => setZoom(null)}><img src={zoom} alt="" /></div>}
      {edit && <Fiche mode={mode} sections={toutesSections} nouvelleSection={nouvelleSection} enfant={enfant} init={edit} photoUrl={edit.photo_path ? photos[edit.photo_path] : undefined} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); charger() }} />}
    </section>
  )
}

function Fiche({ mode, sections, nouvelleSection, enfant, init, photoUrl, onClose, onSaved }: { mode: Mode; sections: string[]; nouvelleSection: () => Promise<string | null>; enfant: Enfant; init: Partial<Equip>; photoUrl?: string; onClose: () => void; onSaved: () => void }) {
  const [e, setE] = useState<Partial<Equip>>({ quantite: 1, statut: 'a_trouver', essentiel: false, ...init })
  const [err, setErr] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [apercu, setApercu] = useState<string | undefined>(photoUrl)
  const [retirer, setRetirer] = useState(false)
  const [busy, setBusy] = useState(false)
  function choisirPhoto(f: File | undefined) { if (!f) return; setFichier(f); setRetirer(false); setApercu(URL.createObjectURL(f)) }
  const cfg = CONFIG[mode]
  const STATUTS = cfg.statuts
  const set = (k: keyof Equip, v: unknown) => setE(p => ({ ...p, [k]: v }))
  async function save(ev: React.FormEvent) {
    ev.preventDefault()
    let lien = (e.lien ?? '').trim()
    if (lien && !/^https?:\/\//i.test(lien)) lien = 'https://' + lien
    const row = { foyer_id: enfant.foyer_id, enfant_id: enfant.id, liste: mode, section: e.section || 'Autre', nom: (e.nom ?? '').trim(), quantite: Number(e.quantite) || 0, statut: e.statut, offert_par: e.statut === 'a_trouver' ? null : (e.offert_par?.trim() || null), prix: e.prix ? Number(e.prix) : null, lien: lien || null, note: e.note?.trim() || null, essentiel: !!e.essentiel }
    if (!row.nom) { setErr(mode === 'naissance' ? 'Donne un nom au produit.' : 'Donne un nom à l\'article.'); return }
    setBusy(true); setErr('')
    const ancienne = init.photo_path ?? null
    let photo_path = ancienne
    if (fichier) {
      try { photo_path = await envoyerPhoto(enfant.foyer_id, fichier, mode) }
      catch (x) { setErr('Photo : ' + (x as Error).message); setBusy(false); return }
    } else if (retirer) photo_path = null
    const ligne = { ...row, photo_path }
    const { error } = e.id ? await supabase.from('equipements').update(ligne).eq('id', e.id) : await supabase.from('equipements').insert({ ...ligne, ordre: 999 })
    if (error) { setErr(error.message); setBusy(false); return }
    if (ancienne && ancienne !== photo_path) await supabase.storage.from('photos').remove([ancienne])
    onSaved()
  }
  async function suppr() {
    if (!e.id || !confirm('Retirer cet article de la liste ?')) return
    if (init.photo_path) await supabase.storage.from('photos').remove([init.photo_path])
    await supabase.from('equipements').delete().eq('id', e.id); onSaved()
  }
  return (
    <div className="modal" onClick={onClose}>
      <form className="carte feuille" onClick={ev => ev.stopPropagation()} onSubmit={save}>
        <h2>{e.id ? 'Modifier' : mode === 'naissance' ? 'Ajouter un produit' : 'Ajouter un article'}</h2>
        <input placeholder={cfg.exemple} value={e.nom ?? ''} onChange={ev => set('nom', ev.target.value)} />
        <label className="champ-titre">Catégorie</label>
        <select value={e.section} onChange={async ev => {
          if (ev.target.value === '__new__') { const n = await nouvelleSection(); if (n) set('section', n) }
          else set('section', ev.target.value)
        }}>
          {sections.map(s => <option key={s}>{s}</option>)}
          {e.section && !sections.includes(e.section) && <option>{e.section}</option>}
          <option value="__new__">＋ Ajouter une catégorie…</option>
        </select>
        <div className="puces">{(Object.keys(STATUTS) as Statut[]).map(s => <button type="button" key={s} className={e.statut === s ? 'puce actif' : 'puce'} onClick={() => set('statut', s)}>{STATUTS[s].icone} {STATUTS[s].label}</button>)}</div>
        {e.statut !== 'a_trouver' && <input placeholder={e.statut === 'reserve' ? 'Réservé par… (ex : Mamie)' : mode === 'naissance' ? 'Offert par… (facultatif)' : 'Offert / prêté par… (facultatif)'} value={e.offert_par ?? ''} onChange={ev => set('offert_par', ev.target.value)} />}
        <div className="deux">
          <label>Quantité<input type="number" min={0} inputMode="numeric" value={(e.quantite as number | '' | undefined) ?? ''} onChange={ev => set('quantite', ev.target.value === '' ? '' : Math.max(0, Math.floor(+ev.target.value)))} /></label>
          <label>Prix estimé (€)<input type="number" min={0} step="0.01" inputMode="decimal" value={e.prix ?? ''} onChange={ev => set('prix', ev.target.value === '' ? null : ev.target.value)} /></label>
        </div>
        <div className="photo-zone">
          {apercu && !retirer && <><img src={apercu} alt="" /><button type="button" className="secondaire petit" onClick={() => { setRetirer(true); setFichier(null); setApercu(undefined) }}>Retirer la photo</button></>}
          <div className="photo-choix">
            <label className="photo-btn">📷 {apercu && !retirer ? 'Reprendre' : 'Photo'}<input type="file" accept="image/*" capture="environment" hidden onChange={ev => choisirPhoto(ev.target.files?.[0])} /></label>
            <label className="photo-btn">🖼️ Galerie<input type="file" accept="image/*" hidden onChange={ev => choisirPhoto(ev.target.files?.[0])} /></label>
          </div>
        </div>
        <label>🔗 Lien vers le site internet
          <div className="lien-ligne">
            <input type="url" inputMode="url" placeholder="Colle ici le lien du produit (facultatif)" value={e.lien ?? ''} onChange={ev => set('lien', ev.target.value)} />
            {navigator.clipboard?.readText && <button type="button" className="secondaire petit" onClick={async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (t) set('lien', t) } catch { /* refusé */ } }}>Coller</button>}
          </div>
          {e.lien && /^https?:\/\//i.test(e.lien.trim()) && <a className="lien-test" href={e.lien.trim()} target="_blank" rel="noreferrer">Ouvrir le lien ↗</a>}
        </label>
        <input placeholder="Note (modèle, couleur…)" value={e.note ?? ''} onChange={ev => set('note', ev.target.value)} />
        <label className="check"><input type="checkbox" checked={!!e.essentiel} onChange={ev => set('essentiel', ev.target.checked)} /> ⭐ {mode === 'naissance' ? 'Prioritaire' : 'Indispensable'}</label>
        {err && <p className="erreur">{err}</p>}
        <div className="actions">
          {e.id && <button type="button" className="danger" onClick={suppr}>Retirer</button>}
          <button type="button" className="secondaire" onClick={onClose}>Annuler</button>
          <button disabled={busy}>{busy ? 'Envoi…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  )
}

function PartageLien({ enfant }: { enfant: Enfant }) {
  const [jeton, setJeton] = useState<string | null | undefined>(enfant.jeton_liste)
  const [msg, setMsg] = useState('')
  const [ouvert, setOuvert] = useState(false)
  useEffect(() => {
    supabase.from('enfants').select('jeton_liste').eq('id', enfant.id).single().then(({ data }) => setJeton((data?.jeton_liste as string | null) ?? null))
  }, [enfant.id])
  const lien = jeton ? `${location.origin}/liste/${jeton}` : ''
  async function activer(actif: boolean) {
    if (!actif && !confirm('Désactiver le lien ? Les personnes qui l\'ont ne pourront plus voir la liste (les réservations sont gardées).')) return
    const { data, error } = await supabase.rpc('lien_liste', { p_enfant: enfant.id, p_actif: actif })
    if (error) { alert(error.message); return }
    setJeton(data as string | null); setOuvert(actif)
  }
  async function partager() {
    setMsg('')
    const texte = `Voici la liste de naissance de ${enfant.prenom} 👶🎁 Si tu veux lui faire un cadeau, réserve-le ici pour éviter les doublons :`
    if (navigator.share) {
      try { await navigator.share({ title: `Liste de naissance de ${enfant.prenom}`, text: texte, url: lien }); return }
      catch (e) { if ((e as Error).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(`${texte} ${lien}`); setMsg('Lien copié ✔ Colle-le dans un message.') }
    catch { setMsg('Sélectionne le lien ci-dessous et copie-le.') }
  }
  if (jeton === undefined) return null
  if (!jeton) return (
    <div className="carte">
      <h2>🔗 Partager la liste par lien</h2>
      <p>Crée un lien à envoyer à vos proches : ils voient la liste sans créer de compte et réservent un cadeau avec leur prénom.</p>
      <button onClick={() => activer(true)}>Créer le lien de partage</button>
    </div>
  )
  return (
    <div className="carte">
      <div className="progres-titre"><strong>🔗 Lien de partage actif</strong><button className="lien petit-lien" onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Masquer' : 'Options'}</button></div>
      <button onClick={partager}>📤 Partager la liste</button>
      {msg && <p className="info">{msg}</p>}
      {(ouvert || msg.startsWith('Sélectionne')) && <>
        <input readOnly value={lien} onFocus={e => e.currentTarget.select()} />
        <a className="lien-test" href={lien} target="_blank" rel="noreferrer">Voir la liste comme un invité ↗</a>
        <button className="lien petit-lien" onClick={() => activer(false)}>Désactiver le lien</button>
      </>}
    </div>
  )
}
