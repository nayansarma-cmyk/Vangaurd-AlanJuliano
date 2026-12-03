import { useMemo, useState } from 'react'
import { ASSETS, REC_COLOR, RISK_COLOR, SRC_COLOR, byId } from './logic'
import { DOMAIN_COLOR } from './data'
import { Pill, Radar } from './charts'
import { ActionCenter, Architecture, BuildBuy, Explorer, Filters, Overview, PageProps, Rationalization } from './pages'

const NAV = [
  { id: 'overview', label: 'Executive Overview', icon: '◎' },
  { id: 'explorer', label: 'Portfolio Explorer', icon: '▦' },
  { id: 'rationalization', label: 'Rationalization Studio', icon: '◍' },
  { id: 'architecture', label: 'Architecture Map', icon: '⌬' },
  { id: 'buildbuy', label: 'Build vs Buy Center', icon: '⇄' },
  { id: 'actions', label: 'Leadership Actions', icon: '⚑' }
]
const PAGES: Record<string, (p: PageProps) => JSX.Element> = {
  overview: Overview, explorer: Explorer, rationalization: Rationalization, architecture: Architecture, buildbuy: BuildBuy, actions: ActionCenter
}

export default function App() {
  const [page, setPage] = useState('overview')
  const [filters, setFilters] = useState<Filters>({})
  const [openId, setOpenId] = useState<number>()
  const setFilter = (f: Partial<Filters>) => setFilters(s => ({ ...s, ...f }))
  const assets = useMemo(() => ASSETS.filter(a =>
    (!filters.domain || a.domain === filters.domain) && (!filters.rec || a.rec === filters.rec) && (!filters.risk || a.risk === filters.risk) &&
    (!filters.own || a.own === filters.own) && (!filters.life || a.life === filters.life) && (!filters.val || a.validation === filters.val)), [filters])
  const active = Object.entries(filters).filter(([, v]) => v) as [string, string][]
  const Page = PAGES[page]
  return (
    <div className="flex min-h-full flex-col bg-ink-950 text-slate-200 md:flex-row" style={{ backgroundImage: 'radial-gradient(1000px 500px at 80% -10%, rgba(99,102,241,.14), transparent)' }}>
      <aside className="border-b border-white/10 bg-ink-900/80 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="p-4"><div className="text-sm font-bold tracking-wide text-white">Portfolio<span className="text-sky-400"> Decision</span> Intelligence</div>
          <div className="label mt-1">Synthetic demonstration data</div></div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible">
          {NAV.map(n => (
            <button key={n.id} onClick={() => setPage(n.id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${page === n.id ? 'bg-sky-500/20 text-white' : 'text-slate-400 hover:bg-white/5'}`}>
              <span className="w-4 text-center text-sky-300">{n.icon}</span>{n.label}</button>))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        <header className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold text-white">{NAV.find(n => n.id === page)!.label}</h1>
          {active.map(([k, v]) => <button key={k} onClick={() => setFilter({ [k]: undefined })} className="rounded-full border border-sky-400/50 bg-sky-500/10 px-2.5 py-0.5 text-xs text-sky-200 hover:bg-sky-500/20">{k}: {v} ✕</button>)}
          {active.length > 0 && <button onClick={() => setFilters({})} className="text-xs text-slate-400 underline">Clear all</button>}
          <span className="ml-auto text-xs text-slate-500">{assets.length}/{ASSETS.length} assets in view</span>
        </header>
        <Page assets={assets} filters={filters} setFilter={setFilter} open={setOpenId} go={setPage} />
      </main>
      {openId && <Detail id={openId} close={() => setOpenId(undefined)} open={setOpenId} />}
    </div>
  )
}

function Detail({ id, close, open }: { id: number; close: () => void; open: (id: number) => void }) {
  const a = byId(id)
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between border-b border-white/5 py-1.5 text-xs"><span className="text-slate-400">{k}</span><span className="text-right text-slate-200">{v}</span></div>
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={close}>
      <aside className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-ink-900 p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3"><div><div className="label" style={{ color: DOMAIN_COLOR[a.domain] }}>{a.domain} · {a.family}</div><h2 className="mt-1 text-lg font-semibold text-white">{a.name}</h2></div>
          <button onClick={close} className="rounded-md border border-white/15 px-2 py-1 text-sm hover:bg-white/10">✕</button></div>
        <p className="mt-2 text-sm text-slate-400">{a.blurb}</p>
        <div className="mt-4 rounded-lg border p-3" style={{ borderColor: REC_COLOR[a.rec] + '66', background: REC_COLOR[a.rec] + '12' }}>
          <Pill color={REC_COLOR[a.rec]}>Recommendation: {a.rec}</Pill><p className="mt-2 text-xs text-slate-300">{a.recWhy}</p></div>
        <div className="mt-4"><Row k="Kind" v={a.kind} /><Row k="Lifecycle" v={a.life} /><Row k="Strategic value" v={`${a.value}/10`} /><Row k="Complexity" v={`${a.complexity}/10`} />
          <Row k="Adoption" v={`${a.adoption}%`} /><Row k="Investment" v={`$${a.invest}`} /><Row k="Ownership today" v={a.own} />
          <Row k="Risk" v={<Pill color={RISK_COLOR[a.risk]}>{a.risk}</Pill>} /><Row k="Validation" v={a.validation} /><Row k="Health score" v={a.health} /></div>
        <div className="mt-4 rounded-lg border border-white/10 p-3"><div className="mb-1 flex items-center justify-between text-sm font-semibold">Sourcing<Pill color={SRC_COLOR[a.sourcing]}>{a.sourcing}</Pill></div>
          <Radar a={a} size={220} /><p className="text-xs text-slate-400">{a.srcWhy}</p></div>
        <div className="mt-4 text-xs"><div className="label mb-1">Depends on</div>
          <div className="flex flex-wrap gap-1.5">{a.dependencies.map(d => <button key={d} onClick={() => open(d)} className="rounded-md bg-white/5 px-2 py-1 hover:bg-white/10">{byId(d).name}</button>)}{!a.dependencies.length && <span className="text-slate-500">Nothing</span>}</div>
          <div className="label mb-1 mt-3">Depended on by ({a.dependents.length})</div>
          <div className="flex flex-wrap gap-1.5">{a.dependents.map(d => <button key={d} onClick={() => open(d)} className="rounded-md bg-white/5 px-2 py-1 hover:bg-white/10">{byId(d).name}</button>)}{!a.dependents.length && <span className="text-slate-500">Nothing</span>}</div></div>
      </aside>
    </div>
  )
}
