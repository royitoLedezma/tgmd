import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore, scoreId, type Kid, type Session } from './store'
import { computeResult, monthsText, addMonths, dateFromIso, type SubtestResult } from './calc'
import { Icon, Top } from './ui'
import { dateText } from './sessions'

function ageLong(a: { years: number; months: number; days: number } | null) {
  if (!a) return '—'
  return `${a.years} ${a.years === 1 ? 'año' : 'años'}, ${a.months} ${a.months === 1 ? 'mes' : 'meses'}, ${a.days} ${a.days === 1 ? 'día' : 'días'}`
}

/** Sesiones anteriores en las que el niño ya fue evaluado. */
export function previousSessions(sessions: Session[], kidId: string, before: Session) {
  return sessions
    .filter((s) => s.id !== before.id && s.kidIds.includes(kidId) && s.date <= before.date)
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** Aviso si entre este test y el anterior hay menos de 1 mes. */
export function tooSoonWarning(sessions: Session[], kidId: string, current: Session): string | null {
  const prev = previousSessions(sessions, kidId, current)[0]
  if (!prev) return null
  if (current.date < addMonths(prev.date, 1)) {
    return `Último test el ${dateText(prev.date)}: debe pasar al menos 1 mes (desde el ${dateText(addMonths(prev.date, 1))}).`
  }
  return null
}

export function ResultList() {
  const { id = '' } = useParams()
  const { sessions, kids, scores, norms } = useStore()
  const s = sessions.find((x) => x.id === id)
  if (!s) return (<><Top title="Resultados" back="/sesiones" /><main className="content"><div className="empty">Esta sesión ya no existe.</div></main></>)
  const list = s.kidIds.map((k) => kids.find((x) => x.id === k)).filter(Boolean) as Kid[]
  return (
    <>
      <Top title="Resultados" sub={dateText(s.date)} back={`/sesion/${s.id}`} />
      <main className="content">
        {list.length > 0 && (
          <Link to={`/sesion/${s.id}/informe`} className="btn primary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Informes y Excel de todo el grupo</Link>
        )}
        {!norms && <div className="banner warn">Faltan las tablas normativas. Cárgalas en <Link to="/ajustes">Ajustes</Link> para ver puntajes estándar, percentiles, edad equivalente y GMQ.</div>}
        {list.map((k) => {
          const r = computeResult(k, scores.find((x) => x.id === scoreId(s.id, k.id)), s.date, norms)
          return (
            <Link key={k.id} to={`/sesion/${s.id}/resultados/${k.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="grow">
                <span className="title">{k.name}</span>
                <span className="meta">
                  {r.gmq !== null ? `GMQ ${r.gmq} · ${r.rating?.es}` : `Locomoción ${r.loc.raw}/48 · Control de objetos ${r.obj.raw}/48`}
                </span>
                {r.unmarked > 0 && <span className="tag-warn">Faltan {r.unmarked} marcas</span>}
              </span>
              {Icon.chevron}
            </Link>
          )
        })}
      </main>
    </>
  )
}

/** Barra con avance respecto del test anterior: azul marino = base, coral = mejora, rayado gris = retroceso. */
function DeltaBar({ cur, prev, h = 6 }: { cur: number; prev?: number; h?: number }) {
  const base = prev !== undefined ? Math.min(cur, prev) : cur
  const d = prev !== undefined ? cur - prev : 0
  return (
    <span style={{ height: h, borderRadius: h / 2, background: 'var(--line)', overflow: 'hidden', display: 'flex' }}>
      <span style={{ width: `${base}%`, background: 'var(--blue)' }} />
      {d > 0.05 && <span style={{ width: `${d}%`, background: 'var(--accent)' }} />}
      {d < -0.05 && <span style={{ width: `${-d}%`, background: 'repeating-linear-gradient(135deg, #8A96A8 0 3px, transparent 3px 6px)' }} />}
    </span>
  )
}
/** Diferencia con el test anterior: "+9.0" en coral si mejoró, "−13" en plomo si bajó, nada si no cambió. */
function Delta({ d, digits = 1, size = 13 }: { d: number | null; digits?: number; size?: number }) {
  if (d === null || Math.abs(d) < (digits ? 0.05 : 0.5)) return null
  return <span style={{ fontSize: size, fontWeight: 900, color: d > 0 ? 'var(--accent-ink)' : '#8A96A8' }}>{d > 0 ? '+' : '−'}{Math.abs(d).toFixed(digits)}</span>
}

function TechCard({ title, r }: { title: string; r: SubtestResult }) {
  const cell = (label: string, value: string) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{label}</span>
      <span style={{ fontSize: 17, fontWeight: 900 }}>{value}</span>
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 900, color: 'var(--muted)' }}>{title}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        {cell('Bruto', `${r.raw}/${r.max}`)}
        {cell('Estándar', r.ss !== null ? String(r.ss) : '—')}
        {cell('Percentil', r.percentile ?? '—')}
        {cell('Edad eq.', r.ae ?? '—')}
      </div>
    </div>
  )
}

export function ResultView() {
  const { id = '', kidId = '' } = useParams()
  const { sessions, kids, scores, norms } = useStore()
  const nav = useNavigate()
  const [tech, setTech] = useState(false)
  const s = sessions.find((x) => x.id === id)
  const kid = kids.find((k) => k.id === kidId)
  if (!s || !kid) return (<><Top title="Resultados" back={`/sesion/${id}/resultados`} /><main className="content"><div className="empty">No se encontró.</div></main></>)
  const r = computeResult(kid, scores.find((x) => x.id === scoreId(s.id, kid.id)), s.date, norms)
  // Test anterior (el último puntuado antes de este), para mostrar mejoras y retrocesos.
  const prevS = previousSessions(sessions, kid.id, s).find((x) => scores.some((sc) => sc.id === scoreId(x.id, kid.id)))
  const p = prevS ? computeResult(kid, scores.find((x) => x.id === scoreId(prevS.id, kid.id)), prevS.date, norms) : null
  const soon = tooSoonWarning(sessions, kid.id, s)
  const next = addMonths(s.date, 3)
  const earliest = addMonths(s.date, 1)
  const nextIsPast = dateFromIso(next) < new Date()
  const LEVELS = ['Muy pobre', 'Pobre', 'Bajo el promedio', 'Promedio', 'Sobre el promedio', 'Superior', 'Muy superior']
  const lvl = r.rating ? LEVELS.indexOf(r.rating.es) : -1, plvl = p?.rating ? LEVELS.indexOf(p.rating.es) : -1
  const lvlD = lvl >= 0 && plvl >= 0 ? lvl - plvl : 0
  const area = (title: string, cur: SubtestResult, prev?: SubtestResult) => (
    <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, minHeight: 0, padding: 12 }}>
      <span className="meta" style={{ fontSize: 12 }}>{title}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: 24, fontWeight: 900 }}>{cur.pct.toFixed(1)} %</span>
        <Delta d={prev ? cur.pct - prev.pct : null} />
      </span>
      <DeltaBar cur={cur.pct} prev={prev?.pct} />
    </div>
  )

  return (
    <>
      <Top title={kid.name} sub={`Test del ${dateText(s.date)} · ${ageLong(r.age)}`} back={`/sesion/${s.id}/resultados`} smartBack />
      <main className="content" style={{ gap: 10 }}>
        {r.warnings.map((w) => <div key={w} className="banner warn">{w}</div>)}
        {soon && <div className="banner warn">{soon}</div>}

        <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4, padding: 14 }}>
          <span className="meta" style={{ fontSize: 12, letterSpacing: '.06em' }}>NIVEL GENERAL</span>
          <span style={{ fontSize: 30, fontWeight: 900, color: 'var(--blue-dark)' }}>{r.rating?.es ?? '—'}</span>
          {r.gmq !== null ? <span className="meta">Cociente motor {r.gmq} · percentil {r.gmqPercentile ?? '—'}</span>
            : !r.warnings.length && <span className="meta">Sin nivel: faltan datos para calcularlo.</span>}
          {lvlD > 0 && <span style={{ fontSize: 13, fontWeight: 900, color: 'var(--accent-ink)' }}>▲ Subió {lvlD === 1 ? 'un nivel' : `${lvlD} niveles`} · antes «{p!.rating!.es}»</span>}
          {lvlD < 0 && <span style={{ fontSize: 13, fontWeight: 900, color: '#8A96A8' }}>Bajó {lvlD === -1 ? 'un nivel' : `${-lvlD} niveles`} · antes «{p!.rating!.es}»</span>}
          {r.overMax && r.normMonths !== null && <span className="hint">Mayor de 10 años: se calcula con normas de {monthsText(r.normMonths)}.</span>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {area('Locomoción', r.loc, p?.loc)}
          {area('Control de objetos', r.obj, p?.obj)}
        </div>

        <button className="btn primary" onClick={() => nav(`/sesion/${s.id}/informe/${kid.id}`)}>Ver informe</button>

        <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 9, padding: '12px 14px' }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)' }}>
            <span style={{ fontWeight: 700 }}>Por habilidad</span>
            {p && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span style={{ width: 12, height: 5, background: 'var(--accent)' }} />mejora
              <span style={{ width: 12, height: 5, background: 'repeating-linear-gradient(135deg, #8A96A8 0 3px, transparent 3px 6px)' }} />retroceso
            </span>}
          </span>
          {r.skills.map((x) => {
            const before = p?.skills.find((y) => y.skill.id === x.skill.id)?.pct
            return (
              <div key={x.skill.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, fontSize: 14 }}>
                  <span style={{ fontWeight: 700 }}>{x.skill.name}</span>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                    <Delta d={before !== undefined ? Math.round(x.pct) - Math.round(before) : null} digits={0} size={12} />
                    <span style={{ fontWeight: 900 }}>{Math.round(x.pct)} %</span>
                  </span>
                </span>
                <DeltaBar cur={x.pct} prev={before} h={5} />
              </div>
            )
          })}
        </div>

        <button className="card" aria-expanded={tech} onClick={() => setTech(!tech)} style={{ minHeight: 0, padding: '12px 14px' }}>
          <span className="grow">
            <span style={{ fontSize: 15, fontWeight: 900 }}>Datos técnicos</span>
            <span className="meta" style={{ fontSize: 12 }}>Puntaje bruto, estándar, percentil, edad equivalente y cociente motor</span>
          </span>
          <span style={{ fontSize: 18, color: 'var(--muted)', transform: tech ? 'rotate(90deg)' : 'none' }}>›</span>
        </button>
        {tech && (
          <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 14, padding: 14 }}>
            <TechCard title="Locomoción" r={r.loc} />
            <TechCard title="Control de objetos" r={r.obj} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: 'var(--muted)' }}>Cociente motor grueso (GMQ)</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>Suma estándar</div><div style={{ fontSize: 17, fontWeight: 900 }}>{r.sumSS ?? '—'}</div></div>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>GMQ</div><div style={{ fontSize: 17, fontWeight: 900 }}>{r.gmq ?? '—'}</div></div>
                <div><div style={{ fontSize: 12, color: 'var(--muted)' }}>Percentil</div><div style={{ fontSize: 17, fontWeight: 900 }}>{r.gmqPercentile ?? '—'}</div></div>
              </div>
              {r.rating && <span className="hint">{r.rating.es} ({r.rating.en})</span>}
            </div>
          </div>
        )}

        <p className="hint" style={{ textAlign: 'center', margin: '4px 0 0' }}>
          Próximo test sugerido: {dateText(next)}{nextIsPast ? ' · ya le toca' : ''} (desde el {dateText(earliest)})
        </p>
      </main>
    </>
  )
}

// ---------------- Evaluaciones de un niño (atajo desde la carpeta) ----------------
export function KidEvaluations() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { sessions, kids, scores, norms } = useStore()
  const kid = kids.find((k) => k.id === id)
  if (!kid) return (<><Top title="Evaluaciones" back="/" /><main className="content"><div className="empty">No se encontró a este niño.</div></main></>)
  const list = sessions.filter((s) => s.kidIds.includes(kid.id)).sort((a, b) => b.date.localeCompare(a.date))
  const folderBack = kid.folderId ? `/carpeta/${kid.folderId}` : '/'
  return (
    <>
      <Top title={kid.name} sub="Evaluaciones e informes" back={folderBack} smartBack />
      <main className="content">
        {list.length === 0 && <div className="empty">Este niño todavía no está en ninguna sesión.</div>}
        {list.map((s) => {
          const sc = scores.find((x) => x.id === scoreId(s.id, kid.id))
          const r = sc ? computeResult(kid, sc, s.date, norms) : null
          const level = r?.rating?.es
          return (
            <div key={s.id} className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="title">{dateText(s.date)}</span>
                <span className="meta">{!sc ? 'Sin puntuar' : level ? `Nivel general: ${level}` : `Locomoción ${r!.loc.pct.toFixed(1)} % · Control de objetos ${r!.obj.pct.toFixed(1)} %`}</span>
              </span>
              <span style={{ display: 'flex', gap: 8 }}>
                <button className="btn primary" style={{ flex: 1, height: 44, fontSize: 15 }} disabled={!sc} onClick={() => nav(`/sesion/${s.id}/informe/${kid.id}`)}>Ver informe</button>
                <button className="btn soft" style={{ flex: 1, height: 44, fontSize: 15 }} onClick={() => nav(sc ? `/sesion/${s.id}/resultados/${kid.id}` : `/sesion/${s.id}`)}>{sc ? 'Resultados' : 'Ir a la sesión'}</button>
              </span>
            </div>
          )
        })}
      </main>
    </>
  )
}
