import { useMemo, useRef, useState } from 'react'
import { Derived, Check, Metrics, Scenario, applyValues, loadScenarios, metricsForWorkbook, saveScenarios, snapshotValues } from './insightData'
import { RECS } from './logic'
import { fmt } from './tco'
import { Computed, Workbook, setCell } from './workbook'

// ---------------------------------------------------------------- 1. filters that live in the workbook
export function FilterBar({ derived, wb, setWb }: { derived: Derived; wb: Workbook; setWb: (w: Workbook) => void }) {
  if (!derived.filters.length) return null
  const active = derived.filters.some(f => f.value !== 'All')
  const set = (f: Derived['filters'][number], value: string) => setWb(setCell(wb, f.sheet, f.row, f.col, value))
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#d2e3fc] bg-[#f8fbff] px-4 py-2 text-xs">
      <span className="font-medium text-[#1967d2]">Filters from your workbook</span>
      {derived.filters.map(f => (
        <label key={`${f.sheet}${f.row}${f.col}`} className="flex items-center gap-1.5 text-slate-400">{f.label}
          <select value={f.options.includes(f.value) ? f.value : 'All'} onChange={e => set(f, e.target.value)}
            className={`rounded-lg border px-2 py-1 text-sm ${f.value !== 'All' ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1967d2]' : 'border-[#dadce0] bg-[#fff] text-slate-300'}`}>
            {f.options.map(o => <option key={o}>{o}</option>)}</select></label>))}
      {active && <button onClick={() => derived.filters.forEach(f => { if (f.value !== 'All') wb = setCell(wb, f.sheet, f.row, f.col, 'All'); setWb(wb) })} className="text-[#1a73e8] hover:underline">Reset to All</button>}
      <span className="ml-auto text-slate-500">These are the drop-downs on your sheet; changing one here changes the sheet and every number below.</span>
    </div>
  )
}

