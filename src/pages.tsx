import { useMemo, useState } from 'react'
import { DOMAINS, domainColor, Domain, EdgeType, Lifecycle, Ownership, Risk, Validation } from './data'
import { ASSETS, EAsset, indexMethod, Indices, Priority, REC_COLOR, RECS, RISK_COLOR, Rec, SRC_COLOR, Sourcing, actions, byId, indices, overlaps, singlePointsOfFailure } from './logic'
import { RULES } from './rules'
import { Bar, Bubble, Funnel, Gauge, Network, Pill, Radar, RecLegend, SourcingScatter, Treemap } from './charts'

export interface Filters { domain?: Domain; rec?: Rec; risk?: Risk; own?: Ownership; life?: Lifecycle; val?: Validation }
export interface PageProps { assets: EAsset[]; filters: Filters; setFilter: (f: Partial<Filters>) => void; open: (id: number) => void; go: (p: string) => void; empty?: boolean; onImport?: () => void }

const Card = ({ title, sub, children, className = '', right }: { title: string; sub?: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) => (
  <section className={`card p-4 ${className}`}>
    <div className="mb-3 flex items-start justify-between gap-2">
      <div><h3 className="text-sm font-semibold text-white">{title}</h3>{sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}</div>{right}
    </div>
    {children}
  </section>
)
const PriPill = ({ p }: { p: Priority }) => <Pill color={p === 'Critical' ? '#d93025' : p === 'High' ? '#d56e0c' : '#e37400'}>{p}</Pill>
const Empty = () => <div className="py-10 text-center text-sm text-slate-500">No assets match the current filters.</div>

// =========================== PAGE 1 ===========================
export function Overview({ assets, filters, setFilter, open, go, empty, onImport }: PageProps) {
  const ix = indices(assets), acts = actions(assets)
  const cnt = (r: Rec) => assets.filter(a => a.rec === r).length
  const kpis: { label: string; value: number; rec?: Rec; hint: string }[] = [
    { label: 'Assets in Portfolio', value: assets.length, hint: `${DOMAINS.filter(d => assets.some(a => a.domain === d)).length} capability domains` },
    { label: 'Requiring Action', value: assets.filter(a => a.rec !== 'Sustain').length, hint: 'Any non-Sustain decision' },
    { label: 'Modernization Candidates', value: cnt('Modernize'), rec: 'Modernize', hint: 'High value, high complexity' },
    { label: 'Consolidation Opportunities', value: cnt('Consolidate'), rec: 'Consolidate', hint: 'Overlap or low value with usage' },
    { label: 'Retirement Opportunities', value: cnt('Retire'), rec: 'Retire', hint: 'Low value, low usage or sunset' },
    { label: 'Strategic Investment Targets', value: cnt('Invest'), rec: 'Invest', hint: 'High value, adoption ramping' }
  ]
  const stages = [
    { label: 'Assets assessed', value: assets.length, sub: 'in scope' },
    { label: 'Need a decision', value: acts.reduce((s, a) => s + a.assetIds.length, 0), sub: 'non-Sustain' },
    { label: 'Decisions to take', value: acts.length, sub: 'consolidated items' },
    { label: 'High priority or above', value: acts.filter(a => a.priority !== 'Medium').length, sub: 'executive attention' },
    { label: 'Critical', value: acts.filter(a => a.priority === 'Critical').length, sub: 'this quarter' }
  ]
  const headline = (() => {
    const crit = acts.filter(a => a.priority === 'Critical').length
    const ov = overlaps(assets)
    return `${crit} critical decision${crit === 1 ? '' : 's'} are open. ${ov.length} capability famil${ov.length === 1 ? 'y shows' : 'ies show'} duplicate assets and ${singlePointsOfFailure(assets).length} asset(s) are single points of failure.`
  })()
  return (
    <div className="space-y-4">
      {empty && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f9ab00] bg-[#fef7e0] p-4 text-sm text-[#b06000]">
          <span className="text-lg">⚠</span>
          <span className="min-w-[240px] flex-1"><b>No data loaded.</b> Every figure below shows 0 until you import your portfolio (CSV) or sign in to load it from Supabase.</span>
          <button onClick={onImport} className="rounded-full bg-[#1a73e8] px-5 py-1.5 font-medium text-[#fff] hover:bg-[#1765cc]">Import your CSV</button>
        </div>
      )}
      <div className="card border-indigo-400/30 bg-gradient-to-r from-indigo-500/15 to-sky-500/10 p-4 text-sm"><span className="label mr-2 text-indigo-300">Headline</span>{assets.length ? headline : 'No data loaded: 0 assets, 0 decisions.'}</div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map(k => (
          <button key={k.label} onClick={() => k.rec && setFilter({ rec: filters.rec === k.rec ? undefined : k.rec })}
            className={`card p-3 text-left transition hover:border-white/30 ${k.rec && filters.rec === k.rec ? 'ring-1 ring-white/70' : ''}`}>
            <div className="label">{k.label}</div>
            <div className="mt-1 text-3xl font-bold" style={{ color: k.rec ? REC_COLOR[k.rec] : '#fff' }}>{k.value}</div>
            <div className="mt-1 text-[11px] text-slate-500">{k.hint}</div>
          </button>))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Portfolio Health & Indices" sub="Click an index to see how it is calculated">
          <div className="flex flex-col items-center"><Gauge value={ix.health} label="Portfolio health" /></div>
          <IndexList ix={ix} />
        </Card>
        <Card title="Decision Pipeline" sub="From inventory to executive-level decisions"><Funnel stages={stages} /></Card>
        <Card title="Rationalization Opportunity" sub="Assets and relative investment by recommendation">
          <div className="space-y-3">
            {RECS.map(r => {
              const g = assets.filter(a => a.rec === r), inv = g.reduce((s, a) => s + a.invest, 0), tot = assets.reduce((s, a) => s + a.invest, 0) || 1
              return (
                <button key={r} onClick={() => setFilter({ rec: filters.rec === r ? undefined : r })} className="block w-full text-left">
                  <div className="mb-1 flex justify-between text-xs"><span style={{ color: REC_COLOR[r] }}>{r}</span><span className="text-slate-400">{g.length} assets · {Math.round((100 * inv) / tot)}% of investment</span></div>
                  <Bar value={inv} max={tot} color={REC_COLOR[r]} />
                </button>)
            })}
          </div>
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Capability Distribution" sub="Tile size = relative investment · colour = recommendation · click a domain to cross-filter" right={<RecLegend active={filters.rec} onPick={r => setFilter({ rec: filters.rec === r ? undefined : r })} />}>
          <div className="h-[340px]">{assets.length ? <Treemap assets={assets} active={filters.domain} onDomain={d => setFilter({ domain: filters.domain === d ? undefined : d })} onAsset={open} /> : <Empty />}</div>
        </Card>
        <Card className="xl:col-span-2" title="Leadership Action Queue" sub="Highest-priority decisions" right={<button onClick={() => go('actions')} className="text-xs text-sky-300 hover:underline">View all →</button>}>
          <div className="space-y-2">
            {acts.slice(0, 6).map(a => (
              <button key={a.id} onClick={() => open(a.assetIds[0])} className="block w-full rounded-lg border border-white/10 p-2.5 text-left hover:border-white/30">
                <div className="flex items-center gap-2"><PriPill p={a.priority} /><Pill color={REC_COLOR[a.rec]}>{a.rec}</Pill></div>
                <div className="mt-1.5 text-xs text-slate-200">{a.decision}</div>
              </button>))}
            {!acts.length && <Empty />}
          </div>
        </Card>
      </div>
    </div>
  )
}

