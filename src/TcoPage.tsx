import { useMemo, useRef, useState } from 'react'
import { parseCSV } from './csv'
import type { Headline } from './insightData'
import { Mapping, TcoData, TcoRow, buildTco, detectMapping, fmt, parseMoney, rowTotal } from './tco'

const BASE: { current: { key: string; vals: Record<string, number | string> } | null } = { current: null }  // survives tab switches
const STORE = 'pdip.tco.v1'
const PALETTE = ['#1a73e8', '#188038', '#e37400', '#9334e6', '#d93025', '#129eaf', '#e52592', '#7cb342']
const OTHER = '#9aa0a6'
const EMPTY: TcoData = { rows: [], periods: [], currency: '$' }
const load = (): TcoData => { try { const s = localStorage.getItem(STORE); return s ? JSON.parse(s) : EMPTY } catch { return EMPTY } }

const Card = ({ title, sub, children, className = '' }: { title: string; sub: string; children: React.ReactNode; className?: string }) => (
  <section className={`card p-4 ${className}`}><h3 className="text-sm font-medium text-white">{title}</h3><p className="mb-3 mt-0.5 text-xs text-slate-400">{sub}</p>{children}</section>
)

type Edit = { onEdit?: (row: number, col: number, text: string) => void; formulaAt?: (row: number, col: number) => boolean }
export default function TcoPage({ live, goWorkbook, onEdit, formulaAt, onDownload, headline }: { headline?: Headline[]; live?: { data: TcoData; sheet: string; stale?: number }; goWorkbook?: () => void; onDownload?: () => void } & Edit) {
  const [local, setData] = useState<TcoData>(load)
  const data = live ? live.data : local
  const [dlg, setDlg] = useState(false)
  const [cat, setCat] = useState<string>()
  const [type, setType] = useState<string>()
  const cur = data.currency
  const hk = (headline ?? []).map(h => h.label + h.cell).join('|')
  if (headline?.length && (!BASE.current || BASE.current.key !== hk)) BASE.current = { key: hk, vals: Object.fromEntries(headline.map(h => [h.label, h.value])) }
  const changed = (headline ?? []).filter(h => BASE.current && BASE.current.vals[h.label] !== h.value)
  const hasType = data.rows.some(r => r.type)
  const comp = data.axis === 'component'

  const rows = useMemo(() => data.rows.filter(r => (!cat || r.category === cat) && (!type || r.type === type)), [data, cat, type])
  const agg = useMemo(() => {
    const total = rows.reduce((s, r) => s + rowTotal(r), 0)
    const byCat = new Map<string, number>(), byType = new Map<string, number>()
    rows.forEach(r => { const t = rowTotal(r); byCat.set(r.category, (byCat.get(r.category) ?? 0) + t); if (r.type) byType.set(r.type, (byType.get(r.type) ?? 0) + t) })
    const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
    const perPeriod = data.periods.map(p => rows.reduce((s, r) => s + (r.costs[p] ?? 0), 0))
    const peak = perPeriod.length ? perPeriod.indexOf(Math.max(...perPeriod)) : -1
    const items = [...rows].sort((a, b) => rowTotal(b) - rowTotal(a))
    return { total, cats, byType: [...byType.entries()].sort((a, b) => b[1] - a[1]), perPeriod, peak, items }
  }, [rows, data.periods])

  const save = (d: TcoData) => { setData(d); setCat(undefined); setType(undefined); try { localStorage.setItem(STORE, JSON.stringify(d)) } catch { /* storage may be unavailable */ } }
  const clear = () => { setData(EMPTY); setCat(undefined); setType(undefined); try { localStorage.removeItem(STORE) } catch { /* ignore */ } }
  const colorOf = (c: string) => { const i = agg.cats.findIndex(x => x[0] === c); return i >= 0 && i < PALETTE.length ? PALETTE[i] : OTHER }

  const kpis = [
    { label: 'Total cost of ownership', value: fmt(agg.total, cur), full: fmt(agg.total, cur, true), hint: `${data.periods.length} ${comp ? 'cost column' : 'period'}${data.periods.length === 1 ? '' : 's'} added together` },
    { label: comp ? 'Average per cost column' : 'Average per period', value: fmt(data.periods.length ? agg.total / data.periods.length : 0, cur), hint: comp ? 'Total divided by number of cost columns' : 'Total divided by number of periods' },
    { label: comp ? 'Largest cost column' : 'Peak period', value: agg.peak >= 0 ? data.periods[agg.peak] : '0', hint: agg.peak >= 0 ? `${fmt(agg.perPeriod[agg.peak], cur)} ${comp ? 'in that column' : 'in that period'}` : 'No data yet' },
    { label: 'Largest cost category', value: agg.cats[0]?.[0] ?? '0', hint: agg.cats[0] && agg.total ? `${Math.round((100 * agg.cats[0][1]) / agg.total)}% of total` : 'No data yet' },
    { label: 'Cost items', value: String(rows.length), hint: `${agg.cats.length} categor${agg.cats.length === 1 ? 'y' : 'ies'}` }
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {live && <div className="flex flex-1 flex-wrap items-center gap-2 rounded-xl bg-[#e6f4ea] px-4 py-2 text-sm text-[#137333]"><span>● Live from sheet <b>{live.sheet}</b> in the Workbook tab. Edit a value or formula there and this page updates.{live.stale ? ` Note: ${live.stale} formula(s) cannot be recalculated and keep Excel's last values.` : ''}</span><button onClick={goWorkbook} className="rounded-full border border-[#137333] px-3 py-0.5 text-xs hover:bg-[#ceead6]">Open workbook</button></div>}
        {!live && <button onClick={() => setDlg(true)} className="rounded-full bg-[#1a73e8] px-5 py-1.5 text-sm font-medium text-[#fff] hover:bg-[#1765cc]">{data.rows.length ? 'Replace TCO data' : 'Import TCO CSV'}</button>}
        {!live && data.rows.length > 0 && <button onClick={clear} className="rounded-full px-3 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">Clear</button>}
        {cat && <button onClick={() => setCat(undefined)} className="rounded-lg border border-[#dadce0] bg-[#e8f0fe] px-2.5 py-1 text-xs text-[#1967d2]">Category: {cat} ✕</button>}
        {type && <button onClick={() => setType(undefined)} className="rounded-lg border border-[#dadce0] bg-[#e8f0fe] px-2.5 py-1 text-xs text-[#1967d2]">Type: {type} ✕</button>}
      </div>

      <details open className="card p-4 text-sm text-slate-300">
        <summary className="cursor-pointer text-base font-medium text-white">About this page: what it does and how the spreadsheet fits in</summary>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">What the workbook does</div>
            <p className="mt-1">A technology portfolio economics and decision-support model for the Vanguard Workplace Solutions Agent Experience ecosystem. It turns an application inventory into a view of where run and build money goes, what is duplicated or unused, and what could be released to fund innovation. Costs are undiscounted and exclude depreciation and internal labour not charged to a component.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><b>Where is the money going?</b> Run and FY2027 build by application, capability, vendor and journey.</li>
              <li><b>What can be retired or consolidated?</b> Retirement candidates, redundancy and replacement economics.</li>
              <li><b>Build, buy or hybrid?</b> Suitability Index and decision rules by capability.</li>
              <li><b>How much can fund the shift?</b> Evidence-tiered opportunity against the FY2027 build.</li>
              <li><b>Where does complexity cost us?</b> Complexity score and cost exposure per application.</li>
            </ul>
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">How the spreadsheet fits in</div>
            <p className="mt-1">The Workbook tab holds your Excel file with its formulas. This page reads the cost table you chose under "TCO tab reads from". Edit a number here, or on the Workbook tab, and the workbook recalculates. The totals, the other tabs and the Dashboard filters update from the same cells. {live ? <>Right now it reads sheet <b>{live.sheet}</b>.</> : 'Open a workbook, or import a CSV, to see your own figures.'}</p>
            <p className="mt-2">Your file on disk is not overwritten. Use "Save a copy (.xlsx)" to write the changes to a new file. Blue cells in the workbook are inputs and assumptions, and black cells are formulas. Change blue cells only.</p>
            <div className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">Where to look in the workbook</div>
            <p className="mt-1">Inputs are held on <b>Applications</b> (all application inputs), <b>Data assets</b>, <b>Cost estimates</b> and <b>Desktop options</b>. Start with the Executive Decision Dashboard and Funding the shift, then drill into the tab that matches your question.</p>
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">How the numbers are built</div>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><b>Run cost</b> = run licences + run hosting + run support. It is shown only when all three are entered. Estimated components use allocated base run from Cost estimates until costed.</li>
              <li><b>Build cost</b> = funded build + proposed build, FY2027 only. Build for uncosted components is not estimated.</li>
              <li><b>Total cost</b> = annual run + FY2027 build.</li>
              <li><b>Net opportunity</b> = avoidable run − replacement run. It is counted only when the case is sized. One-time exit cost is reviewed separately.</li>
              <li><b>Payback</b> = one-time cost ÷ annual run savings.</li>
            </ul>
            <div className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">How far to trust it</div>
            <p className="mt-1"><b>Validated</b> figures are confirmed by Finance, the product owner or the platform owner. <b>Hypothesis</b> and <b>Estimate</b> figures are analyst judgement pending validation, and low-confidence figures are for sizing only. Do not commit funds on them. Shared platforms are included at an assumed Workplace Solutions share.</p>
          </div>
        </div>
        {headline && headline.length > 0 && (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Live headline figures from your workbook</span>
              <span className="text-xs text-slate-500">{changed.length ? `${changed.length} changed since you opened the file` : 'nothing changed since you opened the file'}</span>
            </div>
            <table className="mt-1 w-full text-xs">
              <tbody>
                {headline.map(h => {
                  const was = BASE.current?.vals[h.label], diff = was !== undefined && was !== h.value
                  const show = (v: number | string) => typeof v === 'number' ? (h.pct ? `${(v * 100).toFixed(1)}%` : /in view/i.test(h.label) ? String(v) : fmt(v, cur)) : v
                  return (
                    <tr key={h.label} className={`border-b border-slate-100 ${diff ? 'bg-[#fef7e0]' : ''}`}>
                      <td className="py-1 pr-2">{h.label}</td>
                      <td className="py-1 pr-2 text-right font-medium text-white">{show(h.value)}</td>
                      <td className="py-1 pr-2 text-right text-slate-500">{diff ? `was ${show(was!)}` : ''}</td>
                      <td className="py-1 text-slate-500">{h.cell}</td>
                    </tr>)
                })}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-slate-500">Read from the labelled cells of your workbook after recalculation, so they follow every edit and filter. Highlighted rows changed since the file was opened.</p>
          </div>
        )}
        <details className="mt-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-medium text-white">Workbook headline figures, key terms and governance</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Scope</div>
              <p className="mt-1">23 components: 9 costed and 14 uncosted. Six data assets are included, and their cost is a subset of the owning component run, so do not add it to application totals. Only the nine costed components are mapped to journeys, and shared platforms are spread pro rata. The two legacy examples are illustrative sample figures.</p>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Key terms</div>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li><b>Avoidable run</b>: annual run that stops if the component is retired or consolidated.</li>
                <li><b>Replacement run</b>: incremental annual run on the component that absorbs the workload.</li>
                <li><b>Complexity cost exposure</b>: annual run × complexity premium × (score − 1) ÷ 4. It is an exposure to manage, not a saving.</li>
                <li><b>Strategic value</b>: 1 to 5 rating of differentiation and participant or associate impact. A hypothesis until validated.</li>
                <li><b>Strategic dependency</b>: strategic value of 4 or more and replacement difficulty High or Very High.</li>
                <li><b>Suitability Index</b>: 0 to 100. Higher favours building or owning.</li>
                <li><b>Efficiency Index</b>: 0 to 100 balance of value against cost, complexity and redundancy. Categories are Retire, Consolidate, Modernize, Invest and Sustain.</li>
                <li><b>Ownership</b>: Buy is commercially sourced, Build is Vanguard-authored, and Hybrid is a packaged platform with material Vanguard development.</li>
              </ul>
              <div className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">Governance</div>
              <p className="mt-1">Validate costs (Technology finance), ownership (Platform owners), capability mapping (Architecture leadership), overlap, and retirement assumptions. Then Workplace Solutions leadership approves investment against validated tiers only. A reviewer outside the build team should check formulas, mappings and estimates before client release.</p>
              <div className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">Limitations</div>
              <p className="mt-1">Estimates and seeded scores are hypotheses. Allocation of shared platforms is assumed. Vendor identities marked "(to confirm)" should be checked before relying on concentration flags.</p>
            </div>
          </div>
        </details>
      </details>

      {!data.rows.length && !live && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f9ab00] bg-[#fef7e0] p-4 text-sm text-[#b06000]">
          <span className="min-w-[240px] flex-1"><b>No TCO data loaded.</b> Everything below shows 0. Export your TCO model's cost table to CSV (one row per cost item, one column per year) and import it. You will see a total to check against your model before anything is saved.</span>
          <button onClick={() => setDlg(true)} className="rounded-full bg-[#1a73e8] px-5 py-1.5 font-medium text-[#fff]">Import TCO CSV</button>
          {goWorkbook && <button onClick={goWorkbook} className="rounded-full border border-[#b06000] px-4 py-1.5 font-medium">Or open an Excel workbook</button>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map(k => (
          <div key={k.label} className="card p-3" title={k.full}>
            <div className="label">{k.label}</div>
            <div className="mt-1 truncate text-2xl font-semibold text-white">{k.value}</div>
            <div className="mt-1 text-[11px] text-slate-500">{k.hint}</div>
          </div>))}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3" title={comp ? 'Cost by component' : 'Cost over time'} sub={comp ? 'Each bar is one cost column (for example licences, hosting or support); colours show which category the money goes to.' : 'Each bar is one period; colours show which category the money goes to.'}>
          {data.periods.length ? <StackedBars data={data} rows={rows} cats={agg.cats.map(c => c[0])} colorOf={colorOf} cur={cur} /> : <Empty />}
        </Card>
        <Card className="xl:col-span-2" title="Where the money goes" sub="Share of total by category. Click a category to filter the whole page.">
          <div className="space-y-2.5">
            {agg.cats.map(([c, v]) => (
              <button key={c} onClick={() => setCat(cat === c ? undefined : c)} className="block w-full text-left">
                <div className="mb-1 flex justify-between text-xs"><span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(c) }} />{c}</span>
                  <span className="text-slate-400" title={fmt(v, cur, true)}>{fmt(v, cur)} · {agg.total ? Math.round((100 * v) / agg.total) : 0}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[#f1f3f4]"><div className="h-full rounded-full" style={{ width: `${agg.total ? (100 * v) / agg.total : 0}%`, background: colorOf(c) }} /></div>
              </button>))}
            {!agg.cats.length && <Empty />}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className={hasType ? 'xl:col-span-3' : 'xl:col-span-5'} title="Biggest cost items" sub="The ten items that cost the most over the whole period.">
          <div className="space-y-2">
            {agg.items.slice(0, 10).map((r, i) => {
              const t = rowTotal(r), max = rowTotal(agg.items[0]) || 1
              return (
                <div key={i} className="grid grid-cols-[minmax(0,12rem)_1fr_5rem] items-center gap-3 text-xs">
                  <span className="truncate" title={`${r.item} (${r.category})`}>{r.item}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f1f3f4]"><div className="h-full rounded-full" style={{ width: `${Math.max(0, (100 * t) / max)}%`, background: colorOf(r.category) }} /></div>
                  <span className="text-right text-slate-300" title={fmt(t, cur, true)}>{fmt(t, cur)}</span>
                </div>)
            })}
            {!agg.items.length && <Empty />}
          </div>
        </Card>
        {hasType && (
          <Card className="xl:col-span-2" title="Cost type" sub="How the total splits by cost type (for example one-time vs recurring). Click to filter.">
            <div className="space-y-2.5">
              {agg.byType.map(([t, v]) => (
                <button key={t} onClick={() => setType(type === t ? undefined : t)} className="block w-full text-left">
                  <div className="mb-1 flex justify-between text-xs"><span>{t}</span><span className="text-slate-400">{fmt(v, cur)} · {agg.total ? Math.round((100 * v) / agg.total) : 0}%</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f1f3f4]"><div className="h-full rounded-full bg-[#1a73e8]" style={{ width: `${agg.total ? (100 * v) / agg.total : 0}%` }} /></div>
                </button>))}
            </div>
          </Card>)}
      </div>

      <Card title="All cost lines" sub={live && onEdit ? 'Click any amount to change it. Every number on this page, the other dashboard tabs and the Workbook tab updates straight away.' : 'The detail behind every number above. Totals match your imported file.'}>
        {live && onEdit && (
          <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span><span className="rounded bg-[#e8f0fe] px-1.5 py-0.5 text-[#1967d2]">blue</span> = typed value, edit freely</span>
            <span><span className="rounded bg-[#fef7e0] px-1.5 py-0.5 text-[#b06000]">amber</span> = formula in the workbook; typing a number replaces the formula</span>
            {onDownload && <button onClick={onDownload} className="ml-auto rounded-full border border-[#1a73e8] px-3 py-1 font-medium text-[#1a73e8] hover:bg-[#e8f0fe]">Save a copy (.xlsx)</button>}
          </div>)}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="label border-b border-white/10"><tr><th className="py-2 text-left">Item</th><th className="text-left">Category</th>{hasType && <th className="text-left">Type</th>}
              {data.periods.map(p => <th key={p} className="px-2 text-right">{p}</th>)}<th className="px-2 text-right">Total</th></tr></thead>
            <tbody>
              {rows.map((r, i) => <TableRow key={i} r={r} periods={data.periods} cur={cur} hasType={hasType} edit={live ? { onEdit, formulaAt } : {}} />)}
              <tr className="border-t-2 border-white/20 font-medium">
                <td className="py-2" colSpan={hasType ? 3 : 2}>Total</td>
                {data.periods.map((p, i) => <td key={p} className="px-2 text-right">{fmt(agg.perPeriod[i] ?? 0, cur, true)}</td>)}
                <td className="px-2 text-right">{fmt(agg.total, cur, true)}</td></tr>
            </tbody>
          </table>
          {!rows.length && <Empty />}
        </div>
      </Card>
      {dlg && <TcoImport close={() => setDlg(false)} apply={d => { save(d); setDlg(false) }} />}
    </div>
  )
}