// ---------------------------------------------------------------- 5. what changed after an edit
export interface Change { lines: string[]; flips: string[]; at: number }
export function diffMetrics(a: Metrics, b: Metrics, cur: string): Change | null {
  const lines: string[] = []
  const money = (label: string, x: number, y: number) => { if (Math.round(x) !== Math.round(y)) lines.push(`${label}: ${fmt(x, cur)} → ${fmt(y, cur)} (${y > x ? '+' : '−'}${fmt(Math.abs(y - x), cur)})`) }
  money('TCO total', a.tco, b.tco); money('Annual investment', a.invest, b.invest)
  if (a.assets !== b.assets) lines.push(`Applications in view: ${a.assets} → ${b.assets}`)
  if (Math.abs(a.avgValue - b.avgValue) >= 0.05) lines.push(`Average strategic value: ${a.avgValue.toFixed(1)} → ${b.avgValue.toFixed(1)}`)
  const flips = Object.keys(b.recByName).filter(n => a.recByName[n] && a.recByName[n] !== b.recByName[n]).map(n => `${n}: ${a.recByName[n]} → ${b.recByName[n]}`)
  return lines.length || flips.length ? { lines, flips, at: Date.now() } : null
}
export function ChangeBanner({ change, dismiss }: { change: Change; dismiss: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-[#fdd663] bg-[#fef7e0] px-4 py-2.5 text-sm text-[#7a4f01]">
      <span className="mt-0.5">●</span>
      <div className="min-w-0 flex-1">
        <div className="font-medium">Your last change moved these numbers</div>
        <ul className="mt-0.5 list-disc pl-5 text-xs">{change.lines.map(l => <li key={l}>{l}</li>)}
          {change.flips.length > 0 && <li>{change.flips.length} recommendation(s) changed: {change.flips.slice(0, 4).join('; ')}{change.flips.length > 4 ? ` …and ${change.flips.length - 4} more` : ''}</li>}</ul>
      </div>
      <button onClick={dismiss} className="rounded-full px-2 text-lg leading-none hover:bg-black/5" title="Dismiss">✕</button>
    </div>
  )
}

// ---------------------------------------------------------------- 6. data checks
export function ChecksDialog({ checks, close }: { checks: Check[]; close: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fff] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between"><h2 className="text-xl font-medium text-white">Data checks</h2><button onClick={close} className="rounded-full px-2.5 text-lg text-slate-400 hover:bg-white/5">✕</button></div>
        <p className="mt-1 text-xs text-slate-400">Things worth confirming before the numbers are used for a decision. The checks run again after every edit.</p>
        {!checks.length && <div className="mt-4 rounded-lg bg-[#e6f4ea] p-3 text-sm text-[#137333]">Nothing to flag.</div>}
        <ul className="mt-4 space-y-2">{checks.map((c, i) => (
          <li key={i} className={`rounded-lg border p-3 text-sm ${c.level === 'warn' ? 'border-[#f9ab00] bg-[#fef7e0] text-[#7a4f01]' : 'border-[#dadce0] bg-[#f8f9fa] text-slate-300'}`}>
            <div className="font-medium">{c.level === 'warn' ? '⚠ ' : 'ℹ '}{c.title}</div><div className="mt-0.5 text-xs">{c.detail}</div></li>))}</ul>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 3. edit an application from any tab
const SCORES: [string, string, string][] = [['value', 'Strategic value', 'value'], ['complexity', 'Maintenance complexity', 'complexity'], ['maturity', 'Market maturity', 'maturity'],
  ['control', 'Control need', 'control'], ['integration', 'Integration load', 'integ'], ['vendor', 'Vendor dependency', 'vendor']]

export function AssetEditor({ id, derived, wb, comp, setWb }: { id: number; derived: Derived; wb: Workbook; comp: Computed | null; setWb: (w: Workbook) => void }) {
  const p = derived.portfolio, reg = wb.portfolio
  const idx = p ? p.assets.findIndex(a => a.id === id) : -1
  if (!p || !reg || idx < 0) return null
  const a = p.assets[idx] as unknown as Record<string, number | string>, row = p.sheetRows[idx]
  const sheet = wb.sheets.find(s => s.name === reg.sheet)
  const colOf = (k: string) => (p.cols[k] === undefined ? -1 : p.left + p.cols[k])
  const isF = (k: string) => !!sheet?.rows[row]?.[colOf(k)]?.f
  const write = (k: string, text: string) => setWb(setCell(wb, reg.sheet, row, colOf(k), text))
  const distinct = (k: string) => {
    const c = colOf(k), vals = comp?.sheets.get(reg.sheet) ?? []
    return [...new Set(vals.slice(reg.top).map(r => String(r[c] ?? '').trim()).filter(Boolean))]
  }
  const rows: JSX.Element[] = []
  for (const [k, label, prop] of SCORES) {
    const f = p.scale[k]
    if (f === undefined || colOf(k) < 0) continue
    const max = Math.round(10 / f), native = Math.round((Number(a[prop]) / f) * 10) / 10
    rows.push(
      <Field key={k} label={`${label} (1–${max})`} formula={isF(k)}>
        {max <= 10
          ? <select value={Math.round(native)} onChange={e => write(k, e.target.value)} className={sel(isF(k))}>{Array.from({ length: max }, (_, i) => i + 1).map(n => <option key={n}>{n}</option>)}</select>
          : <input type="number" min={0} max={max} defaultValue={native} onBlur={e => { if (e.target.value !== '' && Number(e.target.value) !== native) write(k, e.target.value) }} className={sel(isF(k)) + ' w-20'} />}
      </Field>)
  }
  if (colOf('lifecycle') >= 0) {
    const cur = String(sheet && comp?.sheets.get(reg.sheet)?.[row]?.[colOf('lifecycle')] || '')
    const opts = distinct('lifecycle')
    rows.push(<Field key="life" label="Usage status" formula={isF('lifecycle')}><select value={cur} onChange={e => write('lifecycle', e.target.value)} className={sel(isF('lifecycle'))}>{!opts.includes(cur) && <option>{cur}</option>}{opts.map(o => <option key={o}>{o}</option>)}</select></Field>)
  }
  if (colOf('recommendation') >= 0) {
    const cur = String(comp?.sheets.get(reg.sheet)?.[row]?.[colOf('recommendation')] ?? '')
    rows.push(<Field key="rec" label="Recommendation in your file" formula={isF('recommendation')}><select value={cur} onChange={e => write('recommendation', e.target.value)} className={sel(isF('recommendation'))}>
      <option value="">(let the rules decide)</option>{!RECS.includes(cur as never) && cur && <option>{cur}</option>}{RECS.map(o => <option key={o}>{o}</option>)}</select></Field>)
  }
  if (!rows.length) return null
  return (
    <div className="mt-4 rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-3">
      <div className="text-sm font-medium text-[#1967d2]">Edit in your workbook</div>
      <p className="mt-0.5 text-[11px] text-slate-400">Each change is written to this application's row on sheet <b>{reg.sheet}</b> (row {row + 1}) and every tab updates. Amber fields are formulas; choosing a value replaces the formula.</p>
      <div className="mt-2 space-y-1.5">{rows}</div>
    </div>
  )
}
const sel = (formula: boolean) => `rounded-lg border px-2 py-1 text-sm ${formula ? 'border-[#f9ab00] bg-[#fef7e0] text-[#b06000]' : 'border-[#dadce0] bg-[#fff] text-slate-300'}`
const Field = ({ label, formula, children }: { label: string; formula: boolean; children: React.ReactNode }) =>
  <div className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-400" title={formula ? 'This cell is a formula in the workbook' : undefined}>{label}{formula ? ' ƒ' : ''}</span>{children}</div>

// ---------------------------------------------------------------- 4. scenarios
export function ScenariosPage({ wb, setWb, current, notify, cur }: { wb: Workbook | null; setWb: (w: Workbook) => void; current: Metrics | null; notify: (m: string, err?: boolean) => void; cur: string }) {
  const [list, setList] = useState<Scenario[]>(loadScenarios)
  const [name, setName] = useState('')
  const cache = useRef(new Map<string, Metrics>())
  const sig = wb ? wb.name + wb.sheets.map(s => s.rows.length).join(',') : ''
  const sigRef = useRef(sig)
  if (sigRef.current !== sig) { cache.current.clear(); sigRef.current = sig }
  const scen = useMemo(() => (wb ? list.map(s => {
    let m = cache.current.get(s.id + s.savedAt)
    if (!m) { m = metricsForWorkbook(applyValues(wb, s.values)); cache.current.set(s.id + s.savedAt, m) }
    return { s, m }
  }) : []), [list, sig]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!wb || !current) return <div className="card p-10 text-center text-sm text-slate-400">Open a workbook first. A scenario is a saved set of the values you typed into it, so you can try an idea and compare it with where you started.</div>
  const persist = (next: Scenario[]) => { if (!saveScenarios(next)) notify('Could not store this scenario in the browser (storage is full). Delete an older scenario and try again.', true); else setList(next) }
  const save = () => {
    const n = name.trim() || `Scenario ${list.length + 1}`
    if (list.length >= 8) return notify('You can keep up to 8 scenarios. Delete one first.', true)
    persist([...list, { id: String(Date.now()), name: n, savedAt: new Date().toISOString(), values: snapshotValues(wb) }]); setName(''); notify(`Saved "${n}" from the current values.`)
  }
  type Row = { label: string; get: (m: Metrics) => number; show: (n: number) => string; goodUp?: boolean }
  const money = (n: number) => fmt(n, cur)
  const rows: Row[] = [
    { label: 'TCO total', get: m => m.tco, show: money },
    { label: 'Annual investment (sum of annual run)', get: m => m.invest, show: money },
    { label: 'Applications in view', get: m => m.assets, show: n => String(n) },
    { label: 'Average strategic value', get: m => m.avgValue, show: n => n.toFixed(1), goodUp: true },
    ...(['Retire', 'Consolidate', 'Modernize', 'Invest', 'Sustain', 'Validate'] as const).map(r => ({ label: `Recommended: ${r}`, get: (m: Metrics) => m.recs[r] ?? 0, show: (n: number) => String(n) })),
    ...Object.keys(current.byColumn).map(k => ({ label: `Cost column: ${k}`, get: (m: Metrics) => m.byColumn[k] ?? 0, show: money }))
  ]
  const delta = (r: Row, v: number, base: number) => {
    const d = v - base
    if (Math.abs(d) < (r.label.startsWith('Average') ? 0.05 : 0.5)) return <span className="text-slate-500">no change</span>
    const good = r.goodUp === undefined ? false : (d > 0) === r.goodUp
    return <span className={r.goodUp === undefined ? 'text-[#b06000]' : good ? 'text-[#137333]' : 'text-[#c5221f]'}>{d > 0 ? '+' : '−'}{r.show(Math.abs(d))}</span>
  }
  return (
    <div className="space-y-4">
      <div className="card p-4 text-sm text-slate-300">
        <div className="text-base font-medium text-white">Try an idea, then compare it with where you started</div>
        <p className="mt-1 text-xs text-slate-400">1) Get the workbook to the state you want to keep, for example the current plan, and save it under a name. 2) Change values in the Workbook or TCO tab, such as costs or scores. 3) Save again under a new name. Each column below is recalculated from its own values, using the same formulas.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && save()} placeholder="Name, for example Retire two legacy apps" className="w-72 rounded-lg border border-[#dadce0] px-3 py-1.5 text-sm" />
          <button onClick={save} className="rounded-full bg-[#1a73e8] px-5 py-1.5 text-sm font-medium text-[#fff] hover:bg-[#1765cc]">Save current values as a scenario</button>
        </div>
      </div>
      <div className="card overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead className="label border-b border-white/10"><tr><th className="py-2 text-left">Measure</th><th className="px-3 text-right">Current (live)</th>
            {scen.map(({ s }) => <th key={s.id} className="px-3 text-right normal-case"><div className="text-slate-300">{s.name}</div>
              <div className="mt-1 flex justify-end gap-2 text-[11px] font-normal"><button onClick={() => { setWb(applyValues(wb, s.values)); notify(`Applied "${s.name}" to the workbook.`) }} className="text-[#1a73e8] hover:underline">Apply</button>
                <button onClick={() => { if (window.confirm(`Delete "${s.name}"?`)) persist(list.filter(x => x.id !== s.id)) }} className="text-[#c5221f] hover:underline">Delete</button></div></th>)}</tr></thead>
          <tbody>{rows.map(r => {
            const base = r.get(current)
            return <tr key={r.label} className="border-b border-white/5"><td className="py-1.5 text-slate-400">{r.label}</td><td className="px-3 text-right font-medium">{r.show(base)}</td>
              {scen.map(({ s, m }) => <td key={s.id} className="px-3 text-right"><div>{r.show(r.get(m))}</div><div className="text-[11px]">{delta(r, r.get(m), base)}</div></td>)}</tr>
          })}</tbody>
        </table>
        {!scen.length && <div className="py-6 text-center text-xs text-slate-500">No scenarios yet. Save the current values to start a comparison.</div>}
        <p className="mt-3 text-[11px] text-slate-500">Scenarios are kept in this browser only. Only typed values are saved; formulas are recalculated. The comparison shows differences against the current live values. Review the figures before sharing them.</p>
      </div>
    </div>
  )
}
