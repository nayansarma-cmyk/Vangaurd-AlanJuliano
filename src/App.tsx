import { useEffect, useMemo, useRef, useState } from 'react'
import { ASSETS, REC_COLOR, RISK_COLOR, SRC_COLOR, byId, clearPortfolio, loadPortfolio } from './logic'
import { domainColor, EDGES } from './data'
import { Pill, Radar } from './charts'
import { ActionCenter, Architecture, BuildBuy, Explorer, Filters, Overview, PageProps, Rationalization } from './pages'
import ImportDialog from './ImportDialog'
import { ImportResult } from './csv'
import { fetchPortfolio, savePortfolio, supabase } from './supabase'
import CloudDialog from './CloudDialog'
import TcoPage from './TcoPage'
import { HealthPage } from './NewTabs'
import WorkbookPage, { Feeds } from './WorkbookPage'
import RulesPage from './RulesPage'
import { Workbook, computeWorkbook, exportXlsx, loadWorkbook, saveWorkbook, setCell as setCellIn } from './workbook'
import { TcoData } from './tco'
import { AssetEditor, Change, ChangeBanner, ChecksDialog, FilterBar, ScenariosPage, diffMetrics } from './InsightUi'
import { Metrics, deriveFeeds, headlineFigures, metricsOf, runChecks, saveBlob } from './insightData'

const NAV = [
  { id: 'workbook', label: 'Workbook (Excel)', icon: '▤' },
  { id: 'tco', label: 'TCO Overview', icon: '$' },
  { id: 'overview', label: 'Portfolio Overview', icon: '◎' },
  { id: 'explorer', label: 'Portfolio Explorer', icon: '▦' },
  { id: 'rationalization', label: 'Rationalization Studio', icon: '◍' },
  { id: 'architecture', label: 'Architecture Map', icon: '⌬' },
  { id: 'buildbuy', label: 'Build vs Buy Center', icon: '⇄' },
  { id: 'actions', label: 'Leadership Actions', icon: '⚑' },
  { id: 'health', label: 'Portfolio Health', icon: '♥' },
  { id: 'scenarios', label: 'Scenarios', icon: '⇆' },
  { id: 'rules', label: 'Formulas', icon: 'ƒ' }
]
const PAGES: Record<string, (p: PageProps) => JSX.Element> = {
  overview: Overview, explorer: Explorer, rationalization: Rationalization, architecture: Architecture, buildbuy: BuildBuy, actions: ActionCenter
}

const STORE = 'pdip.portfolio.v1'
// Restore a previously imported dataset (browser-local) before the first render.
let imported = false
try {
  const saved = localStorage.getItem(STORE)
  if (saved) { const p = JSON.parse(saved); loadPortfolio(p.assets, p.edges); imported = true }
} catch { /* ignore corrupt storage and fall back to an empty portfolio */ }