const Empty = () => <div className="py-8 text-center text-sm text-slate-500">No data yet.</div>
/** An amount that can be typed over. It shows the full number, and writes the change to the workbook cell it came from. */
function AmountCell({ value, cur, at, edit }: { value: number; cur: string; at?: { row: number; col: number }; edit: Edit }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (!at || !edit.onEdit) return <td className="px-2 text-right">{fmt(value, cur, true)}</td>
  const isF = !!edit.formulaAt?.(at.row, at.col)
  const commit = () => {
    if (draft === null) return
    const n = parseMoney(draft)
    if (n !== null && n !== value) edit.onEdit!(at.row, at.col, String(n))
    setDraft(null)
  }
  return (
    <td className="px-1 text-right">
      <input value={draft ?? fmt(value, cur, true)} title={isF ? 'This amount is a formula in the workbook. Typing a number replaces it.' : 'Click to edit'}
        onFocus={e => { setDraft(String(Math.round(value * 100) / 100)); e.target.select() }} onChange={e => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur() } }}
        className={`w-28 rounded border px-1.5 py-0.5 text-right ${isF ? 'border-[#f9ab00] bg-[#fef7e0] text-[#b06000]' : 'border-[#d2e3fc] bg-[#e8f0fe] text-[#1967d2]'} focus:border-[#1a73e8] focus:outline-none`} />
    </td>
  )
}
const TableRow = ({ r, periods, cur, hasType, edit }: { r: TcoRow; periods: string[]; cur: string; hasType: boolean; edit: Edit }) => (
  <tr className="border-b border-white/5 hover:bg-white/5"><td className="py-1.5">{r.item}</td><td className="text-slate-400">{r.category}</td>{hasType && <td className="text-slate-400">{r.type}</td>}
    {periods.map(p => <AmountCell key={p} value={r.costs[p] ?? 0} cur={cur} at={r.src?.[p]} edit={edit} />)}<td className="px-2 text-right font-medium">{fmt(rowTotal(r), cur, true)}</td></tr>
)

