import { useRef } from 'react'
import type { FormEvent, ReactNode } from 'react'

// Fenêtre du bas : croix pour fermer, et glisser vers le bas (quand on est tout en haut) pour fermer.
export default function Feuille({ onClose, onSubmit, children, simple = false }: { onClose: () => void; onSubmit?: (e: FormEvent) => void; children: ReactNode; simple?: boolean }) {
  const ref = useRef<HTMLElement | null>(null)
  const debut = useRef<number | null>(null)
  const ecart = useRef(0)

  const appliquer = (d: number, anime: boolean) => {
    const el = ref.current
    if (!el) return
    el.style.transition = anime ? 'transform .2s ease' : 'none'
    el.style.transform = d ? `translateY(${d}px)` : ''
  }
  const fermerAnime = () => { appliquer(window.innerHeight, true); setTimeout(onClose, 180) }

  const toucher = {
    onTouchStart: (e: React.TouchEvent) => {
      const el = ref.current
      debut.current = el && el.scrollTop <= 0 ? e.touches[0].clientY : null
      ecart.current = 0
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (debut.current === null) return
      const d = e.touches[0].clientY - debut.current
      if (d <= 0) { if (ecart.current === 0) debut.current = null; else appliquer(0, false); return }
      if (d < 12 && ecart.current === 0) return
      ecart.current = d
      appliquer(d, false)
    },
    onTouchEnd: () => {
      if (debut.current === null) return
      debut.current = null
      if (ecart.current > 110) fermerAnime()
      else appliquer(0, true)
      ecart.current = 0
    },
  }
  const haut = (
    <div className="feuille-haut">
      <span className="poignee" />
      <button type="button" className="fermer" aria-label="Fermer" onClick={onClose}>✕</button>
    </div>
  )
  return (
    <div className="modal" onClick={onClose}>
      {simple
        ? <div ref={el => { ref.current = el }} className="carte feuille feuille-simple" onClick={e => e.stopPropagation()} {...toucher}>{haut}{children}</div>
        : <form ref={el => { ref.current = el }} className="carte feuille" onClick={e => e.stopPropagation()} onSubmit={onSubmit} {...toucher}>{haut}{children}</form>}
    </div>
  )
}
