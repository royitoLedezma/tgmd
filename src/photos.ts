// Fotos del registro visual (página 3 del informe): se guardan SOLO en este celular (IndexedDB), nunca en la nube.
// Cada foto ocupa un casillero: sesión · niño · habilidad · fase. Junto a la foto se guardan las marcas del evaluador.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Mark } from './marks'

export interface Photo {
  id: string // sesion|niño|habilidad|fase
  sk: string // sesion|niño
  sessionId: string
  kidId: string
  skillId: string
  phase: string
  blob: Blob
  w: number
  h: number
  /** Círculos/óvalos y líneas dibujados sobre la foto. */
  marks?: Mark[]
  createdAt: number
}

/** Opciones por habilidad: si va en el informe, un comentario breve y los errores para marcar en las fotos.
 *  labels: texto de la leyenda por error ("c2", "o1"…); others: errores agregados a mano ("o1", "o2"…). */
export interface SkillNote { id: string; sk: string; include: boolean; comment: string; labels?: Record<string, string>; others?: string[] }

export const photoId = (sessionId: string, kidId: string, skillId: string, phase: string) => `${sessionId}|${kidId}|${skillId}|${phase}`
const skKey = (sessionId: string, kidId: string) => `${sessionId}|${kidId}`

const DB_NAME = 'tgmd-fotos'
let dbPromise: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const d = req.result
        d.createObjectStore('photos', { keyPath: 'id' }).createIndex('sk', 'sk')
        d.createObjectStore('notes', { keyPath: 'id' }).createIndex('sk', 'sk')
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}
function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  return open().then((d) => new Promise<T>((resolve, reject) => {
    const t = d.transaction(stores, mode)
    const r = fn(t)
    t.oncomplete = () => resolve(r ? r.result : (undefined as T))
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  }))
}

let version = 0
const listeners = new Set<() => void>()
const changed = () => { version++; listeners.forEach((l) => l()) }
function usePhotosVersion() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => version)
}

export async function savePhoto(p: Omit<Photo, 'id' | 'sk' | 'createdAt'>) {
  const full: Photo = { ...p, id: photoId(p.sessionId, p.kidId, p.skillId, p.phase), sk: skKey(p.sessionId, p.kidId), createdAt: Date.now() }
  await tx(['photos'], 'readwrite', (t) => { t.objectStore('photos').put(full) })
  changed()
}

/** Prepara una imagen elegida del celular: la achica a 1280 px de ancho como máximo y la pasa a JPG. */
export async function imageFromFile(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode() // respeta la orientación con que se sacó la foto
    const k = Math.min(1, 1280 / Math.max(1, img.naturalWidth))
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k))
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    c.getContext('2d')?.drawImage(img, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
    if (!blob) throw new Error('No se pudo leer la imagen')
    return { blob, w, h }
  } finally { URL.revokeObjectURL(url) }
}

export type PhotoTurn = 'izq' | 'der' | 'espejo'
/** Gira la imagen 90° a la izquierda o a la derecha, o la voltea como un espejo. */
export async function turnImage(blob: Blob, op: PhotoTurn): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(blob)
  const { width: w0, height: h0 } = bmp
  const side = op !== 'espejo'
  const c = document.createElement('canvas')
  c.width = side ? h0 : w0; c.height = side ? w0 : h0
  const g = c.getContext('2d')
  if (!g) throw new Error('Sin lienzo')
  if (op === 'der') { g.translate(h0, 0); g.rotate(Math.PI / 2) }
  else if (op === 'izq') { g.translate(0, w0); g.rotate(-Math.PI / 2) }
  else { g.translate(w0, 0); g.scale(-1, 1) }
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92))
  if (!out) throw new Error('No se pudo girar la imagen')
  return { blob: out, w: c.width, h: c.height }
}

export async function updatePhoto(id: string, patch: Partial<Pick<Photo, 'marks'>>) {
  const cur = await tx<Photo | undefined>(['photos'], 'readonly', (t) => t.objectStore('photos').get(id))
  if (!cur) return
  await tx(['photos'], 'readwrite', (t) => { t.objectStore('photos').put({ ...cur, ...patch }) })
  changed()
}

export async function deletePhoto(id: string) {
  await tx(['photos'], 'readwrite', (t) => { t.objectStore('photos').delete(id) })
  changed()
}

export function getPhoto(id: string): Promise<Photo | undefined> {
  return tx<Photo | undefined>(['photos'], 'readonly', (t) => t.objectStore('photos').get(id))
}

export function listKidPhotos(sessionId: string, kidId: string): Promise<Photo[]> {
  return tx<Photo[]>(['photos'], 'readonly', (t) => t.objectStore('photos').index('sk').getAll(skKey(sessionId, kidId)))
}