function StackedBars({ data, rows, cats, colorOf, cur }: { data: TcoData; rows: TcoRow[]; cats: string[]; colorOf: (c: string) => string; cur: string }) {
  const W = 640, H = 280, L = 56, B = 30, T = 10
  const totals = data.periods.map(p => rows.reduce((s, r) => s + Math.max(0, r.costs[p] ?? 0), 0))
  const max = Math.max(1, ...totals), bw = Math.min(70, ((W - L - 10) / data.periods.length) * 0.6)
  const y = (v: number) => H - B - (v / max) * (H - B - T)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {[0, 0.25, 0.5, 0.75, 1].map(f => <g key={f}><line x1={L} x2={W - 10} y1={y(max * f)} y2={y(max * f)} stroke="#e8eaed" /><text x={L - 6} y={y(max * f) + 3} textAnchor="end" fontSize="10" className="fill-slate-500">{fmt(max * f, cur)}</text></g>)}
        {data.periods.map((p, i) => {
          const x = L + ((i + 0.5) * (W - L - 10)) / data.periods.length - bw / 2
          let acc = 0
          return (
            <g key={p}>
              {cats.map(c => {
                const v = rows.filter(r => r.category === c).reduce((s, r) => s + Math.max(0, r.costs[p] ?? 0), 0)
                if (!v) return null
                const y0 = y(acc + v), h = y(acc) - y0; acc += v
                return <rect key={c} x={x} y={y0} width={bw} height={Math.max(0, h)} fill={colorOf(c)}><title>{`${p} · ${c}: ${fmt(v, cur, true)}`}</title></rect>
              })}
              <text x={x + bw / 2} y={y(acc) - 4} textAnchor="middle" fontSize="10" className="fill-slate-300">{fmt(totals[i], cur)}</text>
              <text x={x + bw / 2} y={H - 12} textAnchor="middle" fontSize="10" className="fill-slate-400">{p}</text>
            </g>)
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">{cats.slice(0, 8).map(c => <span key={c}><i className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: colorOf(c) }} />{c}</span>)}{cats.length > 8 && <span>+{cats.length - 8} more (grey)</span>}</div>
    </div>
  )
}

function TcoImport({ close, apply }: { close: () => void; apply: (d: TcoData) => void }) {
  const [table, setTable] = useState<string[][] | null>(null)
  const [map, setMap] = useState<Mapping | null>(null)
  const [file, setFile] = useState(''), [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const read = async (f?: File) => {
    if (!f) return
    const t = parseCSV(await f.text()); setFile(f.name)
    if (t.length < 2) { setErr('The file needs a header row and at least one data row.'); setTable(null); return }
    setErr(''); setTable(t); setMap(detectMapping(t))
  }
  const built = useMemo(() => (table && map ? buildTco(table, map) : null), [table, map])
  const total = built ? built.data.rows.reduce((s, r) => s + rowTotal(r), 0) : 0
  const head = table?.[0] ?? []
  const Sel = ({ label, k, optional }: { label: string; k: 'item' | 'category' | 'type' | 'periodCol' | 'amountCol'; optional?: boolean }) => (
    <label className="text-xs text-slate-400">{label}
      <select value={map![k]} onChange={e => setMap({ ...map!, [k]: Number(e.target.value) })} className="mt-1 block w-full rounded-lg border border-[#dadce0] bg-[#fff] px-2 py-1.5 text-sm text-slate-300">
        {optional && <option value={-1}>(none)</option>}{head.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></label>)
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fff] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between"><div><h2 className="text-xl font-medium text-white">Import TCO model</h2>
          <p className="mt-1 text-sm text-slate-400">Export the cost table from your workbook as CSV. Columns are matched automatically and you can correct them below. Nothing leaves your browser.</p></div>
          <button onClick={close} className="rounded-full px-2 py-1 text-lg text-slate-400 hover:bg-white/5">✕</button></div>
        <div onClick={() => input.current?.click()} className="mt-4 cursor-pointer rounded-xl border-2 border-dashed border-white/20 p-6 text-center text-sm hover:bg-white/5"
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); read(e.dataTransfer.files[0]) }}>
          {file || 'Drop a .csv file here, or click to browse'}<input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={e => read(e.target.files?.[0])} /></div>
        {err && <p className="mt-2 text-xs text-[#c5221f]">{err}</p>}
        {table && map && (
          <div className="mt-5 space-y-4">
            <div className="flex gap-4 text-sm">
              {(['wide', 'long'] as const).map(f => <label key={f} className="flex items-center gap-1.5"><input type="radio" checked={map.format === f} onChange={() => setMap({ ...map, format: f })} />
                {f === 'wide' ? 'Years are columns' : 'Years are rows (Period + Amount columns)'}</label>)}
            </div>
            {map.format === 'wide' && <label className="flex items-center gap-2 text-sm text-slate-300">The ticked columns are<select value={map.axis} onChange={e => setMap({ ...map, axis: e.target.value as 'time' | 'component' })} className="rounded-lg border border-[#dadce0] bg-[#fff] px-2 py-1 text-sm"><option value="component">cost components (licences, hosting, build...)</option><option value="time">years or periods</option></select></label>}
            <div className="grid gap-3 sm:grid-cols-3"><Sel label="Cost item" k="item" /><Sel label="Category" k="category" optional /><Sel label="Cost type (optional)" k="type" optional /></div>
            {map.format === 'long' ? <div className="grid gap-3 sm:grid-cols-2"><Sel label="Period column" k="periodCol" /><Sel label="Amount column" k="amountCol" /></div> : (
              <div><div className="mb-1 text-xs text-slate-400">Cost columns to add up (tick the cost columns; leave out any column that is already a total or a saving)</div>
                <div className="flex flex-wrap gap-2">{head.map((h, i) => (
                  <label key={i} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${map.periods.includes(i) ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1967d2]' : 'border-[#dadce0] text-slate-400'}`}>
                    <input type="checkbox" className="hidden" checked={map.periods.includes(i)} onChange={() => setMap({ ...map, periods: map.periods.includes(i) ? map.periods.filter(x => x !== i) : [...map.periods, i].sort((a, b) => a - b) })} />{h || `Column ${i + 1}`}</label>))}</div></div>)}
            <label className="block w-24 text-xs text-slate-400">Currency<input value={map.currency} onChange={e => setMap({ ...map, currency: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#dadce0] px-2 py-1.5 text-sm" /></label>
            {built && (
              <div className="rounded-xl bg-[#e8f0fe] p-3 text-sm text-[#1967d2]">
                <b>Check against your model:</b> {built.data.rows.length} cost lines, {built.data.periods.length} period(s), total <b>{fmt(total, built.data.currency, true)}</b>.
                <div className="text-xs">If this total does not match the grand total in your workbook, adjust the columns above.</div>
              </div>)}
            {built?.warnings.map((w, i) => <p key={i} className="rounded-lg bg-[#fef7e0] p-2 text-xs text-[#b06000]">{w}</p>)}
          </div>)}
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={close} className="rounded-full px-5 py-2 text-sm text-sky-300 hover:bg-sky-500/10">Cancel</button>
          <button disabled={!built || !built.data.rows.length} onClick={() => built && apply(built.data)} className="rounded-full bg-[#1a73e8] px-6 py-2 text-sm font-medium text-[#fff] hover:bg-[#1765cc] disabled:opacity-40">Import</button>
        </div>
      </div>
    </div>
  )
}
