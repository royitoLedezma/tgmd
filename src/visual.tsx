// Registro visual (página 3 del informe): fotos por fase con marcas del evaluador (círculos/óvalos y líneas).
// Todo vive solo en este celular. En otro dispositivo (la compu) el informe sale con 2 páginas.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore, scoreId } from './store'
import { critKey, errorLabel, errorVariants } from './errors'
import { SKILLS, skillById, type Skill } from './skills'
import { Top, goBack } from './ui'
import { dateText } from './sessions'
import { VISUAL_SKILLS, phaseName, phasesOf } from './phases'
import { MARK_COLORS, MARK_WIDTHS, MarkHandles, Marks, markAt, dragHandle, handles, hits, lastStyle, moveMark, newEllipse, newLine, pinchMark, rememberStyle, turnMarks, type Handle, type Mark, type MarkColor, type MarkWidth } from './marks'
import { deletePhoto, getPhoto, imageFromFile, photoId, savePhoto, turnImage, type PhotoTurn, saveNote, updatePhoto, useBlobUrl, useKidVisual, type KidVisual, type Photo, type SkillNote } from './photos'

export const MAX_VISUAL_SKILLS = 4

/** Foto con sus marcas, ajustada (sin recortar) a una caja de ancho × alto.
 *  nums: número de cada error en la fila; con medidas en píxeles, el número tiene tamaño fijo en papel. */