function IndexList({ ix }: { ix: Indices }) {
  const [sel, setSel] = useState<keyof Indices | null>(null)
  const items: { k: keyof Indices; good: (v: number) => boolean }[] = [
    { k: 'modernization', good: v => v >= 60 }, { k: 'rationalization', good: v => v <= 30 }, { k: 'complexity', good: v => v <= 60 }, { k: 'alignment', good: v => v >= 60 }]
  return (
    <div className="mt-2 space-y-1.5">
      {items.map(({ k, good }) => (
        <div key={k}>
          <button onClick={() => setSel(sel === k ? null : k)} className="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs hover:bg-white/5">
            <span className="text-slate-300">{indexMethod()[k].label}</span><span className={`font-semibold ${good(ix[k]) ? 'text-emerald-300' : 'text-amber-300'}`}>{ix[k]}</span>
          </button>
          {sel === k && <div className="mx-2 mb-1 rounded-md bg-white/5 p-2 text-[11px] leading-relaxed text-slate-400">{indexMethod()[k].formula}<div className="mt-1 text-slate-500">{indexMethod()[k].read}</div></div>}
        </div>))}
      <button onClick={() => setSel(sel === 'health' ? null : 'health')} className="px-2 text-[11px] text-sky-300 hover:underline">How is health calculated?</button>
      {sel === 'health' && <div className="mx-2 rounded-md bg-white/5 p-2 text-[11px] leading-relaxed text-slate-400">{indexMethod().health.formula}<div className="mt-1 text-slate-500">{indexMethod().health.read}</div></div>}
    </div>
  )
}

