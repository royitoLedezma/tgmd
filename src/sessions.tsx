import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore, createSession, updateSession, deleteSession, scoreId, type Session, type SessionMode, type Kid, type Folder, type Score } from './store'
import { progress } from './scoring'
import { deleteSessionPhotos } from './photos'
import { useSessionClips, deleteSessionClips, deleteSessionVideos, videosMB, useStorageInfo, type ClipMeta } from './clips'
import { CLIPS_PER_KID, MARKS_PER_KID } from './skills'
import { ageText } from './age'
import { Sheet, Icon, Top } from './ui'
import { tooSoonWarning } from './results'

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export function dateText(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
const plural = (n: number) => `${n} ${n === 1 ? 'niño' : 'niños'}`

export function okCount(clips: Map<string, ClipMeta> | null, kidId?: string) {
  if (!clips) return 0
  let n = 0
  clips.forEach((c) => { if (c.status === 'ok' && (!kidId || c.kidId === kidId)) n++ })
  return n
}

// ---------------- Lista de sesiones ----------------
/** Nombre del grupo de la sesión: carpetas involucradas y, para niños sin carpeta, su nombre. */
export function sessionTitle(s: Session, kids: Kid[], folders: Folder[]): string {
  const names: string[] = []
  for (const kid of s.kidIds) {
    const k = kids.find((x) => x.id === kid)
    if (!k) continue
    const n = k.folderId ? folders.find((f) => f.id === k.folderId)?.name ?? 'Carpeta' : k.name
    if (!names.includes(n)) names.push(n)
  }
  if (!names.length) return 'Sesión sin niños'
  return names.length > 3 ? `${names.slice(0, 3).join(' + ')} y ${names.length - 3} más` : names.join(' + ')
}

/** Estado de la sesión: terminada = todos los criterios de todos los niños puntuados. */
export function sessionStatus(s: Session, scores: Score[], clips: Map<string, ClipMeta> | null) {
  if (!s.kidIds.length) return { done: false, label: 'Sin niños' }
  const marked = s.kidIds.reduce((n, k) => n + progress(scores.find((x) => x.id === scoreId(s.id, k))).marked, 0)
  const totalMarks = s.kidIds.length * MARKS_PER_KID
  if (marked >= totalMarks) return { done: true, label: 'Terminada' }
  const videos = okCount(clips), totalVideos = s.kidIds.length * CLIPS_PER_KID
  if (clips && clips.size > 0 && videos < totalVideos) return { done: false, label: 'Falta grabar' }
  return { done: false, label: marked ? 'Falta puntuar' : 'Pendiente' }
}

function SessionCard({ s }: { s: Session }) {
  const { kids, folders, scores } = useStore()
  const clips = useSessionClips(s.id)
  const total = s.kidIds.length * CLIPS_PER_KID
  const done = okCount(clips)
  const st = sessionStatus(s, scores, clips)
  const color = st.done ? 'var(--blue)' : 'var(--accent)'
  return (
    <Link to={`/sesion/${s.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
      <span className="grow">
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="title">{sessionTitle(s, kids, folders)}</span>
          <span style={{ fontSize: 12, fontWeight: 900, padding: '3px 8px', borderRadius: 6, background: color, color: '#fff' }}>{st.label}</span>
        </span>
        <span className="meta">{dateText(s.date)} · {plural(s.kidIds.length)}</span>
        <span className="meta">{total ? `${done} de ${total} videos grabados` : 'Sin niños todavía'}</span>
      </span>
      {Icon.chevron}
    </Link>
  )
}

export function SessionList() {
  const { sessions } = useStore()
  const nav = useNavigate()
  return (
    <>
      <Top title="Sesiones" sub="Grabación en la cancha" />
      <main className="content">
        {sessions.length === 0 && (
          <div className="hint">Una sesión es un día de evaluación. Agregas a los niños (de una o varias carpetas) y grabas sus pruebas.</div>
        )}
        {sessions.map((s) => <SessionCard key={s.id} s={s} />)}
      </main>
      <div className="footer">
        <button className="btn primary" onClick={() => nav(`/sesion/${createSession()}`)}>+ Nueva sesión</button>
      </div>
    </>
  )
}

// ---------------- Detalle de una sesión ----------------
export function SessionView() {
  const { id = '' } = useParams()
  const { sessions, kids, folders, scores } = useStore()
  const nav = useNavigate()
  const s = sessions.find((x) => x.id === id)
  const clips = useSessionClips(id)
  const storage = useStorageInfo()
  const [sheet, setSheet] = useState<null | 'folders' | { folderId: string | null } | 'delete' | 'videos' | 'menu' | 'settings' | 'add'>(null)
  const [picked, setPicked] = useState<string[]>([])

  if (!s) return (<><Top title="Sesión" back="/sesiones" /><main className="content"><div className="empty">Esta sesión ya no existe.</div></main></>)

  const sessionKids = s.kidIds.map((kid) => kids.find((k) => k.id === kid)).filter(Boolean) as typeof kids
  const setMode = (mode: SessionMode) => updateSession(s.id, { mode })
  const removeKid = (kidId: string) => updateSession(s.id, { kidIds: s.kidIds.filter((x) => x !== kidId), absent: s.absent.filter((x) => x !== kidId) })
  const folderKids = (fid: string | null) => kids.filter((k) => (fid === null ? !k.folderId : k.folderId === fid))
  const addPicked = () => { updateSession(s.id, { kidIds: [...s.kidIds, ...picked.filter((p) => !s.kidIds.includes(p))] }); setPicked([]); setSheet(null) }

  // Avance: videos grabados y niños con la puntuación completa. El botón principal es el siguiente paso.
  const totalVideos = sessionKids.length * CLIPS_PER_KID
  const videos = okCount(clips)
  const scoredKids = s.kidIds.filter((k) => progress(scores.find((x) => x.id === scoreId(s.id, k))).marked >= MARKS_PER_KID).length
  const recDone = totalVideos > 0 && videos >= totalVideos
  const deleted = !!clips && [...clips.values()].some((c) => c.deleted)
  const next: 'grabar' | 'puntuar' | 'resultados' = scoredKids >= sessionKids.length && sessionKids.length ? 'resultados' : recDone || deleted ? 'puntuar' : 'grabar'
  const mixed = new Set(sessionKids.map((k) => k.folderId ?? '')).size > 1
  const stepBtn = (on: boolean) => ({ height: 50, borderRadius: 12, fontSize: 15, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%',
    ...(on ? { border: 'none', background: 'var(--blue)', color: '#fff' } : { border: '1.5px solid var(--border)', background: 'var(--card)', color: 'var(--blue-dark)' }) }) as const
  const bar = (pct: number) => (
    <span style={{ height: 5, borderRadius: 3, background: 'var(--line)', overflow: 'hidden', display: 'block' }}>
      <span style={{ display: 'block', height: '100%', width: `${Math.min(100, pct)}%`, background: 'var(--blue)' }} />
    </span>
  )

  return (
    <>
      <Top title={sessionTitle(s, kids, folders)} sub={`${dateText(s.date)} · ${sessionKids.length ? plural(sessionKids.length) : 'Agrega a los niños'}`}
        back="/sesiones" right={<button className="icon-btn" aria-label="Más opciones de la sesión" onClick={() => setSheet('menu')}>{Icon.more}</button>} />
      <main className="content">
        <button className="card" onClick={() => setSheet('settings')} style={{ minHeight: 0, padding: '10px 12px' }}>
          <span className="grow">
            <span className="meta" style={{ fontSize: 12 }}>Fecha y forma de grabar</span>
            <span style={{ fontSize: 15, fontWeight: 900 }}>{dateText(s.date)} · {s.mode === 'grupal' ? 'Grupal, por estaciones' : 'Individual, por niño'}</span>
          </span>
          <span style={{ fontSize: 14, fontWeight: 900, color: 'var(--blue-dark)' }}>Cambiar</span>
        </button>

        {sessionKids.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, minHeight: 0, padding: '10px 12px' }}>
              <span className="meta" style={{ fontSize: 12 }}>Grabación</span>
              <span style={{ fontSize: 18, fontWeight: 900 }}>{deleted && !videos ? 'Videos borrados' : `${videos} / ${totalVideos}`}</span>
              {bar(totalVideos ? (videos / totalVideos) * 100 : 0)}
            </div>
            <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, minHeight: 0, padding: '10px 12px' }}>
              <span className="meta" style={{ fontSize: 12 }}>Puntuación</span>
              <span style={{ fontSize: 18, fontWeight: 900 }}>{scoredKids} de {plural(sessionKids.length)}</span>
              {bar((scoredKids / sessionKids.length) * 100)}
            </div>
          </div>
        )}

        <div className="section-title">Niños</div>
        {sessionKids.map((k) => {
          const done = okCount(clips, k.id)
          const folder = folders.find((f) => f.id === k.folderId)?.name ?? 'Sin carpeta'
          const warn = !k.birthDate ? 'Falta la fecha de nacimiento' : !k.sex ? 'Falta el sexo' : tooSoonWarning(sessions, k.id, s)
          const meta = [`${done} de ${CLIPS_PER_KID} videos`, s.absent.includes(k.id) ? 'Ausente' : k.birthDate ? ageText(k.birthDate) : '', mixed ? folder : ''].filter(Boolean).join(' · ')
          return (
            <div key={k.id} className="card" style={{ padding: '10px 4px 10px 14px', minHeight: 56 }}>
              <span className="grow">
                <span className="title" style={{ fontSize: 16 }}>{k.name}</span>
                <span className="meta">{meta}</span>
                {warn && <span className="tag-warn">{warn}</span>}
              </span>
              <button className="icon-btn light" style={{ background: 'transparent', color: 'var(--muted)' }} aria-label={`Quitar a ${k.name} de la sesión`} onClick={() => removeKid(k.id)}>✕</button>
            </div>
          )
        })}
        <button onClick={() => setSheet('add')} style={{ alignSelf: 'center', border: 'none', background: 'none', color: 'var(--blue-dark)', fontSize: 15, fontWeight: 900, padding: '10px 16px', minHeight: 44 }}>+ Agregar niños</button>
      </main>
      <div className="footer">
        <div style={{ display: 'grid', gridTemplateColumns: next === 'grabar' ? '1.4fr 1fr 1fr' : next === 'puntuar' ? '1fr 1.4fr 1fr' : '1fr 1fr 1.4fr', gap: 8 }}>
          <button style={stepBtn(next === 'grabar')} disabled={!sessionKids.length} onClick={() => nav(`/sesion/${s.id}/grabar`)}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--accent)' }} />Grabar
          </button>
          <button style={stepBtn(next === 'puntuar')} disabled={!sessionKids.length} onClick={() => nav(`/sesion/${s.id}/puntuar`)}>✓ Puntuar</button>
          <button style={stepBtn(next === 'resultados')} disabled={!sessionKids.length} onClick={() => nav(`/sesion/${s.id}/resultados`)}>Resultados</button>
        </div>
      </div>

      {sheet === 'menu' && (
        <Sheet title="Opciones de la sesión" onClose={() => setSheet(null)}>
          {videosMB(clips) > 0 && <button className="btn soft" onClick={() => setSheet('videos')}>Borrar solo los videos ({videosMB(clips) < 1 ? '<1' : Math.round(videosMB(clips))} MB)</button>}
          {deleted && videosMB(clips) === 0 && <p>Los videos de esta sesión ya se borraron. Los puntajes e informes se conservan.</p>}
          {storage && <p className="hint">Espacio usado por la app: {storage.usedMB} MB · libre aprox.: {(storage.freeMB / 1000).toFixed(1)} GB</p>}
          <button className="btn soft danger-text" onClick={() => setSheet('delete')}>Eliminar sesión</button>
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title="Fecha y forma de grabar" onClose={() => setSheet(null)}>
          <div className="field">
            <label htmlFor="sdate">Fecha del test</label>
            <input id="sdate" className="input" type="date" value={s.date} onChange={(e) => e.target.value && updateSession(s.id, { date: e.target.value })} />
          </div>
          <div className="field">
            <span className="label">¿Cómo vas a grabar?</span>
            <div className="seg c2">
              <button className={s.mode === 'grupal' ? 'on' : ''} aria-pressed={s.mode === 'grupal'} onClick={() => setMode('grupal')}>Grupal · por estaciones</button>
              <button className={s.mode === 'individual' ? 'on' : ''} aria-pressed={s.mode === 'individual'} onClick={() => setMode('individual')}>Individual · por niño</button>
            </div>
            <span className="hint">{s.mode === 'grupal' ? 'Grabas una prueba con todos los niños y luego pasas a la siguiente.' : 'Grabas las 12 pruebas de un niño y luego pasas al siguiente.'}</span>
          </div>
        </Sheet>
      )}
      {sheet === 'add' && (
        <Sheet title="Agregar niños" onClose={() => setSheet(null)}>
          <button className="btn soft" onClick={() => setSheet('folders')}>De una carpeta</button>
          <button className="btn soft" onClick={() => nav(`/nino/nuevo?sesion=${s.id}`)}>Niño nuevo</button>
        </Sheet>
      )}
      {sheet === 'folders' && (
        <Sheet title="Agregar desde una carpeta" onClose={() => setSheet(null)}>
          {folders.map((f) => (
            <button key={f.id} className="btn soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} onClick={() => { setPicked([]); setSheet({ folderId: f.id }) }}>
              <span>{f.name}</span><span className="meta" style={{ color: 'var(--muted)', fontSize: 13 }}>{plural(folderKids(f.id).length)}</span>
            </button>
          ))}
          <button className="btn soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} onClick={() => { setPicked([]); setSheet({ folderId: null }) }}>
            <span>Sin carpeta</span><span className="meta" style={{ color: 'var(--muted)', fontSize: 13 }}>{plural(folderKids(null).length)}</span>
          </button>
        </Sheet>
      )}
      {sheet && typeof sheet === 'object' && (
        <Sheet title={sheet.folderId ? folders.find((f) => f.id === sheet.folderId)?.name ?? '' : 'Sin carpeta'} onClose={() => setSheet(null)}>
          {folderKids(sheet.folderId).length === 0 && <p>Esta carpeta está vacía.</p>}
          {folderKids(sheet.folderId).map((k) => {
            const inS = s.kidIds.includes(k.id)
            const sel = picked.includes(k.id)
            return (
              <button key={k.id} disabled={inS} aria-pressed={sel}
                onClick={() => setPicked(sel ? picked.filter((x) => x !== k.id) : [...picked, k.id])}
                style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: 12, padding: '0 12px', fontSize: 16, fontWeight: 700, textAlign: 'left',
                  border: sel ? '2px solid var(--blue)' : '1.5px solid var(--line)', background: sel ? 'var(--blue-soft)' : 'var(--card)', opacity: inS ? 0.55 : 1 }}>
                <span style={{ width: 24, height: 24, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 15,
                  ...(inS || sel ? { background: 'var(--blue)', color: '#fff' } : { border: '2px solid var(--dashed)' }) }}>{inS || sel ? '✓' : ''}</span>
                <span style={{ flex: 1 }}>{k.name}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{inS ? 'Ya está en la sesión' : ''}</span>
              </button>
            )
          })}
          <button className="btn primary" disabled={!picked.length} onClick={addPicked}>{picked.length ? `Agregar ${picked.length} a la sesión` : 'Elige uno o más niños'}</button>
        </Sheet>
      )}
      {sheet === 'videos' && (() => {
        const st = sessionStatus(s, scores, clips)
        return (
          <Sheet title="¿Borrar los videos de esta sesión?" onClose={() => setSheet(null)}>
            <p>Se liberan unos {Math.max(1, Math.round(videosMB(clips)))} MB del celular. <strong>Se conservan</strong> la sesión, los niños, los puntajes, las conclusiones, los informes y el Excel.</p>
            {!st.done && <div className="banner warn">Esta sesión todavía no está terminada ({st.label.toLowerCase()}). Sin los videos ya no podrás revisarlos para puntuar.</div>}
            <button className="btn danger" onClick={async () => { await deleteSessionVideos(s.id); setSheet(null) }}>Sí, borrar solo los videos</button>
          </Sheet>
        )
      })()}
      {sheet === 'delete' && (
        <Sheet title="¿Eliminar esta sesión?" onClose={() => setSheet(null)}>
          <p>Se borran también sus {okCount(clips)} videos de este celular. Los niños no se borran.</p>
          <button className="btn danger" onClick={async () => { await deleteSessionClips(s.id); await deleteSessionPhotos(s.id); deleteSession(s.id); nav('/sesiones') }}>Sí, eliminar sesión y videos</button>
        </Sheet>
      )}
    </>
  )
}
