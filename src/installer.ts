// Gestion de l'installation de l'appli (Android/Chrome : invite native ; iPhone : instructions)
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let invite: BIPEvent | null = null
const abonnes = new Set<() => void>()
const notifier = () => abonnes.forEach(f => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e as BIPEvent; notifier() })
  window.addEventListener('appinstalled', () => { invite = null; notifier() })
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

export const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
export const estIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const peutInviter = () => invite !== null
export async function lancerInstallation() {
  if (!invite) return false
  await invite.prompt()
  const r = await invite.userChoice
  invite = null; notifier()
  return r.outcome === 'accepted'
}
export function abonner(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f) } }