export function PhotoView({ photo, width, height, bg = '#0F1720', nums }: { photo: Photo; width: number | string; height: number | string; bg?: string; nums?: Record<string, number> }) {
  const url = useBlobUrl(photo.blob)
  const H = (1000 * photo.h) / photo.w
  const scale = typeof width === 'number' && typeof height === 'number' ? Math.min(width / 1000, height / H) : null
  return (
    <svg width={width} height={height} viewBox={`0 0 1000 ${H}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', background: bg }} role="img" aria-label={phaseName(photo.skillId, photo.phase)}>
      {url && <image href={url} x={0} y={0} width={1000} height={H} />}
      <Marks marks={photo.marks} nums={nums} badgeR={scale ? 7 / scale : 110} />
    </svg>
  )
}

/** Habilidades en el orden en que se ofrecen: primero las del registro visual, luego el resto en el orden del test. */
export const SKILLS_VISUAL_ORDER: Skill[] = [...VISUAL_SKILLS.map((id) => skillById(id)!), ...SKILLS.filter((s) => !VISUAL_SKILLS.includes(s.id))]

/** Fotos de una habilidad en el orden de sus fases. */
export function skillPhotos(v: KidVisual | null, skillId: string, override?: Photo): Photo[] {
  if (!v) return []
  return phasesOf(skillId).map((ph) => {
    if (override && override.phase === ph.id && override.skillId === skillId) return override
    return [...v.photos.values()].find((p) => p.skillId === skillId && p.phase === ph.id)
  }).filter(Boolean) as Photo[]
}

/** Números de los errores de una habilidad: 1, 2, 3… en el orden en que aparecen (fase por fase). */
export function errorNumbers(photos: Photo[]): Record<string, number> {
  const out: Record<string, number> = {}
  let n = 0
  for (const p of photos) for (const m of p.marks ?? []) if (m.err && !out[m.err]) out[m.err] = ++n
  return out
}

export interface VisualRow { skill: Skill; comment: string; photos: Photo[]; nums: Record<string, number>; legend: { n: number; label: string; color: string; ink: string; outline?: string }[] }

/** Habilidades que van a la página 3: incluidas, con al menos una foto (máx. 4). Leyenda de errores una vez por fila. */
export function visualRows(v: KidVisual | null): VisualRow[] {
  if (!v) return []
  const rows: VisualRow[] = []
  for (const sk of SKILLS_VISUAL_ORDER) {
    const note = v.notes.get(sk.id)
    if (note && !note.include) continue
    const photos = skillPhotos(v, sk.id)
    if (!photos.length) continue
    const nums = errorNumbers(photos)
    const legend = Object.entries(nums).sort((a, b) => a[1] - b[1]).map(([k, n]) => {
      const m = photos.flatMap((p) => p.marks ?? []).find((x) => x.err === k)
      const c = MARK_COLORS[m?.color ?? 'rojo']
      return { n, label: errorLabel(sk.id, k, sk.criteria, note?.labels), color: c.hex, ink: c.ink, outline: c.outline }
    })
    rows.push({ skill: sk, comment: note?.comment ?? '', photos, nums, legend })
  }
  return rows.slice(0, MAX_VISUAL_SKILLS)
}

// ---------------- Pantalla: registro visual de un niño ----------------
export function VisualScreen() {
  const { id = '', kidId = '' } = useParams()
  const { sessions, kids } = useStore()
  const s = sessions.find((x) => x.id === id)
  const kid = kids.find((k) => k.id === kidId)
  const vis = useKidVisual(id, kidId)
  if (!s || !kid) return (<><Top title="Registro visual" back="/sesiones" /><main className="content"><div className="empty">No se encontró este niño en la sesión.</div></main></>)

  const withPhotos = new Set([...(vis?.photos.values() ?? [])].map((p) => p.skillId))
  const shown = SKILLS_VISUAL_ORDER.filter((sk) => VISUAL_SKILLS.includes(sk.id) || withPhotos.has(sk.id))
  const included = visualRows(vis)
  const candidates = SKILLS.filter((sk) => withPhotos.has(sk.id) && vis?.notes.get(sk.id)?.include !== false).length

  return (
    <>
      <Top title="Registro visual" sub={`${kid.name} · ${dateText(s.date)}`} back={`/sesion/${s.id}/informe/${kid.id}`} smartBack />
      <main className="content">
        <p className="hint" style={{ margin: 0 }}>
          Saca las fotos desde el reproductor de cada prueba (botón de cámara). Toca una foto para marcar los errores. Las fotos quedan solo en este celular.
        </p>
        {candidates > MAX_VISUAL_SKILLS && (
          <div className="banner warn">Hay {candidates} habilidades con fotos y en la página entran {MAX_VISUAL_SKILLS}. Desmarca las que no quieras mostrar; si no, van las 4 primeras.</div>
        )}
        {shown.map((sk) => (
          <SkillCard key={sk.id} sessionId={s.id} kidId={kid.id} skill={sk} vis={vis} note={vis?.notes.get(sk.id)} inReport={included.some((r) => r.skill.id === sk.id)} />
        ))}
        <div style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'center', padding: '4px 8px 12px' }}>
          Para otra habilidad, saca una foto desde su prueba y aparecerá aquí.
        </div>
      </main>
    </>
  )
}

const emptyBtn: CSSProperties = { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--blue-dark)', fontSize: 13, fontWeight: 900, textDecoration: 'none', cursor: 'pointer' }

/** Botón que abre la galería del celular y entrega la imagen ya preparada. */
function PickImage({ onImage, style, aria, children }: { onImage: (img: { blob: Blob; w: number; h: number }) => unknown; style: CSSProperties; aria: string; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false)
  return (
    <label aria-label={aria} style={{ ...style, opacity: busy ? 0.5 : 1 }}>
      {busy ? 'Cargando…' : children}
      <input type="file" accept="image/*" hidden disabled={busy} onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = '' // permite volver a elegir la misma imagen
        if (!f) return
        setBusy(true)
        try { await onImage(await imageFromFile(f)) } catch { window.alert('No se pudo abrir esa imagen.') } finally { setBusy(false) }
      }} />
    </label>
  )
}

function SkillCard({ sessionId, kidId, skill, vis, note, inReport }: { sessionId: string; kidId: string; skill: Skill; vis: KidVisual | null; note?: SkillNote; inReport: boolean }) {
  const [comment, setComment] = useState(note?.comment ?? '')
  useEffect(() => { setComment(note?.comment ?? '') }, [note?.comment])
  const phases = phasesOf(skill.id)
  const has = phases.some((ph) => vis?.photos.has(photoId(sessionId, kidId, skill.id, ph.id)))
  const include = note?.include ?? true
  const nums = errorNumbers(skillPhotos(vis, skill.id))
  return (
    <div style={{ background: 'var(--card)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, fontSize: 17, fontWeight: 900 }}>{skill.name}</span>
        {has && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: include ? 'var(--blue-dark)' : 'var(--muted)' }}>
            <input type="checkbox" checked={include} onChange={(e) => saveNote(sessionId, kidId, skill.id, { include: e.target.checked })} style={{ width: 22, height: 22 }} />
            {inReport ? 'En el informe' : include ? 'En el informe (no entra)' : 'No va'}
          </label>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))`, gap: 6 }}>
        {phases.map((ph) => {
          const p = vis?.photos.get(photoId(sessionId, kidId, skill.id, ph.id))
          return (
            <div key={ph.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              {p ? (
                <Link to={`/sesion/${sessionId}/registro/${kidId}/${skill.id}/${ph.id}`} aria-label={`Marcar foto: ${ph.name}`} style={{ borderRadius: 8, overflow: 'hidden', display: 'block', position: 'relative' }}>
                  <PhotoView photo={p} width="100%" height={92} nums={nums} />
                </Link>
              ) : (
                <div style={{ height: 92, borderRadius: 8, border: '1.5px dashed var(--border)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <Link to={`/sesion/${sessionId}/puntuar/${kidId}/${skill.id}`} aria-label={`Sacar foto del video: ${ph.name}`} style={emptyBtn}>Del video</Link>
                  <span style={{ height: 1, background: 'var(--border)', margin: '0 6px' }} />
                  <PickImage aria={`Subir foto del celular: ${ph.name}`} style={emptyBtn}
                    onImage={(img) => savePhoto({ sessionId, kidId, skillId: skill.id, phase: ph.id, ...img })}>Subir</PickImage>
                </div>
              )}
              <span style={{ fontSize: 12, lineHeight: 1.2, color: 'var(--muted)', textAlign: 'center' }}>{ph.name}</span>
            </div>
          )
        })}
      </div>
      {has && (
        <input aria-label={`Comentario de ${skill.name}`} value={comment} maxLength={140} placeholder="Comentario breve (opcional)"
          onChange={(e) => setComment(e.target.value)} onBlur={() => { if (comment !== (note?.comment ?? '')) saveNote(sessionId, kidId, skill.id, { comment }) }}
          style={{ height: 44, borderRadius: 10, border: '1.5px solid var(--border)', padding: '0 12px', fontSize: 15, fontFamily: 'inherit' }} />
      )}
    </div>
  )
}

// ---------------- Pantalla: marcar la foto con círculos/óvalos y líneas ----------------
export function MarkEditor() {
  const { id = '', kidId = '', skillId = '', phase = '' } = useParams()
  const nav = useNavigate()
  const { kids, scores } = useStore()
  const kid = kids.find((k) => k.id === kidId)
  const skill = skillById(skillId)
  const score = scores.find((x) => x.id === scoreId(id, kidId))
  const vis = useKidVisual(id, kidId)
  const note = vis?.notes.get(skillId)
  // Errores: el que se va a poner (se toca la foto), el que espera elegir variante y el que se está editando.
  const [pending, setPending] = useState<string | null>(null)
  const [markKind, setMarkKind] = useState<'ellipse' | 'line'>('ellipse')
  const [choosing, setChoosing] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [assignTo, setAssignTo] = useState<string | null>(null) // marca suelta que recibirá el error elegido
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined)
  const [marks, setMarks] = useState<Mark[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [style, setStyle] = useState(lastStyle)
  const svgRef = useRef<SVGSVGElement>(null)
  const [u, setU] = useState(2) // unidades de foto por píxel de pantalla (para el tamaño de los agarres)
  // Gestos: un dedo sobre una marca la mueve; sobre un agarre la estira, la redirige o la gira; dos dedos la agrandan y la giran.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<
    | { kind: 'handle'; id: string; h: Handle }
    | { kind: 'move'; id: string; last: [number, number] }
    | { kind: 'pinch'; id: string; base: Mark; d0: number; a0: number }
    | null
  >(null)
  const back = `/sesion/${id}/registro/${kidId}`

  useEffect(() => {
    let alive = true
    getPhoto(photoId(id, kidId, skillId, phase)).then((p) => {
      if (!alive) return
      setPhoto(p ?? null)
      setMarks(p?.marks ?? [])
      setSel(null); setPending(null); setChoosing(null)
    }).catch(() => { if (alive) setPhoto(null) })
    return () => { alive = false }
  }, [id, kidId, skillId, phase])

  const H = photo ? (1000 * photo.h) / photo.w : 1000
  const save = (ms: Mark[]) => { setMarks(ms); if (photo) updatePhoto(photo.id, { marks: ms }) }
  const selected = marks.find((m) => m.id === sel) ?? null
  const rotGap = 34 * u

  const toSvg = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const m = svgRef.current?.getScreenCTM()
    if (!m) return null
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return [pt.x, pt.y]
  }
  const twoFingers = () => {
    const [a, b] = [...pointers.current.values()]
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }
  }
  const replace = (m: Mark) => setMarks((ms) => ms.map((x) => (x.id === m.id ? m : x)))

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const m = svgRef.current?.getScreenCTM()
    const uu = m ? 1 / m.a : u
    if (uu !== u) setU(uu)
    if (pointers.current.size >= 2) {
      if (selected) { const t = twoFingers(); gesture.current = { kind: 'pinch', id: selected.id, base: selected, d0: t.d, a0: t.a } }
      return
    }
    const p = toSvg(e)
    if (!p) return
    // Con un error elegido, tocar la foto pone ahí su círculo o su línea.
    if (pending) {
      const m = markAt(markKind, p, H, style, pending)
      save([...marks, m]); setSel(m.id); setPending(null); gesture.current = null
      return
    }
    if (selected) {
      const h = handles(selected, 34 * uu).find((x) => Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) <= 24 * uu)
      if (h) { gesture.current = { kind: 'handle', id: selected.id, h: h.h }; return }
    }
    // La marca de más arriba (la última) tiene prioridad.
    const hit = [...marks].reverse().find((mk) => hits(mk, p, 18 * uu))
    if (hit) { setSel(hit.id); gesture.current = { kind: 'move', id: hit.id, last: p } }
    else { setSel(null); gesture.current = null }
  }
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    const cur = marks.find((x) => x.id === g.id)
    if (!cur) return
    if (g.kind === 'pinch') {
      if (pointers.current.size < 2) return
      const t = twoFingers()
      replace(pinchMark(g.base, t.d / g.d0, t.a - g.a0))
      return
    }
    const p = toSvg(e)
    if (!p) return
    if (g.kind === 'handle') replace(dragHandle(cur, g.h, p))
    else { replace(moveMark(cur, p[0] - g.last[0], p[1] - g.last[1])); g.last = p }
  }
  const onUp = (e: RPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    if (gesture.current) save(marks)
    gesture.current = null
  }

  const [turning, setTurning] = useState(false)
  const turn = async (op: PhotoTurn) => {
    if (!photo || turning) return
    setTurning(true)
    try {
      const img = await turnImage(photo.blob, op)
      const ms = turnMarks(marks, op, H)
      await savePhoto({ sessionId: id, kidId, skillId, phase, ...img, marks: ms })
      const p = await getPhoto(photo.id)
      setPhoto(p ?? null); setMarks(p?.marks ?? [])
    } catch { window.alert('No se pudo girar la foto.') } finally { setTurning(false) }
  }

  const add = (kind: 'ellipse' | 'line') => {
    const m = kind === 'ellipse' ? newEllipse(H, style) : newLine(H, style)
    save([...marks, m]); setSel(m.id)
  }
  const pick = (patch: { color?: MarkColor; width?: MarkWidth }) => {
    const next = { ...style, ...patch }
    setStyle(next); rememberStyle(next)
    if (selected) save(marks.map((m) => (m.id === selected.id ? { ...m, ...patch } : m)))
  }

  const saveLabel = (key: string, text: string) => {
    if (!skill) return
    saveNote(id, kidId, skillId, { labels: { [key]: text.trim().slice(0, 40) || errorVariants(skillId, key, skill.criteria)[0] } })
  }
  const assign = (markId: string, key: string) => { save(marks.map((m) => (m.id === markId ? { ...m, err: key } : m))); setSel(markId) }
  // Con una marca suelta elegida (sin error), el error se le asigna; si no, se pone uno nuevo tocando la foto.
  const pickErr = (key: string) => {
    if (!skill) return
    setEditing(null)
    const target = selected && !selected.err ? selected.id : null
    setAssignTo(target)
    if (!target) setSel(null)
    if (errorVariants(skillId, key, skill.criteria).length > 1 && !note?.labels?.[key]) { setChoosing(key); setPending(null) }
    else if (target) { setChoosing(null); setPending(null); assign(target, key) }
    else { setChoosing(null); setPending(key) }
  }
  const addOther = () => {
    const others = note?.others ?? []
    let n = others.length + 1
    while (others.includes(`o${n}`)) n++
    const key = `o${n}`
    saveNote(id, kidId, skillId, { others: [...others, key], labels: { [key]: 'Otro error' } })
    setEditing(key); setEditText('Otro error')
  }

  if (photo === undefined) return <div className="empty">Cargando…</div>
  if (!photo || !skill) return (<><Top title="Marcar foto" back={back} /><main className="content"><div className="empty">Esta foto ya no está en este celular.</div></main></>)

  const tool: CSSProperties = { height: 46, minWidth: 46, padding: '0 10px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--card)', color: 'var(--ink)', fontSize: 15, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }
  const on: CSSProperties = { border: '2px solid var(--blue)', background: 'var(--blue-soft)' }
  const toolBtn: CSSProperties = { ...tool, height: 44 }
  const label: CSSProperties = { fontSize: 12, fontWeight: 900, color: 'var(--muted)', width: 52, flex: 'none' }
  const cur = selected ? { color: selected.color, width: selected.width } : style
  const hex = cur.color === 'azul' ? '#95A2B4' : MARK_COLORS[cur.color].hex // muestra en los botones (el claro se pinta gris para verse sobre blanco)
  // Errores de la habilidad: los ✗ de la puntuación (en cualquier intento), los agregados a mano y los ya puestos.
  const rowPhotos = skillPhotos(vis, skillId, { ...photo, marks })
  const nums = errorNumbers(rowPhotos)
  const keys: { key: string; when: string }[] = skill.criteria.flatMap((_, i) => {
    const v = score?.marks[`${skillId}:${i}`] ?? [null, null]
    const a = v[0] === 0, b = v[1] === 0
    return a || b ? [{ key: critKey(i), when: a && b ? 'Ambos intentos' : a ? 'Intento 1' : 'Intento 2' }] : []
  })
  for (const k of [...(note?.others ?? []), ...Object.keys(nums)]) if (!keys.some((x) => x.key === k)) keys.push({ key: k, when: k.startsWith('o') ? 'Nota libre' : '' })
  const errs = keys.map(({ key, when }) => ({
    key, when, n: nums[key] ?? 0, label: errorLabel(skillId, key, skill.criteria, note?.labels),
    where: rowPhotos.filter((p) => (p.marks ?? []).some((m) => m.err === key)).map((p) => phaseName(skillId, p.phase).split(' · ')[0]).join(', '),
  }))
  const phases = phasesOf(skillId)
  const choosingVariants = choosing ? errorVariants(skillId, choosing, skill.criteria) : []
  const pendingLabel = pending ? errorLabel(skillId, pending, skill.criteria, note?.labels) : ''

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#0F1720' }}>
      <header style={{ background: 'var(--card)', padding: 'calc(12px + env(safe-area-inset-top)) 10px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="icon-btn light" aria-label="Volver" onClick={() => goBack(nav, back)}>✕</button>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}>
          <span style={{ fontSize: 17, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{skill.name} · {phaseName(skillId, phase)}</span>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{kid?.name}</span>
        </div>
        <button className="icon-btn light" aria-label="Listo" onClick={() => goBack(nav, back)} style={{ width: 'auto', padding: '0 12px', fontWeight: 900 }}>Listo</button>
      </header>
      <div role="tablist" aria-label="Fases" style={{ display: 'flex', gap: 4, padding: '0 10px 8px', background: 'var(--card)', borderBottom: '1px solid var(--line)' }}>
        {phases.map((ph) => {
          const on = ph.id === phase
          const p = vis?.photos.get(photoId(id, kidId, skillId, ph.id))
          const hasErr = (on ? marks : p?.marks ?? []).some((m) => m.err)
          return (
            <button key={ph.id} role="tab" aria-selected={on} disabled={!p} onClick={() => nav(`/sesion/${id}/registro/${kidId}/${skillId}/${ph.id}`, { replace: true })}
              style={{ flex: 1, minWidth: 0, minHeight: 40, borderRadius: 8, fontSize: 12, fontWeight: 900, lineHeight: 1.15, padding: '2px 4px', position: 'relative',
                border: on ? '2px solid var(--blue)' : 'none', background: on ? 'var(--blue-soft)' : 'var(--bg)', color: on ? 'var(--blue-dark)' : p ? 'var(--muted)' : '#B8C4CF' }}>
              {ph.name.split(' · ')[0]}
              {hasErr && <span aria-hidden="true" style={{ position: 'absolute', top: 4, right: 5, width: 7, height: 7, borderRadius: 4, background: '#F2694B' }} />}
            </button>
          )
        })}
      </div>

      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}>
        <svg ref={svgRef} viewBox={`0 0 1000 ${H}`} preserveAspectRatio="xMidYMid meet"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          style={{ width: '100%', maxHeight: '42vh', touchAction: 'none', display: 'block', overflow: 'visible', cursor: pending ? 'crosshair' : 'default', outline: pending ? '3px solid var(--danger-line)' : 'none' }} role="img" aria-label="Foto con marcas">
          <PhotoImage photo={photo} H={H} />
          <Marks marks={marks} nums={nums} badgeR={12 * u} />
          {selected && <MarkHandles m={selected} u={u} rotGap={rotGap} />}
        </svg>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', background: 'var(--card)', padding: '10px 10px calc(10px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 13, color: pending ? 'var(--danger-ink)' : 'var(--muted)', fontWeight: pending ? 900 : 400, textAlign: 'center', minHeight: 34 }}>
          {pending ? `Toca la foto donde se ve «${pendingLabel}».`
            : choosing ? 'Elige cómo se ve este error en las fotos.'
            : selected && !selected.err && errs.length ? 'Marca sin error: toca un error de la lista para asignárselo, o ajústala.'
            : !selected ? (errs.length ? 'Toca un error de la lista y luego la foto donde se ve. Toca una marca para ajustarla.' : marks.length ? 'Toca una marca para elegirla, o agrega otra.' : 'Agrega un círculo o una línea.')
            : selected.type === 'ellipse' ? 'Arrastra el óvalo para moverlo. Los puntos de la derecha y de abajo lo deforman; el de arriba lo gira. Con dos dedos lo agrandas.'
              : 'Arrastra la línea para moverla. Arrastra un extremo para alargarla o cambiar su dirección.'}
        </div>
        {pending && (
          <div role="radiogroup" aria-label="Tipo de marca" style={{ display: 'flex', gap: 6 }}>
            <button role="radio" aria-checked={markKind === 'ellipse'} onClick={() => setMarkKind('ellipse')} style={{ ...markKind === 'ellipse' ? { ...toolBtn, ...on } : toolBtn, flex: 1 }}>○ Círculo</button>
            <button role="radio" aria-checked={markKind === 'line'} onClick={() => setMarkKind('line')} style={{ ...markKind === 'line' ? { ...toolBtn, ...on } : toolBtn, flex: 1 }}>／ Línea</button>
            <button onClick={() => setPending(null)} style={{ ...toolBtn, border: 'none', color: 'var(--muted)' }}>Cancelar</button>
          </div>
        )}
        {choosing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--danger-soft)', borderRadius: 12, padding: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 900, color: 'var(--danger-ink)' }}>¿Qué se ve en la foto?</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {choosingVariants.map((v) => (
                <button key={v} onClick={() => { saveLabel(choosing, v); setChoosing(null); if (assignTo) { assign(assignTo, choosing); setAssignTo(null) } else setPending(choosing) }}
                  style={{ minHeight: 40, borderRadius: 20, padding: '4px 14px', border: '2px solid var(--danger)', background: 'var(--card)', color: 'var(--danger-ink)', fontSize: 14, fontWeight: 900 }}>{v}</button>
              ))}
            </div>
          </div>
        )}
        <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--muted)', letterSpacing: '.04em' }}>ERRORES EN {skill.name.toUpperCase()}</span>
        {errs.length === 0 && <span style={{ fontSize: 13, color: 'var(--muted)' }}>No hay criterios marcados ✗ en la puntuación de esta prueba.</span>}
        {errs.map((er) => (
          <div key={er.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 4px 2px 8px', borderRadius: 12, border: pending === er.key ? '2px solid var(--danger)' : '1.5px solid var(--line)', background: pending === er.key ? 'var(--danger-soft)' : 'var(--card)' }}>
              <button onClick={() => pickErr(er.key)} style={{ flex: 1, minHeight: 44, border: 'none', background: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: 0, textAlign: 'left' }}>
                <span aria-hidden="true" style={{ flex: 'none', width: 26, height: 26, borderRadius: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 900, ...(er.n ? { background: '#F2694B', color: '#fff' } : { background: 'var(--danger-soft)', color: 'var(--danger)' }) }}>{er.n || '✗'}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 900, color: 'var(--ink)' }}>{er.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{[er.when, er.n ? `en ${er.where}` : 'sin poner'].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
              <button aria-label={`Editar texto de ${er.label}`} onClick={() => { if (editing === er.key) setEditing(null); else { setEditing(er.key); setEditText(er.label) } }}
                style={{ width: 44, height: 44, border: 'none', background: 'none', color: 'var(--blue)', fontSize: 18 }}>✎</button>
            </div>
            {editing === er.key && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Texto en la leyenda
                  <input value={editText} maxLength={40} autoFocus onChange={(e) => setEditText(e.target.value)}
                    style={{ height: 44, borderRadius: 10, border: '1.5px solid var(--blue)', padding: '0 10px', fontSize: 15, fontFamily: 'inherit' }} />
                </label>
                <button onClick={() => { saveLabel(er.key, editText); setEditing(null) }} style={{ height: 44, padding: '0 14px', border: 'none', borderRadius: 10, background: 'var(--blue)', color: '#fff', fontSize: 14, fontWeight: 900 }}>Listo</button>
              </div>
            )}
          </div>
        ))}
        <button onClick={addOther} style={{ height: 44, borderRadius: 12, border: '1.5px dashed var(--border)', background: 'var(--card)', color: 'var(--ink)', fontSize: 14, fontWeight: 900 }}>+ Otro error</button>
        <div style={{ height: 1, background: 'var(--line)', margin: '2px 0' }} />
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={label}>Foto</span>
          <button style={{ ...tool, flex: 1, opacity: turning ? 0.5 : 1 }} disabled={turning} aria-label="Girar la foto a la izquierda" onClick={() => turn('izq')}>⟲ Girar</button>
          <button style={{ ...tool, flex: 1, opacity: turning ? 0.5 : 1 }} disabled={turning} aria-label="Girar la foto a la derecha" onClick={() => turn('der')}>Girar ⟳</button>
          <button style={{ ...tool, flex: 1, opacity: turning ? 0.5 : 1 }} disabled={turning} aria-label="Voltear la foto como espejo" onClick={() => turn('espejo')}>⇋ Voltear</button>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button style={{ ...tool, flex: 1 }} onClick={() => add('ellipse')}>
            <svg width="22" height="16" aria-hidden="true"><ellipse cx="11" cy="8" rx="9" ry="6" fill="none" stroke={hex} strokeWidth="2" /></svg>+ Círculo
          </button>
          <button style={{ ...tool, flex: 1 }} onClick={() => add('line')}>
            <svg width="22" height="16" aria-hidden="true"><line x1="3" y1="13" x2="19" y2="3" stroke={hex} strokeWidth="2.5" strokeLinecap="round" /></svg>+ Línea
          </button>
        </div>
        <div role="radiogroup" aria-label="Color" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={label}>Color</span>
          {(Object.keys(MARK_COLORS) as MarkColor[]).map((c) => (
            <button key={c} role="radio" aria-checked={cur.color === c} onClick={() => pick({ color: c })} style={{ ...tool, flex: 1, ...(cur.color === c ? on : {}) }}>
              <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 8, background: MARK_COLORS[c].hex, boxShadow: MARK_COLORS[c].outline ? `inset 0 0 0 1.5px ${MARK_COLORS[c].outline}` : undefined }} />{MARK_COLORS[c].label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Grosor" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={label}>Grosor</span>
          {(Object.keys(MARK_WIDTHS) as MarkWidth[]).map((w, i) => (
            <button key={w} role="radio" aria-checked={cur.width === w} onClick={() => pick({ width: w })} style={{ ...tool, flex: 1, ...(cur.width === w ? on : {}) }}>
              <span aria-hidden="true" style={{ width: 18, height: [1.5, 3, 5][i], borderRadius: 3, background: hex }} />{MARK_WIDTHS[w].label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {selected && (
            <button onClick={() => { save(marks.filter((m) => m.id !== selected.id)); setSel(null) }}
              style={{ ...tool, color: 'var(--danger)' }}>Borrar marca</button>
          )}
          {selected?.err && (
            <button onClick={() => save(marks.map((m) => (m.id === selected.id ? { ...m, err: undefined } : m)))} style={tool}>Quitar error</button>
          )}
          <PickImage aria="Reemplazar foto por otra del celular" style={{ ...tool, marginLeft: selected ? 0 : undefined }} onImage={async (img) => {
            const keep = marks.length > 0 && !window.confirm('¿Quitar las marcas de la foto anterior?\n\nAceptar: la foto nueva queda sin marcas.\nCancelar: se conservan las marcas.')
            await savePhoto({ sessionId: id, kidId, skillId, phase, ...img, ...(keep ? { marks } : {}) })
            const p = await getPhoto(photo.id)
            setPhoto(p ?? null); setMarks(p?.marks ?? []); setSel(null)
          }}>Reemplazar foto</PickImage>
          <button onClick={async () => { if (window.confirm('¿Borrar esta foto del registro visual?')) { await deletePhoto(photo.id); goBack(nav, back) } }}
            style={{ marginLeft: 'auto', border: 'none', background: 'none', color: 'var(--danger)', fontSize: 13, fontWeight: 900, height: 40 }}>Borrar foto</button>
        </div>
      </div>
    </div>
  )
}

function PhotoImage({ photo, H }: { photo: Photo; H: number }) {
  const url = useBlobUrl(photo.blob)
  return url ? <image href={url} x={0} y={0} width={1000} height={H} /> : null
}

// ---------------- Página 3 del informe ----------------
export const VISUAL_TITLE = 'Registro visual del movimiento'
export function VisualPageBody({ rows, styles }: { rows: VisualRow[]; styles: { INK: string; MUTED: string; HAIR: string; PANEL: string; SERIF: string; eyebrow: CSSProperties } }) {
  const { INK, MUTED, HAIR, PANEL, SERIF, eyebrow } = styles
  const COLS = 4, GAP = 12, W = 696
  const cellW = (W - GAP * (COLS - 1)) / COLS
  const avail = 770
  const rowH = avail / Math.max(rows.length, 2)
  // La leyenda de errores va una vez debajo de cada fila: la foto se achica lo justo para que entre.
  const photoHOf = (r: VisualRow) => Math.max(60, Math.min(cellW * 1.25, rowH - 64 - (r.legend.length ? (r.legend.length > 3 ? 36 : 20) : 0)))
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontFamily: SERIF, fontSize: 38, fontWeight: 600, lineHeight: 1, color: INK }}>{VISUAL_TITLE}</span>
          <span style={{ fontSize: 13, lineHeight: 1.5 }}>Fotos tomadas durante la evaluación, fase por fase, con marcas del evaluador.</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {rows.map((r) => (
          <div key={r.skill.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, borderBottom: `1px solid ${HAIR}`, paddingBottom: 6 }}>
              <span style={{ ...eyebrow, fontWeight: 700, color: INK, flex: 'none' }}>{r.skill.name}</span>
              {r.comment && <span style={{ fontSize: 13, lineHeight: 1.4 }}>{r.comment}</span>}
            </div>
            <div style={{ display: 'flex', gap: GAP }}>
              {r.photos.map((p) => (
                <div key={p.id} style={{ width: cellW, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <PhotoView photo={p} width={cellW} height={photoHOf(r)} bg={PANEL} nums={r.nums} />
                  <span style={{ fontSize: 12, color: MUTED, textAlign: 'center', lineHeight: 1.3 }}>{phaseName(p.skillId, p.phase)}</span>
                </div>
              ))}
            </div>
            {r.legend.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
                {r.legend.map((l) => (
                  <span key={l.n} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: INK, lineHeight: 1.3 }}>
                    <span aria-hidden="true" style={{ flex: 'none', width: 15, height: 15, borderRadius: 8, background: l.color, color: l.ink, boxShadow: l.outline ? `inset 0 0 0 1px ${l.outline}` : undefined, fontSize: 9.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>{l.n}</span>
                    {l.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
