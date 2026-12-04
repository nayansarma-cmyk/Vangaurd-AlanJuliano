import type { Computed, Val } from './workbook'

// One view for the framework tabs. It only READS the matching sheets of the open workbook (recalculated); nothing is estimated here.
const sheetOf = (comp: Computed | null, re: RegExp): Val[][] | undefined => { if (!comp) return; for (const [n, v] of comp.sheets) if (re.test(n)) return v }
const num = (x: Val | undefined) => (typeof x === 'number' && isFinite(x) ? x : undefined)
const str = (x: Val | undefined) => (typeof x === 'string' ? x.trim() : '')

export interface DensityRow { name: string; score: number; cls: string }
export function readDensity(comp: Computed | null): DensityRow[] {
  const v = sheetOf(comp, /value density/i); if (!v) return []
  const hr = v.findIndex((row, r) => r < 80 && row.some(x => /^class/i.test(str(x))) && row.some(x => /density|index|score/i.test(str(x))))
  if (hr < 0) return []
  const h = v[hr].map(str)
  const clsC = h.findIndex(x => /^class/i.test(x))
  const scC = (() => { const a = h.findIndex(x => /(density|index).*(0|norm|score)|^value density index|^score$/i.test(x)); return a >= 0 ? a : h.findIndex(x => /density|index|score/i.test(x)) })()
  const nmC = (() => { const a = h.findIndex(x => /^(application|component|asset|name|capability)/i.test(x)); return a >= 0 ? a : 0 })()
  const out: DensityRow[] = []
  for (let r = hr + 1; r < v.length; r++) {
    const name = str(v[r][nmC]), s = num(v[r][scC])
    if (!name) { if (out.length) break; else continue }
    if (s !== undefined) out.push({ name, score: s, cls: str(v[r][clsC]) || 'Unclassified' })
  }
  return out.sort((a, b) => b.score - a.score)
}

const CATS: [string, RegExp][] = [
  ['Cost Efficiency', /cost efficiency/i], ['Strategic Alignment', /strategic alignment/i], ['Capability Redundancy', /capability redundancy/i], ['Vendor Concentration', /vendor concentration/i],
  ['Technical Complexity', /technical complexity/i], ['Modernization Readiness', /modernization readiness/i], ['Investment Efficiency', /investment efficiency/i], ['Outcome Contribution', /outcome contribution/i]]
export interface Health { cats: { name: string; score: number }[]; overall?: number; band?: string }
export function readHealth(comp: Computed | null): Health {
  const v = sheetOf(comp, /health/i), res: Health = { cats: [] }
  if (!v) return res
  for (const [name, re] of CATS) {
    for (const row of v) {
      const c = row.findIndex(x => re.test(str(x))); if (c < 0) continue
      const s = row.slice(c + 1).map(num).find(x => x !== undefined && x >= 0 && x <= 100)
      if (s !== undefined) { res.cats.push({ name, score: s }); break }
    }
  }
  for (const row of v) {
    const c = row.findIndex(x => /^overall/i.test(str(x))); if (c < 0) continue
    const s = row.slice(c + 1).map(num).find(x => x !== undefined && x >= 0 && x <= 100)
    if (s !== undefined) { res.overall = s; res.band = row.map(str).find(x => /^(leading|healthy|at risk|critical)/i.test(x)); break }
  }
  return res
}

const CLS: Record<string, string> = { elite: '#188038', strong: '#129eaf', average: '#1a73e8', weak: '#e37400', candidate: '#d93025' }
const clsColor = (c: string) => CLS[Object.keys(CLS).find(k => c.toLowerCase().startsWith(k)) ?? ''] ?? '#9aa0a6'
const bandColor = (s: number) => (s >= 80 ? '#188038' : s >= 65 ? '#1a73e8' : s >= 50 ? '#e37400' : '#d93025')

export function HealthPage({ comp, goWorkbook }: { comp: Computed | null; goWorkbook?: () => void }) {
  const h = readHealth(comp), d = readDensity(comp)
  const none = !h.cats.length && h.overall === undefined && !d.length
  const counts = new Map<string, number>(); d.forEach(r => counts.set(r.cls, (counts.get(r.cls) ?? 0) + 1))
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">How healthy the portfolio is, and which assets earn the most value for their cost. Everything here is read from your workbook's own tabs, so it follows your edits. Nothing is estimated in the app.</p>
      {none && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f9ab00] bg-[#fef7e0] p-4 text-sm text-[#b06000]">
          <span className="min-w-[240px] flex-1"><b>0 shown.</b> The open workbook has no "Portfolio Health Scorecard" or "Technology Value Density" tab. Open the newer workbook version that contains them.</span>
          {goWorkbook && <button onClick={goWorkbook} className="rounded-full bg-[#1a73e8] px-5 py-1.5 font-medium text-[#fff]">Open workbook</button>}
        </div>)}
      {(h.overall !== undefined || h.cats.length > 0) && (
        <section className="card p-4">
          <div className="mb-3 flex items-center gap-4">
            {h.overall !== undefined && <div className="text-4xl font-semibold" style={{ color: bandColor(h.overall) }}>{h.overall.toFixed(0)}</div>}
            <div><h3 className="text-sm font-medium text-white">Portfolio health{h.band ? `: ${h.band}` : ''}</h3><p className="text-xs text-slate-400">Eight scores from 0 to 100. Leading is 80 or more, Healthy 65, At Risk 50, Critical below.</p></div>
          </div>
          <div className="space-y-2">
            {h.cats.map(c => (
              <div key={c.name} className="flex items-center gap-3 text-sm">
                <span className="w-56 shrink-0">{c.name}</span>
                <div className="h-3 flex-1 rounded bg-[#f1f3f4]"><div className="h-3 rounded" style={{ width: `${c.score}%`, background: bandColor(c.score) }} /></div>
                <span className="w-10 text-right font-medium text-white">{c.score.toFixed(0)}</span>
              </div>))}
          </div>
          {h.cats.length < CATS.length && <p className="mt-3 text-xs text-slate-500">{CATS.length - h.cats.length} of 8 categories were not found in the sheet and are not shown.</p>}
        </section>)}
      {d.length > 0 && (
        <section className="card p-4">
          <h3 className="text-sm font-medium text-white">Value density by asset</h3>
          <p className="mb-3 mt-0.5 text-xs text-slate-400">Ranks assets within this portfolio only. A lens, not a verdict: anchor platforms can score low because cost sits in the denominator.</p>
          <div className="mb-3 flex flex-wrap gap-4 text-xs">{[...counts].map(([c, n]) => <span key={c}><b style={{ color: clsColor(c) }}>{n}</b> {c}</span>)}</div>
          <div className="space-y-1.5">
            {d.map(r => (
              <div key={r.name} className="flex items-center gap-3 text-xs">
                <span className="w-64 shrink-0 truncate" title={r.name}>{r.name}</span>
                <div className="h-3 flex-1 rounded bg-[#f1f3f4]"><div className="h-3 rounded" style={{ width: `${Math.max(0, Math.min(100, r.score))}%`, background: clsColor(r.cls) }} /></div>
                <span className="w-10 text-right font-medium text-white">{r.score.toFixed(0)}</span>
                <span className="w-40 shrink-0 truncate text-slate-500">{r.cls}</span>
              </div>))}
          </div>
        </section>)}
    </div>)
}