export default function App() {
  const [page, setPage] = useState('workbook')
  const [filters, setFilters] = useState<Filters>({})
  const [openId, setOpenId] = useState<number>()
  const [importing, setImporting] = useState(false)
  const [rev, setRev] = useState(0)
  const [custom, setCustom] = useState(imported)
  const [user, setUser] = useState<string | null>(null)
  const [cloudDlg, setCloudDlg] = useState(false)
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null)
  const note = (msg: string, err = false) => { setToast({ msg, err }); setTimeout(() => setToast(null), 5000) }
  // ---- Excel workbook: the live source for the Portfolio and TCO tabs
  const [wb, setWbState] = useState<Workbook | null>(loadWorkbook)
  const setWb = (w: Workbook | null) => {
    setWbState(w)
    if (!saveWorkbook(w)) note('This workbook is too large to keep in the browser and will be lost on refresh. Download it as .xlsx to keep your edits.', true)
  }
  const wbRef = useRef<Workbook | null>(wb)
  wbRef.current = wb
  const comp = useMemo(() => (wb ? computeWorkbook(wb) : null), [wb])
  const derived = useMemo(() => deriveFeeds(wb, comp), [wb, comp])
  const feedPortfolio = derived.portfolio
  const tcoWb = derived.tco
  // What changed after an edit: compare the headline numbers before and after.
  const metrics = useMemo<Metrics | null>(() => (wb ? metricsOf(derived) : null), [derived, wb])
  const prevMetrics = useRef<{ key: string; m: Metrics } | null>(null)
  const [change, setChange] = useState<Change | null>(null)
  useEffect(() => {
    if (!wb || !metrics) { prevMetrics.current = null; setChange(null); return }
    const key = wb.name + wb.sheets.map(x => x.name).join('|'), prev = prevMetrics.current
    if (prev && prev.key === key) { const d = diffMetrics(prev.m, metrics, derived.tco?.data.currency ?? '$'); if (d) setChange(d) } else setChange(null)
    prevMetrics.current = { key, m: metrics }
  }, [metrics]) // eslint-disable-line react-hooks/exhaustive-deps
  const checks = useMemo(() => runChecks(wb, comp, derived), [wb, comp, derived])
  const [checksOpen, setChecksOpen] = useState(false)
  const saveCopy = async () => {
    if (!wb || !comp) return
    const r = await saveBlob(await exportXlsx(wb, comp), `${wb.name || 'workbook'} - updated.xlsx`)
    if (r !== 'cancelled') note(r === 'saved' ? 'Saved a copy. Your original file was not changed.' : 'Downloaded a copy. Your original file was not changed.')
  }
  const feeds: Feeds = { portfolio: feedPortfolio, tcoRows: tcoWb?.data.rows.length ?? 0, tcoCols: tcoWb?.cols ?? [], tcoCandidates: tcoWb?.cands ?? [], saveCopy: wb && comp ? saveCopy : undefined }
  useEffect(() => {
    if (!wb?.portfolio || !feedPortfolio) return
    loadPortfolio(feedPortfolio.assets, feedPortfolio.edges)
    setCustom(feedPortfolio.assets.length > 0); setRev(v => v + 1)
  }, [feedPortfolio]) // eslint-disable-line react-hooks/exhaustive-deps
  const detachWorkbookPortfolio = () => { if (wb?.portfolio) setWb({ ...wb, portfolio: null }) }
  const setFilter = (f: Partial<Filters>) => setFilters(s => ({ ...s, ...f }))
  const assets = useMemo(() => ASSETS.filter(a =>
    (!filters.domain || a.domain === filters.domain) && (!filters.rec || a.rec === filters.rec) && (!filters.risk || a.risk === filters.risk) &&
    (!filters.own || a.own === filters.own) && (!filters.life || a.life === filters.life) && (!filters.val || a.validation === filters.val)), [filters, rev])
  const active = Object.entries(filters).filter(([, v]) => v) as [string, string][]
  const Page = PAGES[page]

  const applyRemote = (p: { assets: Parameters<typeof loadPortfolio>[0]; edges: Parameters<typeof loadPortfolio>[1] }) => {
    detachWorkbookPortfolio()
    loadPortfolio(p.assets, p.edges)
    setFilters({}); setOpenId(undefined); setCustom(true); setRev(v => v + 1)
  }
  const loadCloud = async (quiet = false) => {
    try {
      const p = await fetchPortfolio()
      if (p) { const was = !!wbRef.current?.portfolio; applyRemote(p); note(`Loaded ${p.assets.length} assets from Supabase.${was ? ' The workbook no longer feeds the Portfolio tabs; choose it again in the Workbook tab to switch back.' : ''}`) }
      else if (!quiet) note('Your Supabase workspace is empty. Import a CSV to populate it.')
    } catch (e) { note(`Could not load from Supabase: ${(e as Error).message}`, true) }
  }
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      setUser(s?.user.email ?? null)
      // Supabase fires SIGNED_IN on every page load and tab focus. Never let that replace data the workbook is feeding.
      if (ev === 'SIGNED_IN' && s) setTimeout(() => { if (!wbRef.current?.portfolio) loadCloud(true) }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const applyImport = (r: ImportResult) => {
    detachWorkbookPortfolio()
    loadPortfolio(r.assets, r.edges)
    try { localStorage.setItem(STORE, JSON.stringify({ assets: r.assets, edges: r.edges })) } catch { /* storage may be unavailable */ }
    setFilters({}); setOpenId(undefined); setCustom(true); setRev(v => v + 1); setImporting(false); setPage('overview')
    if (user) savePortfolio(r.assets, r.edges).then(() => note('Saved to Supabase.')).catch(e => note(`Imported locally, but saving to Supabase failed: ${e.message}`, true))
  }
  const clearData = () => {
    detachWorkbookPortfolio()
    clearPortfolio(); try { localStorage.removeItem(STORE) } catch { /* ignore */ }
    setFilters({}); setOpenId(undefined); setCustom(false); setRev(v => v + 1)
  }

  return (
    <div className="flex min-h-full flex-col bg-ink-950 text-slate-300">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 bg-[#fff] px-4">
        <div className="flex items-center gap-2">
          <span className="grid grid-cols-2 gap-[2px]">{['#4285f4', '#ea4335', '#fbbc04', '#34a853'].map(c => <i key={c} className="block h-2 w-2 rounded-full" style={{ background: c }} />)}</span>
          <span className="text-[17px] font-medium text-slate-300">Portfolio Decision Intelligence</span>
        </div>
        <span className={`ml-2 hidden rounded-full px-3 py-1 text-xs sm:inline ${ASSETS.length > 0 ? 'bg-[#e6f4ea] text-[#137333]' : 'bg-[#f1f3f4] text-slate-400'}`}>
          {wb?.portfolio ? `${ASSETS.length} assets · live from workbook (${wb.portfolio.sheet})` : custom ? `${ASSETS.length} assets · imported (not linked to the workbook)` : 'No data loaded'}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {wb && <button onClick={() => setChecksOpen(true)} className={`rounded-full border px-4 py-1.5 text-sm ${checks.some(c => c.level === 'warn') ? 'border-[#f9ab00] bg-[#fef7e0] text-[#b06000]' : 'border-[#dadce0] text-sky-300 hover:bg-sky-500/10'}`}>Data checks ({checks.length})</button>}
          {supabase && <button onClick={() => setCloudDlg(true)} className="rounded-full border border-[#dadce0] px-4 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">{user ? `☁ ${user}` : '☁ Sign in to sync'}</button>}
          {custom && <button onClick={clearData} className="rounded-full px-3 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">Clear data</button>}
          <button onClick={() => setImporting(true)} className="rounded-full bg-[#1a73e8] px-5 py-1.5 text-sm font-medium text-[#fff] shadow-sm hover:bg-[#1765cc]">Import CSV</button>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="border-b border-white/10 bg-[#fff] md:sticky md:top-14 md:h-[calc(100vh-56px)] md:w-64 md:shrink-0 md:border-b-0 md:border-r">
          <nav className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible md:py-3 md:pr-3">
            {NAV.map(n => (
              <button key={n.id} onClick={() => setPage(n.id)}
                className={`flex shrink-0 items-center gap-3 rounded-full px-4 py-2 text-left text-sm ${page === n.id ? 'bg-[#e8f0fe] font-medium text-[#1967d2]' : 'text-slate-300 hover:bg-white/5'}`}>
                <span className="w-4 text-center">{n.icon}</span>{n.label}</button>))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h1 className="mr-2 text-[22px] font-normal text-white">{NAV.find(n => n.id === page)!.label}</h1>
            {active.map(([k, v]) => <button key={k} onClick={() => setFilter({ [k]: undefined })} className="rounded-lg border border-[#dadce0] bg-[#e8f0fe] px-2.5 py-1 text-xs text-[#1967d2] hover:bg-[#d2e3fc]">{k}: {v} ✕</button>)}
            {active.length > 0 && <button onClick={() => setFilters({})} className="text-xs text-sky-300 hover:underline">Clear all</button>}
            <span className="ml-auto text-xs text-slate-500">{assets.length}/{ASSETS.length} assets in view</span>
          </div>
          {wb && page !== 'workbook' && page !== 'rules' && page !== 'scenarios' && page !== 'health' && <FilterBar derived={derived} wb={wb} setWb={setWb} />}
          {change && page !== 'workbook' && <ChangeBanner change={change} dismiss={() => setChange(null)} />}
          {page === 'workbook' ? <WorkbookPage wb={wb} setWb={setWb} comp={comp} feeds={feeds} notify={note} />
            : page === 'tco' ? <TcoPage headline={headlineFigures(comp)} live={tcoWb && wb ? { data: tcoWb.data, sheet: wb.tco?.sheet ?? '', stale: comp?.unsupported } : undefined} goWorkbook={() => setPage('workbook')}
              onEdit={wb && tcoWb ? (row, col, text) => setWb(setCellIn(wb, wb.tco!.sheet, row, col, text)) : undefined}
              formulaAt={wb ? (row, col) => !!wb.sheets.find(x => x.name === wb.tco?.sheet)?.rows[row]?.[col]?.f : undefined}
              onDownload={wb && comp ? saveCopy : undefined} />
            : page === 'health' ? <HealthPage comp={comp} goWorkbook={() => setPage('workbook')} />
            : page === 'scenarios' ? <ScenariosPage wb={wb} setWb={setWb} current={metrics} notify={note} cur={derived.tco?.data.currency ?? '$'} />
            : page === 'rules' ? <RulesPage changed={() => setRev(v => v + 1)} />
            : <Page assets={assets} filters={filters} setFilter={setFilter} open={setOpenId} go={setPage} empty={ASSETS.length === 0} onImport={() => setImporting(true)} />}
        </main>
      </div>
      {openId && byId(openId) && <Detail id={openId} close={() => setOpenId(undefined)} open={setOpenId} editor={wb && wb.portfolio ? <AssetEditor id={openId} derived={derived} wb={wb} comp={comp} setWb={setWb} /> : null} />}
      {checksOpen && <ChecksDialog checks={checks} close={() => setChecksOpen(false)} />}
      {cloudDlg && supabase && <CloudDialog user={user} close={() => setCloudDlg(false)} load={() => { setCloudDlg(false); loadCloud() }}
        save={() => { setCloudDlg(false); savePortfolio(ASSETS, EDGES).then(() => note('Saved to Supabase.')).catch(e => note(`Save failed: ${e.message}`, true)) }} />}
      {toast && <div className={`fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-lg px-5 py-3 text-sm shadow-xl ${toast.err ? 'bg-[#d93025] text-[#fff]' : 'bg-[#202124] text-[#fff]'}`}>{toast.msg}</div>}
      {importing && <ImportDialog close={() => setImporting(false)} apply={applyImport} />}
    </div>
  )
}

function Detail({ id, close, open, editor }: { id: number; close: () => void; open: (id: number) => void; editor?: React.ReactNode }) {
  const a = byId(id)
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between border-b border-white/5 py-1.5 text-xs"><span className="text-slate-400">{k}</span><span className="text-right text-slate-300">{v}</span></div>
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={close}>
      <aside className="h-full w-full max-w-md overflow-y-auto bg-[#fff] p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3"><div><div className="label" style={{ color: domainColor(a.domain) }}>{a.domain} · {a.family}</div><h2 className="mt-1 text-xl font-medium text-white">{a.name}</h2></div>
          <button onClick={close} className="rounded-full px-2.5 py-1 text-lg text-slate-400 hover:bg-white/5">✕</button></div>
        {a.blurb && <p className="mt-2 text-sm text-slate-400">{a.blurb}</p>}
        <div className="mt-4 rounded-xl border p-3" style={{ borderColor: REC_COLOR[a.rec] + '66', background: REC_COLOR[a.rec] + '12' }}>
          <Pill color={REC_COLOR[a.rec]}>Recommendation: {a.rec}</Pill><p className="mt-2 text-xs text-slate-300">{a.recWhy}</p></div>
        <div className="mt-4"><Row k="Kind" v={a.kind} /><Row k="Lifecycle" v={a.life} /><Row k="Strategic value" v={`${a.value}/10`} /><Row k="Complexity" v={`${a.complexity}/10`} />
          <Row k="Adoption" v={`${a.adoption}%`} /><Row k="Investment" v={`$${a.invest.toLocaleString()}`} /><Row k="Ownership today" v={a.own} />
          <Row k="Risk" v={<Pill color={RISK_COLOR[a.risk]}>{a.risk}</Pill>} /><Row k="Validation" v={a.validation} /><Row k="Health score" v={a.health} /></div>
        {editor}
        <div className="mt-4 rounded-xl border border-white/10 p-3"><div className="mb-1 flex items-center justify-between text-sm font-medium">Sourcing<Pill color={SRC_COLOR[a.sourcing]}>{a.sourcing}</Pill></div>
          <Radar a={a} size={220} /><p className="text-xs text-slate-400">{a.srcWhy}</p></div>
        <div className="mt-4 text-xs"><div className="label mb-1">Depends on</div>
          <div className="flex flex-wrap gap-1.5">{a.dependencies.map(d => <button key={d} onClick={() => open(d)} className="rounded-full bg-[#f1f3f4] px-3 py-1 hover:bg-[#e8eaed]">{byId(d).name}</button>)}{!a.dependencies.length && <span className="text-slate-500">Nothing</span>}</div>
          <div className="label mb-1 mt-3">Depended on by ({a.dependents.length})</div>
          <div className="flex flex-wrap gap-1.5">{a.dependents.map(d => <button key={d} onClick={() => open(d)} className="rounded-full bg-[#f1f3f4] px-3 py-1 hover:bg-[#e8eaed]">{byId(d).name}</button>)}{!a.dependents.length && <span className="text-slate-500">Nothing</span>}</div></div>
      </aside>
    </div>
  )
}