export async function saveNote(sessionId: string, kidId: string, skillId: string, patch: Partial<Pick<SkillNote, 'include' | 'comment' | 'labels' | 'others'>>) {
  const id = `${sessionId}|${kidId}|${skillId}`
  const cur = await tx<SkillNote | undefined>(['notes'], 'readonly', (t) => t.objectStore('notes').get(id))
  const next: SkillNote = { id, sk: skKey(sessionId, kidId), include: true, comment: '', ...cur, ...patch, ...(patch.labels ? { labels: { ...(cur?.labels ?? {}), ...patch.labels } } : {}) }
  await tx(['notes'], 'readwrite', (t) => { t.objectStore('notes').put(next) })
  changed()
}

function listKidNotes(sessionId: string, kidId: string): Promise<SkillNote[]> {
  return tx<SkillNote[]>(['notes'], 'readonly', (t) => t.objectStore('notes').index('sk').getAll(skKey(sessionId, kidId)))
}

/** Borra todas las fotos y notas de una sesión (al eliminar la sesión o sus videos). */
export async function deleteSessionPhotos(sessionId: string) {
  const d = await open()
  await new Promise<void>((resolve, reject) => {
    const t = d.transaction(['photos', 'notes'], 'readwrite')
    for (const store of ['photos', 'notes']) {
      const req = t.objectStore(store).openCursor()
      req.onsuccess = () => {
        const c = req.result
        if (!c) return
        if (String(c.key).startsWith(`${sessionId}|`)) c.delete()
        c.continue()
      }
    }
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error)
  })
  changed()
}

export interface KidVisual { photos: Map<string, Photo>; notes: Map<string, SkillNote> }

/** Fotos y notas de un niño en una sesión. null mientras carga. Se actualiza solo. */
export function useKidVisual(sessionId: string, kidId: string): KidVisual | null {
  const v = usePhotosVersion()
  const [data, setData] = useState<KidVisual | null>(null)
  useEffect(() => {
    let alive = true
    Promise.all([listKidPhotos(sessionId, kidId), listKidNotes(sessionId, kidId)])
      .then(([ps, ns]) => { if (alive) setData({ photos: new Map(ps.map((p) => [p.id, p])), notes: new Map(ns.map((n) => [n.id.split('|')[2], n])) }) })
      .catch(() => { if (alive) setData({ photos: new Map(), notes: new Map() }) })
    return () => { alive = false }
  }, [sessionId, kidId, v])
  return data
}

/** URL temporal de una imagen guardada (se libera sola). */
export function useBlobUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) { setUrl(null); return }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

// ---------- Copia de seguridad de fotos, marcas y leyendas (archivo .zip) ----------
// Las fotos viven solo en este celular: esta copia permite pasarlas a Drive o a otro celular.
interface PhotoMeta extends Omit<Photo, 'blob'> { file: string }

export async function exportPhotosZip(): Promise<{ blob: Blob; count: number }> {
  const { default: JSZip } = await import('jszip')
  const [photos, notes] = await Promise.all([
    tx<Photo[]>(['photos'], 'readonly', (t) => t.objectStore('photos').getAll()),
    tx<SkillNote[]>(['notes'], 'readonly', (t) => t.objectStore('notes').getAll()),
  ])
  const zip = new JSZip()
  const meta: PhotoMeta[] = photos.map((p, i) => {
    const file = `fotos/${i + 1}.jpg`
    zip.file(file, p.blob)
    const { blob: _blob, ...rest } = p
    void _blob
    return { ...rest, file }
  })
  zip.file('registro-visual.json', JSON.stringify({ version: 1, photos: meta, notes }, null, 1))
  return { blob: await zip.generateAsync({ type: 'blob' }), count: photos.length }
}

/** Carga una copia: agrega las fotos y notas (si ya existe la misma foto, la reemplaza). */
export async function importPhotosZip(file: File): Promise<number> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const json = zip.file('registro-visual.json')
  if (!json) throw new Error('Ese archivo no es una copia del registro visual.')
  const data = JSON.parse(await json.async('string')) as { photos: PhotoMeta[]; notes: SkillNote[] }
  const photos: Photo[] = []
  for (const m of data.photos ?? []) {
    const f = zip.file(m.file)
    if (!f) continue
    const { file: _file, ...rest } = m
    void _file
    photos.push({ ...rest, blob: new Blob([await f.async('arraybuffer')], { type: 'image/jpeg' }) })
  }
  await tx(['photos', 'notes'], 'readwrite', (t) => {
    photos.forEach((p) => t.objectStore('photos').put(p))
    ;(data.notes ?? []).forEach((n) => t.objectStore('notes').put(n))
  })
  changed()
  return photos.length
}
