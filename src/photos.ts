import { supabase } from './supabase'

// Compresse la photo avant envoi : 1024 px max, JPEG, qualité baissée jusqu'à passer sous ~200 Ko
export async function compresser(file: File): Promise<Blob> {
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

// Envoie une photo compressée dans le dossier de la famille (sous-dossier optionnel : 'naissance' ou 'equipement')
export async function envoyerPhoto(foyerId: string, f: File, sousDossier?: string) {
  const blob = await compresser(f)
  const chemin = `${foyerId}/${sousDossier ? sousDossier + '/' : ''}${crypto.randomUUID()}.jpg`
  const up = await supabase.storage.from('photos').upload(chemin, blob, { contentType: 'image/jpeg' })
  if (up.error) throw up.error
  return chemin
}

export async function urlsSignees(chemins: string[]) {
  const m: Record<string, string> = {}
  if (!chemins.length) return m
  const { data } = await supabase.storage.from('photos').createSignedUrls(chemins, 3600)
  data?.forEach(d => { if (d.path && d.signedUrl) m[d.path] = d.signedUrl })
  return m
}