// =========================== PAGE 2 ===========================
type SortKey = 'name' | 'domain' | 'value' | 'complexity' | 'adoption' | 'rec' | 'risk' | 'health'
const RISK_ORDER: Record<Risk, number> = { Low: 0, Medium: 1, High: 2, Critical: 3 }
export function Explorer({ assets, filters, setFilter, open }: PageProps) {
  const [q, setQ] = useState(''), [view, setView] = useState<'table' | 'cards' | 'grouped'>('table')
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'value', dir: -1 })
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const f = assets.filter(a => !s || [a.name, a.family, a.domain, a.rec, a.blurb].some(t => t.toLowerCase().includes(s)))
    return f.sort((a, b) => {
      const av = sort.k === 'risk' ? RISK_ORDER[a.risk] : (a as any)[sort.k], bv = sort.k === 'risk' ? RISK_ORDER[b.risk] : (b as any)[sort.k]
      return (av < bv ? -1 : av > bv ? 1 : 0) * sort.dir
    })
  }, [assets, q, sort])
  const sel = (label: string, key: keyof Filters, opts: string[]) => (
    <select value={(filters[key] as string) ?? ''} onChange={e => setFilter({ [key]: e.target.value || undefined } as Partial<Filters>)}
      className="rounded-md border border-white/10 bg-ink-700 px-2 py-1.5 text-xs text-slate-200"><option value="">{label}: all</option>{opts.map(o => <option key={o}>{o}</option>)}</select>)
  const th = (k: SortKey, label: string) => (
    <th className="cursor-pointer select-none px-3 py-2 text-left font-medium hover:text-white" onClick={() => setSort(s => ({ k, dir: s.k === k ? (-s.dir as 1 | -1) : -1 }))}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>)
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search assets, families, recommendations…" className="min-w-[220px] flex-1 rounded-md border border-white/10 bg-ink-700 px-3 py-1.5 text-sm outline-none focus:border-sky-400" />
        {sel('Domain', 'domain', DOMAINS)}{sel('Ownership', 'own', ['Built', 'Purchased', 'Hybrid'])}{sel('Recommendation', 'rec', RECS)}
        {sel('Risk', 'risk', ['Low', 'Medium', 'High', 'Critical'])}{sel('Lifecycle', 'life', ['Emerging', 'Growth', 'Mature', 'Declining', 'Sunset'])}{sel('Validation', 'val', ['Validated', 'Partially Validated', 'Unvalidated'])}
        <div className="ml-auto flex overflow-hidden rounded-md border border-white/10">
          {(['table', 'cards', 'grouped'] as const).map(v => <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-xs capitalize ${view === v ? 'bg-sky-500/30 text-white' : 'text-slate-400 hover:bg-white/5'}`}>{v}</button>)}
        </div>
      </div>
      <div className="text-xs text-slate-500">{list.length} of {ASSETS.length} assets</div>
      {!list.length && <Empty />}
      {view === 'table' && list.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="label border-b border-white/10"><tr>{th('name', 'Asset')}{th('domain', 'Domain')}{th('value', 'Value')}{th('complexity', 'Complexity')}{th('adoption', 'Adoption')}{th('risk', 'Risk')}{th('health', 'Health')}{th('rec', 'Recommendation')}</tr></thead>
            <tbody>{list.map(a => (
              <tr key={a.id} onClick={() => open(a.id)} className="cursor-pointer border-b border-white/5 hover:bg-white/5">
                <td className="px-3 py-2"><div className="font-medium text-white">{a.name}</div><div className="text-[11px] text-slate-500">{a.family} · {a.own}</div></td>
                <td className="px-3 py-2"><span style={{ color: domainColor(a.domain) }}>{a.domain}</span></td>
                <td className="px-3 py-2">{a.value}/10</td><td className="px-3 py-2">{a.complexity}/10</td>
                <td className="w-32 px-3 py-2"><div className="text-xs">{a.adoption}%</div><Bar value={a.adoption} /></td>
                <td className="px-3 py-2"><Pill color={RISK_COLOR[a.risk]}>{a.risk}</Pill></td><td className="px-3 py-2">{a.health}</td>
                <td className="px-3 py-2"><Pill color={REC_COLOR[a.rec]}>{a.rec}</Pill></td>
              </tr>))}</tbody>
          </table>
        </div>)}
      {view === 'cards' && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map(a => <AssetCard key={a.id} a={a} open={open} />)}</div>}
      {view === 'grouped' && [...new Set(list.map(a => a.family))].map(f => (
        <div key={f}><div className="label mb-2">{f} · {list.filter(a => a.family === f).length}</div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.filter(a => a.family === f).map(a => <AssetCard key={a.id} a={a} open={open} />)}</div></div>))}
    </div>
  )
}
const AssetCard = ({ a, open }: { a: EAsset; open: (id: number) => void }) => (
  <button onClick={() => open(a.id)} className="card p-3 text-left transition hover:border-white/30" style={{ borderTop: `2px solid ${domainColor(a.domain)}` }}>
    <div className="flex items-start justify-between gap-2"><div className="text-sm font-semibold text-white">{a.name}</div><Pill color={REC_COLOR[a.rec]}>{a.rec}</Pill></div>
    <div className="mt-1 text-[11px] text-slate-500">{a.domain} · {a.family} · {a.life}</div>
    <p className="mt-2 text-xs text-slate-400">{a.blurb}</p>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
      <div><div className="text-base font-semibold text-white">{a.value}</div>value</div><div><div className="text-base font-semibold text-white">{a.complexity}</div>complexity</div><div><div className="text-base font-semibold text-white">{a.health}</div>health</div>
    </div>
  </button>
)

// =========================== PAGE 3 ===========================
export function Rationalization({ assets, setFilter, filters, open }: PageProps) {
  const [hover, setHover] = useState<number>()
  const ov = overlaps(assets)
  const retire = assets.filter(a => a.rec === 'Retire'), cons = assets.filter(a => a.rec === 'Consolidate'), val = assets.filter(a => a.rec === 'Validate')
  const Col = ({ title, color, list, note }: { title: string; color: string; list: EAsset[]; note: string }) => (
    <div className="rounded-lg border border-white/10 p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold" style={{ color }}>{title}</span><span className="text-xs text-slate-500">{list.length}</span></div>
      <div className="mb-2 text-[11px] text-slate-500">{note}</div>
      {list.map(a => <button key={a.id} onClick={() => open(a.id)} className="mb-1 block w-full truncate rounded bg-white/5 px-2 py-1 text-left text-xs hover:bg-white/10">{a.name}</button>)}
      {!list.length && <div className="text-xs text-slate-600">None</div>}</div>)
  return (
    <div className="space-y-4">
      <Card title="Value vs Complexity" sub="Bubble size = relative investment required · colour = recommendation · click a bubble for details"
        right={<RecLegend active={filters.rec} onPick={r => setFilter({ rec: filters.rec === r ? undefined : r })} />}>
        {assets.length ? <Bubble assets={assets} onAsset={open} hover={hover} setHover={setHover} /> : <Empty />}
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Duplicate Capability Detection" sub="Capability families served by more than one asset">
          <div className="space-y-3">
            {ov.map(g => (
              <div key={g.family} className="rounded-lg border border-white/10 p-3">
                <div className="flex items-center justify-between"><div className="text-sm font-semibold text-white">{g.family}</div><Pill color="#e37400">{g.assets.length} overlapping</Pill></div>
                <div className="mt-1 text-[11px] text-slate-500">Spans {g.domains.join(' + ')} · combined investment ${g.invest} · average adoption {g.avgAdoption}%</div>
                <div className="mt-2 flex flex-wrap gap-1.5">{g.assets.map(a => <button key={a.id} onClick={() => open(a.id)} className="rounded-md bg-white/5 px-2 py-1 text-xs hover:bg-white/10">{a.name} <span style={{ color: REC_COLOR[a.rec] }}>· {a.rec}</span></button>)}</div>
                <div className="mt-2 text-[11px] text-slate-400">Suggested survivor: <span className="text-slate-200">{[...g.assets].sort((a, b) => b.value - a.value || a.complexity - b.complexity)[0].name}</span></div>
              </div>))}
            {!ov.length && <Empty />}
          </div>
        </Card>
        <Card title="Overlap Analysis" sub="Share of each family's usage that sits in non-leading assets (a proxy for migratable demand)">
          <div className="space-y-3">{ov.map(g => {
            const lead = [...g.assets].sort((a, b) => b.value - a.value)[0], tot = g.assets.reduce((s, a) => s + a.adoption, 0), rest = tot - lead.adoption
            return <div key={g.family}><div className="mb-1 flex justify-between text-xs"><span>{g.family}</span><span className="text-slate-400">{Math.round((100 * rest) / tot)}% of demand to migrate</span></div><Bar value={rest} max={tot} color="#e37400" /></div>
          })}{!ov.length && <Empty />}</div>
        </Card>
      </div>
      <Card title="Consolidation Pipeline" sub="Assess → Consolidate → Retire">
        <div className="grid gap-3 md:grid-cols-3">
          <Col title="1 · Assess" color={REC_COLOR.Validate} list={val} note="Evidence needed before committing" />
          <Col title="2 · Consolidate" color={REC_COLOR.Consolidate} list={cons} note="Migrate users into surviving asset" />
          <Col title="3 · Retire" color={REC_COLOR.Retire} list={retire} note="Decommission once dependents move" />
        </div>
      </Card>
      <Card title="Retirement Candidates" sub="Blocking dependents must be migrated before decommissioning">
        {retire.length ? (
          <table className="w-full text-sm"><thead className="label"><tr><th className="py-1 text-left">Asset</th><th className="text-left">Adoption</th><th className="text-left">Risk</th><th className="text-left">Dependencies to unwind</th></tr></thead>
            <tbody>{retire.map(a => <tr key={a.id} onClick={() => open(a.id)} className="cursor-pointer border-t border-white/5 hover:bg-white/5">
              <td className="py-2 font-medium">{a.name}</td><td className="w-32"><div className="text-xs">{a.adoption}%</div><Bar value={a.adoption} color="#d93025" /></td>
              <td><Pill color={RISK_COLOR[a.risk]}>{a.risk}</Pill></td><td className="text-xs text-slate-400">{a.dependencies.map(d => byId(d).name).join(', ') || '—'}</td></tr>)}</tbody></table>) : <Empty />}
      </Card>
    </div>
  )
}

// =========================== PAGE 4 ===========================
export function Architecture({ assets, open }: PageProps) {
  const [hover, setHover] = useState<number>()
  const [types, setTypes] = useState<Set<EdgeType>>(new Set(['dependency', 'integration']))
  const toggle = (t: EdgeType) => setTypes(s => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n })
  const spof = singlePointsOfFailure(assets), ov = overlaps(assets), h = hover ? byId(hover) : undefined
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2" title="Capability Dependency Map" sub="Node size = number of dependents · red ring = single point of failure · hover to trace dependencies · scroll to zoom, drag to pan"
        right={<div className="flex gap-1.5">{(['dependency', 'integration'] as EdgeType[]).map(t => <button key={t} onClick={() => toggle(t)} className={`rounded-full border px-2 py-0.5 text-[11px] capitalize ${types.has(t) ? 'border-sky-400 text-sky-300' : 'border-white/10 text-slate-500'}`}>{t}</button>)}</div>}>
        <Network assets={assets} edgeTypes={types} hover={hover} setHover={setHover} onAsset={open} />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">{DOMAINS.map(d => <span key={d}><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: domainColor(d) }} />{d}</span>)}<span>— solid: dependency · dashed: integration</span></div>
      </Card>
      <div className="space-y-4">
        <Card title={h ? h.name : 'Hover a node'} sub={h ? `${h.domain} · ${h.kind}` : 'Details appear here'}>
          {h ? <div className="space-y-2 text-xs"><div>Depends on: <span className="text-slate-300">{h.dependencies.map(d => byId(d).name).join(', ') || 'nothing'}</span></div>
            <div>Depended on by: <span className="text-slate-300">{h.dependents.length} asset(s)</span></div><Pill color={REC_COLOR[h.rec]}>{h.rec}</Pill></div> : <div className="text-xs text-slate-500">Highlights all upstream and downstream relationships.</div>}
        </Card>
        <Card title="Single Points of Failure" sub={`${RULES.spofDependents} or more dependents`}>
          {spof.map(a => <button key={a.id} onClick={() => open(a.id)} className="mb-1.5 flex w-full items-center justify-between rounded-md bg-red-500/10 px-2.5 py-1.5 text-left text-xs hover:bg-red-500/20"><span>{a.name}</span><span className="text-red-300">{a.dependents.length} dependents</span></button>)}
          {!spof.length && <div className="text-xs text-slate-500">None in this view.</div>}
          <p className="mt-2 text-[11px] text-slate-500">Action: resilience review and ring-fenced modernization before consolidating around these assets.</p>
        </Card>
        <Card title="Capability Clusters & Duplication">
          <div className="space-y-1.5 text-xs">{DOMAINS.map(d => { const n = assets.filter(a => a.domain === d); return n.length ? <div key={d} className="flex justify-between"><span style={{ color: domainColor(d) }}>{d}</span><span className="text-slate-400">{n.length} assets · {n.reduce((s, a) => s + a.dependents.length, 0)} inbound links</span></div> : null })}</div>
          <div className="mt-3 text-[11px] text-amber-300">{ov.length} duplicated famil{ov.length === 1 ? 'y' : 'ies'}: {ov.map(g => g.family).join(', ') || 'none'}</div>
        </Card>
      </div>
    </div>
  )
}

// =========================== PAGE 5 ===========================
export function BuildBuy({ assets, open }: PageProps) {
  const [selId, setSelId] = useState<number>()
  const sel = assets.find(a => a.id === selId) ?? assets[0]
  const counts = (['Build', 'Buy', 'Hybrid'] as Sourcing[]).map(s => ({ s, n: assets.filter(a => a.sourcing === s).length }))
  const heat = (v: number, invert = false) => { const t = invert ? 10 - v : v; return `rgba(99,102,241,${0.08 + (t / 10) * 0.6})` }
  if (!assets.length) return <Empty />
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">{counts.map(c => <div key={c.s} className="card p-3"><div className="label">{c.s}</div><div className="text-3xl font-bold" style={{ color: SRC_COLOR[c.s] }}>{c.n}</div></div>)}</div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Quadrant Analysis" sub="Differentiation vs market maturity · click to inspect"><SourcingScatter assets={assets} onAsset={setSelId} selected={sel?.id} /></Card>
        <Card title={sel.name} sub={`${sel.own} today · recommended: ${sel.sourcing}`} right={<Pill color={SRC_COLOR[sel.sourcing]}>{sel.sourcing} · {sel.srcScore}</Pill>}>
          <Radar a={sel} />
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{sel.srcWhy}</p>
          {sel.own !== sel.sourcing && sel.own !== 'Hybrid' && sel.sourcing !== 'Hybrid' && <div className="mt-2 rounded-md bg-amber-500/10 p-2 text-[11px] text-amber-200">Mismatch: currently {sel.own.toLowerCase()}, recommended {sel.sourcing.toLowerCase()}.</div>}
          <button onClick={() => open(sel.id)} className="mt-2 text-xs text-sky-300 hover:underline">Open asset →</button>
        </Card>
        <Card title="Scoring Method" sub="Transparent, adjustable weights">
          <div className="space-y-2 text-xs text-slate-300">
            <div className="rounded-md bg-white/5 p-2 font-mono text-[11px]">score = {RULES.wDiff}·Differentiation + {RULES.wControl}·Control + {RULES.wImmature}·(10 − Maturity) + {RULES.wIntegration}·Integration</div>
            <div><span className="text-purple-300">Build</span> ≥ {RULES.buildAt} · <span className="text-emerald-300">Hybrid</span> in between · <span className="text-sky-300">Buy</span> ≤ {RULES.buyAt} (change in the Formulas tab)</div>
            <p className="text-slate-400">Vendor dependency is not scored; it is surfaced in the rationale because it is a risk modifier, not a sourcing driver.</p>
            <p className="text-slate-400">Misalignments between today's ownership and the recommended model feed the action queue as sourcing reviews.</p>
          </div>
        </Card>
      </div>
      <Card title="Decision Matrix" sub="Darker cells = higher score on that dimension">
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="label"><tr><th className="py-1 text-left">Asset</th>{['Differentiation', 'Maturity', 'Control', 'Integration', 'Vendor dep.', 'Score', 'Decision'].map(h => <th key={h} className="px-2 text-center">{h}</th>)}</tr></thead>
          <tbody>{[...assets].sort((a, b) => b.srcScore - a.srcScore).map(a => (
            <tr key={a.id} onClick={() => setSelId(a.id)} className={`cursor-pointer border-t border-white/5 hover:bg-white/5 ${sel.id === a.id ? 'bg-white/5' : ''}`}>
              <td className="py-1.5">{a.name}</td>
              {[a.diff, a.maturity, a.control, a.integ, a.vendor].map((v, i) => <td key={i} className="px-2 text-center" style={{ background: heat(v) }}>{v}</td>)}
              <td className="px-2 text-center font-semibold">{a.srcScore}</td><td className="px-2 text-center"><Pill color={SRC_COLOR[a.sourcing]}>{a.sourcing}</Pill></td></tr>))}</tbody></table></div>
      </Card>
    </div>
  )
}

// =========================== PAGE 6 ===========================
export function ActionCenter({ assets, open }: PageProps) {
  const [pri, setPri] = useState<Priority | 'All'>('All')
  const acts = actions(assets).filter(a => pri === 'All' || a.priority === pri)
  return (
    <div className="space-y-4">
      <div className="flex gap-2">{(['All', 'Critical', 'High', 'Medium'] as const).map(p => <button key={p} onClick={() => setPri(p)} className={`rounded-full border px-3 py-1 text-xs ${pri === p ? 'border-sky-400 bg-sky-500/20 text-white' : 'border-white/10 text-slate-400'}`}>{p}</button>)}
        <span className="ml-auto self-center text-xs text-slate-500">{acts.length} decisions</span></div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="label border-b border-white/10"><tr>{['Priority', 'Recommendation', 'Decision needed', 'Owner', 'Risk', 'Expected outcome'].map(h => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody>{acts.map(a => (
            <tr key={a.id} onClick={() => open(a.assetIds[0])} className="cursor-pointer border-b border-white/5 align-top hover:bg-white/5">
              <td className="px-3 py-3"><PriPill p={a.priority} /></td><td className="px-3 py-3"><Pill color={REC_COLOR[a.rec]}>{a.rec}</Pill></td>
              <td className="max-w-xs px-3 py-3 font-medium text-white">{a.decision}</td><td className="px-3 py-3 text-xs text-slate-300">{a.owner}</td>
              <td className="px-3 py-3"><Pill color={RISK_COLOR[a.risk]}>{a.risk}</Pill></td><td className="max-w-sm px-3 py-3 text-xs text-slate-400">{a.outcome}</td></tr>))}</tbody></table>
        {!acts.length && <Empty />}
      </div>
      <p className="text-[11px] text-slate-500">Priority rule: Critical = Critical risk, or High risk on a strategic (value ≥ 7) asset needing change. High = High risk or value ≥ 8. Otherwise Medium. Owner comes from the owner column of your data; blank shows as Unassigned.</p>
    </div>
  )
}
export { Treemap }
