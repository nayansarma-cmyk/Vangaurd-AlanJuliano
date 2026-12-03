import { useMemo, useState } from 'react'
import { DOMAINS, domainColor, Domain, EDGES, EdgeType } from './data'
import { EAsset, REC_COLOR, RECS, Rec, SRC_COLOR, byId } from './logic'
import { RULES } from './rules'

export const Pill = ({ color, children }: { color: string; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: color + '22', color, border: `1px solid ${color}55` }}>{children}</span>
)

// ---------- Treemap: domains -> assets, sized by relative investment, coloured by recommendation ----------
interface Rect { x: number; y: number; w: number; h: number }
function slice<T>(items: { w: number; d: T }[], r: Rect): { r: Rect; d: T }[] {
  if (items.length === 0) return []
  if (items.length === 1) return [{ r, d: items[0].d }]
  const total = items.reduce((s, i) => s + i.w, 0)
  let acc = 0, k = 0
  while (k < items.length - 1 && acc + items[k].w / 2 < total / 2) acc += items[k++].w
  k = Math.max(1, Math.min(items.length - 1, k))
  const a = items.slice(0, k), b = items.slice(k), fa = a.reduce((s, i) => s + i.w, 0) / total
  if (r.w >= r.h) return [...slice(a, { x: r.x, y: r.y, w: r.w * fa, h: r.h }), ...slice(b, { x: r.x + r.w * fa, y: r.y, w: r.w * (1 - fa), h: r.h })]
  return [...slice(a, { x: r.x, y: r.y, w: r.w, h: r.h * fa }), ...slice(b, { x: r.x, y: r.y + r.h * fa, w: r.w, h: r.h * (1 - fa) })]
}
export function Treemap({ assets, active, onDomain, onAsset }: { assets: EAsset[]; active?: Domain; onDomain: (d: Domain) => void; onAsset: (id: number) => void }) {
  const tiles = useMemo(() => {
    const groups = DOMAINS.map(d => ({ d, items: assets.filter(a => a.domain === d) })).filter(g => g.items.length)
      .sort((a, b) => b.items.reduce((s, x) => s + x.invest, 0) - a.items.reduce((s, x) => s + x.invest, 0))
    return slice(groups.map(g => ({ w: g.items.reduce((s, x) => s + Math.max(1, x.invest), 0), d: g })), { x: 0, y: 0, w: 100, h: 100 })
      .map(t => ({ ...t, kids: slice([...t.d.items].sort((a, b) => b.invest - a.invest).map(i => ({ w: Math.max(1, i.invest), d: i })), { x: 0, y: 0, w: 100, h: 100 }) }))
  }, [assets])
  return (
    <div className="relative h-full min-h-[280px] w-full">
      {tiles.map(t => (
        <div key={t.d.d} className="absolute p-[2px]" style={{ left: `${t.r.x}%`, top: `${t.r.y}%`, width: `${t.r.w}%`, height: `${t.r.h}%` }}>
          <div className={`relative h-full w-full overflow-hidden rounded-lg border ${active === t.d.d ? 'border-[#202124]' : 'border-white/10'}`} style={{ background: domainColor(t.d.d) + '14' }}>
            <button onClick={() => onDomain(t.d.d)} className="absolute left-1.5 top-1 z-10 text-[10px] font-semibold uppercase tracking-wider hover:underline" style={{ color: domainColor(t.d.d) }}>{t.d.d}</button>
            <div className="absolute inset-x-0 bottom-0 top-5">
              {t.kids.map(k => (
                <button key={k.d.id} onClick={() => onAsset(k.d.id)} title={`${k.d.name} · ${k.d.rec}`}
                  className="absolute overflow-hidden p-[1px] text-left" style={{ left: `${k.r.x}%`, top: `${k.r.y}%`, width: `${k.r.w}%`, height: `${k.r.h}%` }}>
                  <div className="h-full w-full rounded-[5px] p-1 text-[10px] leading-tight text-[#202124] transition hover:brightness-95" style={{ background: REC_COLOR[k.d.rec] + '2e', borderLeft: `3px solid ${REC_COLOR[k.d.rec]}` }}>
                    <div className="truncate font-medium">{k.d.name}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------- Gauge ----------
export function Gauge({ value, label }: { value: number; label: string }) {
  const color = value >= 80 ? '#188038' : value >= 60 ? '#e37400' : '#d93025'
  const R = 70, C = Math.PI * R
  return (
    <svg viewBox="0 0 180 110" className="w-full max-w-[260px]">
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="#dadce0" strokeWidth="14" strokeLinecap="round" />
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(value / 100) * C} ${C}`} style={{ transition: 'stroke-dasharray .6s' }} />
      <text x="90" y="80" textAnchor="middle" className="fill-white" fontSize="34" fontWeight="700">{value}</text>
      <text x="90" y="100" textAnchor="middle" className="fill-slate-400" fontSize="9" letterSpacing="1.5">{label.toUpperCase()}</text>
    </svg>
  )
}

// ---------- Funnel ----------
export function Funnel({ stages }: { stages: { label: string; value: number; sub: string }[] }) {
  const max = Math.max(1, stages[0]?.value ?? 1)
  return (
    <div className="space-y-2">
      {stages.map((s, i) => (
        <div key={s.label} className="flex flex-col items-center">
          <div className="flex h-9 items-center justify-center rounded-md text-sm font-semibold text-[#fff] transition-all"
            style={{ width: `${Math.max(18, (s.value / max) * 100)}%`, background: `linear-gradient(90deg, rgba(99,102,241,${0.9 - i * 0.18}), rgba(56,189,248,${0.9 - i * 0.18}))` }}>{s.value}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">{s.label} · <span className="text-slate-500">{s.sub}</span></div>
        </div>
      ))}
    </div>
  )
}

// ---------- Legend ----------
export const RecLegend = ({ active, onPick }: { active?: Rec; onPick?: (r: Rec) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {RECS.map(r => (
      <button key={r} onClick={() => onPick?.(r)} className={`rounded-full ${active === r ? 'ring-1 ring-white' : ''}`}><Pill color={REC_COLOR[r]}>{r}</Pill></button>
    ))}
  </div>
)

// ---------- Bubble chart ----------
export function Bubble({ assets, onAsset, hover, setHover }: { assets: EAsset[]; onAsset: (id: number) => void; hover?: number; setHover: (id?: number) => void }) {
  const W = 680, H = 440, L = 46, B = 36, T = 14, Rr = 14
  const x = (v: number) => L + ((v - 0.5) / 10) * (W - L - Rr), y = (v: number) => H - B - ((v - 0.5) / 10) * (H - B - T)
  const h = assets.find(a => a.id === hover)
  const mx = x(5.5), my = y(5.5)
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <rect x={mx} y={T} width={W - Rr - mx} height={my - T} fill="#9334e6" opacity=".06" />
        <rect x={L} y={T} width={mx - L} height={my - T} fill="#9334e6" opacity=".03" />
        <rect x={mx} y={my} width={W - Rr - mx} height={H - B - my} fill="#1a73e8" opacity=".06" />
        <rect x={L} y={my} width={mx - L} height={H - B - my} fill="#d93025" opacity=".07" />
        <line x1={mx} x2={mx} y1={T} y2={H - B} stroke="#9aa0a6" strokeDasharray="4 4" />
        <line x1={L} x2={W - Rr} y1={my} y2={my} stroke="#9aa0a6" strokeDasharray="4 4" />
        <text x={W - Rr - 6} y={T + 14} textAnchor="end" className="fill-violet-300" fontSize="11" fontWeight="600">INVEST / MODERNIZE</text>
        <text x={L + 6} y={T + 14} className="fill-violet-300/70" fontSize="11" fontWeight="600">MODERNIZE</text>
        <text x={W - Rr - 6} y={H - B - 8} textAnchor="end" className="fill-sky-300" fontSize="11" fontWeight="600">SUSTAIN</text>
        <text x={L + 6} y={H - B - 8} className="fill-red-300" fontSize="11" fontWeight="600">CONSOLIDATE / RETIRE</text>
        {[1, 3, 5, 7, 9].map(v => (
          <g key={v}>
            <text x={x(v)} y={H - B + 16} textAnchor="middle" className="fill-slate-500" fontSize="10">{v}</text>
            <text x={L - 8} y={y(v) + 3} textAnchor="end" className="fill-slate-500" fontSize="10">{v}</text>
          </g>
        ))}
        <text x={(W + L) / 2} y={H - 4} textAnchor="middle" className="fill-slate-400" fontSize="11">Strategic value →</text>
        <text transform={`translate(12 ${(H - B) / 2}) rotate(-90)`} textAnchor="middle" className="fill-slate-400" fontSize="11">Complexity →</text>
        {[...assets].sort((a, b) => b.invest - a.invest).map(a => (
          <circle key={a.id} cx={x(a.value)} cy={y(a.complexity)} r={7 + 14 * (a.invest / Math.max(1, ...assets.map(x => x.invest)))} fill={REC_COLOR[a.rec]} fillOpacity={hover && hover !== a.id ? 0.18 : 0.62}
            stroke={REC_COLOR[a.rec]} strokeWidth={hover === a.id ? 3 : 1.2} className="cursor-pointer transition-all"
            onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(undefined)} onClick={() => onAsset(a.id)} />
        ))}
      </svg>
      {h && (
        <div className="pointer-events-none absolute right-2 top-2 w-56 rounded-lg border border-white/15 bg-ink-900/95 p-3 text-xs shadow-xl">
          <div className="font-semibold text-white">{h.name}</div>
          <div className="mt-1 text-slate-400">Value {h.value} · Complexity {h.complexity} · Investment ${h.invest}</div>
          <div className="mt-2"><Pill color={REC_COLOR[h.rec]}>{h.rec}</Pill></div>
          <div className="mt-2 text-slate-400">{h.recWhy}</div>
        </div>
      )}
    </div>
  )
}

// ---------- Radar ----------
export function Radar({ a, size = 240 }: { a: EAsset; size?: number }) {
  const axes: [string, number][] = [['Differentiation', a.diff], ['Market maturity', a.maturity], ['Control need', a.control], ['Integration', a.integ], ['Vendor dep.', a.vendor]]
  const c = size / 2, R = size / 2 - 42
  const pt = (i: number, v: number): [number, number] => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length; return [c + Math.cos(ang) * R * (v / 10), c + Math.sin(ang) * R * (v / 10)] }
  const poly = axes.map((ax, i) => pt(i, ax[1]).join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full" style={{ maxWidth: size }}>
      {[2, 4, 6, 8, 10].map(r => <polygon key={r} points={axes.map((_, i) => pt(i, r).join(',')).join(' ')} fill="none" stroke="#dadce0" />)}
      {axes.map((ax, i) => { const [px, py] = pt(i, 10), [lx, ly] = pt(i, 12.4); return (
        <g key={ax[0]}><line x1={c} y1={c} x2={px} y2={py} stroke="#dadce0" />
          <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-slate-400" fontSize="9.5">{ax[0]}</text></g>) })}
      <polygon points={poly} fill={SRC_COLOR[a.sourcing]} fillOpacity=".3" stroke={SRC_COLOR[a.sourcing]} strokeWidth="2" />
      {axes.map((ax, i) => { const [px, py] = pt(i, ax[1]); return <circle key={i} cx={px} cy={py} r="3" fill={SRC_COLOR[a.sourcing]} /> })}
    </svg>
  )
}

// ---------- Sourcing scatter (differentiation vs maturity) ----------
export function SourcingScatter({ assets, onAsset, selected }: { assets: EAsset[]; onAsset: (id: number) => void; selected?: number }) {
  const W = 420, H = 320, L = 40, B = 30, T = 10, Rr = 10
  const x = (v: number) => L + ((v - 0.5) / 10) * (W - L - Rr), y = (v: number) => H - B - ((v - 0.5) / 10) * (H - B - T)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <rect x={L} y={T} width={x(5.5) - L} height={y(5.5) - T} fill="#9334e6" opacity=".08" />
      <rect x={x(5.5)} y={y(5.5)} width={W - Rr - x(5.5)} height={H - B - y(5.5)} fill="#1a73e8" opacity=".08" />
      <text x={L + 6} y={T + 14} className="fill-purple-300" fontSize="10" fontWeight="600">BUILD ZONE</text>
      <text x={W - Rr - 6} y={H - B - 8} textAnchor="end" className="fill-sky-300" fontSize="10" fontWeight="600">BUY ZONE</text>
      <line x1={x(5.5)} x2={x(5.5)} y1={T} y2={H - B} stroke="#9aa0a6" strokeDasharray="4 4" />
      <line x1={L} x2={W - Rr} y1={y(5.5)} y2={y(5.5)} stroke="#9aa0a6" strokeDasharray="4 4" />
      <text x={(W + L) / 2} y={H - 6} textAnchor="middle" className="fill-slate-400" fontSize="10">Market maturity →</text>
      <text transform={`translate(11 ${(H - B) / 2}) rotate(-90)`} textAnchor="middle" className="fill-slate-400" fontSize="10">Strategic differentiation →</text>
      {assets.map(a => (
        <circle key={a.id} cx={x(a.maturity)} cy={y(a.diff)} r={selected === a.id ? 9 : 6} fill={SRC_COLOR[a.sourcing]} fillOpacity=".75"
          stroke={selected === a.id ? '#fff' : SRC_COLOR[a.sourcing]} strokeWidth="2" className="cursor-pointer" onClick={() => onAsset(a.id)}><title>{a.name} · {a.sourcing}</title></circle>
      ))}
    </svg>
  )
}

// ---------- Network graph ----------
const CX = 400, CY = 270
export function Network({ assets, edgeTypes, hover, setHover, onAsset }: { assets: EAsset[]; edgeTypes: Set<EdgeType>; hover?: number; setHover: (id?: number) => void; onAsset: (id: number) => void }) {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const pos = useMemo(() => {
    const m = new Map<number, [number, number]>()
    DOMAINS.forEach((d, di) => {
      const ang = (di / DOMAINS.length) * 2 * Math.PI - Math.PI / 2
      const dx = CX + Math.cos(ang) * 205, dy = CY + Math.sin(ang) * 175
      const group = assets.filter(a => a.domain === d)
      group.forEach((a, i) => {
        const r = group.length > 1 ? 42 : 0, an = (i / group.length) * 2 * Math.PI + ang
        m.set(a.id, [dx + Math.cos(an) * r, dy + Math.sin(an) * r])
      })
    })
    return m
  }, [assets])
  const ids = new Set(assets.map(a => a.id))
  const edges = EDGES.filter(([f, t, ty]) => ids.has(f) && ids.has(t) && edgeTypes.has(ty))
  const near = new Set<number>()
  if (hover) { near.add(hover); edges.forEach(([f, t]) => { if (f === hover) near.add(t); if (t === hover) near.add(f) }) }
  const vb = { w: 800 / zoom, h: 540 / zoom }
  return (
    <div className="relative">
      <div className="absolute right-2 top-2 z-10 flex gap-1">
        {[['+', () => setZoom(z => Math.min(3, z * 1.25))], ['−', () => setZoom(z => Math.max(0.6, z / 1.25))], ['⟲', () => { setZoom(1); setPan({ x: 0, y: 0 }) }]].map(([l, f]) => (
          <button key={l as string} onClick={f as () => void} className="h-7 w-7 rounded-md border border-white/15 bg-ink-700 text-sm hover:bg-ink-600">{l as string}</button>))}
      </div>
      <svg viewBox={`${CX - vb.w / 2 - pan.x} ${CY - vb.h / 2 - pan.y} ${vb.w} ${vb.h}`} className={`w-full ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}
        onWheel={e => setZoom(z => Math.min(3, Math.max(0.6, z * (e.deltaY < 0 ? 1.1 : 0.9))))}
        onMouseDown={e => setDrag({ x: e.clientX, y: e.clientY })} onMouseUp={() => setDrag(null)} onMouseLeave={() => setDrag(null)}
        onMouseMove={e => { if (drag) { setPan(p => ({ x: p.x + (e.clientX - drag.x) / zoom, y: p.y + (e.clientY - drag.y) / zoom })); setDrag({ x: e.clientX, y: e.clientY }) } }}>
        <defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" fill="#64748b" /></marker></defs>
        {DOMAINS.map((d, di) => { const ang = (di / DOMAINS.length) * 2 * Math.PI - Math.PI / 2
          return <text key={d} x={CX + Math.cos(ang) * 205} y={CY + Math.sin(ang) * 175 + (Math.sin(ang) > 0 ? 82 : -66)} textAnchor="middle" fontSize="11" fontWeight="700" fill={domainColor(d)} opacity=".8">{d.toUpperCase()}</text> })}
        {edges.map(([f, t, ty], i) => {
          const p = pos.get(f)!, q = pos.get(t)!, on = hover && (f === hover || t === hover)
          return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={on ? '#202124' : '#80868b'} strokeOpacity={hover ? (on ? 0.95 : 0.06) : 0.35}
            strokeDasharray={ty === 'integration' ? '4 3' : undefined} strokeWidth={on ? 1.8 : 1} markerEnd="url(#arr)" />
        })}
        {assets.map(a => {
          const p = pos.get(a.id)!, r = 6 + Math.min(10, a.dependents.length * 0.9), dim = hover && !near.has(a.id)
          return (
            <g key={a.id} opacity={dim ? 0.2 : 1} className="cursor-pointer" onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(undefined)} onClick={() => onAsset(a.id)}>
              <circle cx={p[0]} cy={p[1]} r={r} fill={domainColor(a.domain)} fillOpacity=".8" stroke={a.dependents.length >= RULES.spofDependents ? '#d93025' : '#ffffff'} strokeWidth={a.dependents.length >= RULES.spofDependents ? 2.5 : 1.5} />
              {(hover === a.id || near.has(a.id) || a.dependents.length >= RULES.spofDependents) && <text x={p[0]} y={p[1] - r - 4} textAnchor="middle" fontSize="9" className="fill-slate-100" style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 3 }}>{a.name}</text>}
            </g>)
        })}
      </svg>
    </div>
  )
}

export const Bar = ({ value, max = 100, color = '#1a73e8' }: { value: number; max?: number; color?: string }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></div>
)
export { byId }
