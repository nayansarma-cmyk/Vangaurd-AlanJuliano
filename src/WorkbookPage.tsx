import { useEffect, useMemo, useRef, useState } from 'react'
import { importAssets, ImportResult } from './csv'
import { detectMapping } from './tco'
import { Computed, Val, Workbook, addColumn, addRow, addr, colName, computeWorkbook, exportXlsx, openFile, rawText, setCell, sheetTable } from './workbook'

const ROW_H = 28, VIEW_H = 520, COL_W = 130

export interface Feeds { portfolio: ImportResult | null; tcoRows: number; tcoCols: string[]; tcoCandidates: string[] }

/** Picks the sheets that look like a portfolio table and a cost table. */
export function autoFeeds(wb: Workbook): Workbook {
  const comp = computeWorkbook(wb)
  let portfolio = '', best = 0, tco = ''
  for (const s of wb.sheets) {
    const t = sheetTable(comp, s.name, 1)
    const r = importAssets(t)
    if (r.assets.length > best) { best = r.assets.length; portfolio = s.name }
    const m = detectMapping(t)
    if (!tco && t.length > 1 && m.periods.length >= 1 && m.item >= 0) tco = s.name
  }
  if (portfolio && wb.sheets.some(s => s.name === portfolio)) {
    const m = detectMapping(sheetTable(comp, portfolio, 1))
    if (m.periods.length >= 1 && m.item >= 0) tco = portfolio // prefer one sheet that serves both
  }
  return { ...wb, portfolioSheet: portfolio, tcoSheet: tco }
}

const show = (v: Val): string => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : v)

export default function WorkbookPage({ wb, setWb, comp, feeds, notify }: {
  wb: Workbook | null; setWb: (w: Workbook | null) => void; comp: Computed | null; feeds: Feeds; notify: (m: string, err?: boolean) => void
}) {
  const [active, setActive] = useState<string>()
  const [sel, setSel] = useState<[number, number]>([0, 0])
  const [draft, setDraft] = useState('')
  const [scroll, setScroll] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<string[]>([])
  const file = useRef<HTMLInputElement>(null), bar = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null)
  const sheet = wb?.sheets.find(s => s.name === active) ?? wb?.sheets[0]
  const vals = sheet ? comp?.sheets.get(sheet.name) : undefined
  const cell = sheet?.rows[sel[0]]?.[sel[1]]
  useEffect(() => { setDraft(rawText(cell)) }, [sheet?.name, sel[0], sel[1], cell?.f, cell?.v]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const { wb: w, notes: n } = await openFile(f)
      setWb(autoFeeds(w)); setActive(w.sheets[0].name); setSel([0, 0]); setNotes(n)
    } catch (e) { notify(`Could not open the file: ${(e as Error).message}`, true) }
    setBusy(false)
  }
  const commit = () => { if (wb && sheet && draft !== rawText(cell)) setWb(setCell(wb, sheet.name, sel[0], sel[1], draft)) }
  const download = async () => {
    if (!wb || !comp) return
    const blob = await exportXlsx(wb, comp)
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${wb.name || 'workbook'}.xlsx`; a.click(); URL.revokeObjectURL(a.href)
  }

  if (!wb || !sheet) {
    return (
      <div className="card flex flex-col items-center p-10 text-center">
        <div className="text-4xl text-sky-400">▦</div>
        <h2 className="mt-2 text-xl font-medium text-white">Work in Excel, see it everywhere</h2>
        <p className="mt-2 max-w-xl text-sm text-slate-400">Open your Excel workbook (or a CSV). Its formulas are kept and recalculate when you edit a cell here. The Portfolio and TCO tabs read from this sheet, so every edit shows up across the dashboard. You can download it back as .xlsx at any time.</p>
        <button onClick={() => file.current?.click()} disabled={busy} className="mt-5 rounded-full bg-[#1a73e8] px-6 py-2 text-sm font-medium text-[#fff] hover:bg-[#1765cc] disabled:opacity-50">{busy ? 'Opening…' : 'Open Excel or CSV file'}</button>
        <input ref={file} type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={e => { open(e.target.files?.[0]); e.target.value = '' }} />
        <p className="mt-4 max-w-xl text-xs text-slate-500">Everything stays in your browser. Workbooks may contain commercially sensitive figures; check with Finance before sharing the dashboard.</p>
      </div>
    )
  }

  const rows = sheet.rows, nCols = Math.max(1, ...rows.map(r => r.length))
  const start = Math.max(0, Math.floor(scroll / ROW_H) - 5), end = Math.min(rows.length, start + Math.ceil(VIEW_H / ROW_H) + 10)
  const move = (dr: number, dc: number) => setSel(([r, c]) => [Math.min(rows.length - 1, Math.max(0, r + dr)), Math.min(nCols - 1, Math.max(0, c + dc))])
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target === bar.current) return
    const k = e.key
    if (k === 'ArrowDown') { e.preventDefault(); move(1, 0) } else if (k === 'ArrowUp') { e.preventDefault(); move(-1, 0) }
    else if (k === 'ArrowLeft') { e.preventDefault(); move(0, -1) } else if (k === 'ArrowRight' || k === 'Tab') { e.preventDefault(); move(0, 1) }
    else if (k === 'Enter' || k === 'F2') { e.preventDefault(); bar.current?.focus() }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); setWb(setCell(wb, sheet.name, sel[0], sel[1], '')) }
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey) { setDraft(k); bar.current?.focus(); e.preventDefault() }
  }
  const hdr = (name: string) => (name === wb.portfolioSheet ? ' · Portfolio' : '') + (name === wb.tcoSheet ? ' · TCO' : '')
  const headerNames = wb.tcoSheet ? (sheetTable(comp, wb.tcoSheet, wb.headerRow)[0] ?? []) : []
  const selected = wb.tcoPeriodHeaders ?? feeds.tcoCols

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => file.current?.click()} disabled={busy} className="rounded-full bg-[#1a73e8] px-5 py-1.5 text-sm font-medium text-[#fff] hover:bg-[#1765cc]">{busy ? 'Opening…' : 'Open another file'}</button>
        <button onClick={download} className="rounded-full border border-[#dadce0] px-4 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">Download .xlsx</button>
        <button onClick={() => setWb(addRow(wb, sheet.name))} className="rounded-full px-3 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">+ Row</button>
        <button onClick={() => setWb(addColumn(wb, sheet.name))} className="rounded-full px-3 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10">+ Column</button>
        <button onClick={() => { if (window.confirm('Remove this workbook from the app? Download it first if you need it.')) setWb(null) }} className="rounded-full px-3 py-1.5 text-sm text-slate-400 hover:bg-white/5">Close workbook</button>
        <span className="ml-auto text-xs text-slate-500">{wb.name} · {comp?.unsupported ? `${comp.unsupported} formula(s) use functions the engine lacks and keep Excel's last value · ` : ''}{comp?.errors ? `${comp.errors} cell error(s)` : 'no formula errors'}</span>
        <input ref={file} type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={e => { open(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {notes.length > 0 && <div className="rounded-lg bg-[#e8f0fe] p-2 text-xs text-[#1967d2]">{notes.join(' ')}</div>}

      <div className="card grid gap-3 p-3 text-xs sm:grid-cols-4">
        <label className="text-slate-400">Portfolio tabs read from<select value={wb.portfolioSheet} onChange={e => setWb({ ...wb, portfolioSheet: e.target.value })} className="mt-1 block w-full rounded-lg border border-[#dadce0] bg-[#fff] px-2 py-1.5 text-sm text-slate-300"><option value="">(none)</option>{wb.sheets.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
        <label className="text-slate-400">TCO tab reads from<select value={wb.tcoSheet} onChange={e => setWb({ ...wb, tcoSheet: e.target.value, tcoPeriodHeaders: undefined })} className="mt-1 block w-full rounded-lg border border-[#dadce0] bg-[#fff] px-2 py-1.5 text-sm text-slate-300"><option value="">(none)</option>{wb.sheets.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
        <label className="text-slate-400">Header row number<input type="number" min={1} value={wb.headerRow} onChange={e => setWb({ ...wb, headerRow: Math.max(1, Number(e.target.value) || 1) })} className="mt-1 block w-full rounded-lg border border-[#dadce0] px-2 py-1.5 text-sm text-slate-300" /></label>
        <div className="text-slate-400">Live result<div className="mt-1 text-sm text-slate-300">{wb.portfolioSheet ? (feeds.portfolio ? `${feeds.portfolio.assets.length} assets` : '…') : 'portfolio off'} · {wb.tcoSheet ? `${feeds.tcoRows} cost lines` : 'TCO off'}</div></div>
        {feeds.portfolio && feeds.portfolio.errors.length > 0 && wb.portfolioSheet && <div className="rounded-md bg-[#fce8e6] p-2 text-[#c5221f] sm:col-span-4">{feeds.portfolio.errors.slice(0, 3).join(' ')}{feeds.portfolio.errors.length > 3 ? ` …and ${feeds.portfolio.errors.length - 3} more` : ''}</div>}
        {wb.tcoSheet && feeds.tcoCandidates.length > 0 && (
          <div className="sm:col-span-4">
            <div className="mb-1 text-slate-400">TCO cost columns that are added up (untick anything that is already a total or a saving)
              <select value={wb.tcoAxis ?? 'auto'} onChange={e => setWb({ ...wb, tcoAxis: e.target.value === 'auto' ? undefined : (e.target.value as 'time' | 'component') })} className="ml-2 rounded-md border border-[#dadce0] px-1.5 py-0.5"><option value="auto">axis: auto</option><option value="component">cost components</option><option value="time">years / periods</option></select></div>
            <div className="flex flex-wrap gap-1.5">{feeds.tcoCandidates.map(h => {
              const on = selected.includes(h)
              return <label key={h} className={`cursor-pointer rounded-full border px-3 py-1 ${on ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1967d2]' : 'border-[#dadce0] text-slate-400'}`}>
                <input type="checkbox" className="hidden" checked={on} onChange={() => setWb({ ...wb, tcoPeriodHeaders: on ? selected.filter(x => x !== h) : headerNames.filter(x => selected.includes(x) || x === h) })} />{h}</label>
            })}</div>
          </div>)}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#dadce0] bg-[#f8f9fa] px-2 py-1.5">
          <span className="w-14 rounded border border-[#dadce0] bg-[#fff] px-2 py-1 text-center text-xs font-medium text-slate-300">{addr(sel[0], sel[1])}</span>
          <span className="text-sm italic text-slate-500">fx</span>
          <input ref={bar} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={e => { if (e.key === 'Enter') { commit(); move(1, 0); box.current?.focus() } else if (e.key === 'Escape') { setDraft(rawText(cell)); box.current?.focus() } }}
            placeholder="Type a value, or a formula such as =SUM(B2:B9)" className="flex-1 rounded border border-[#dadce0] bg-[#fff] px-2 py-1 font-mono text-sm outline-none focus:border-[#1a73e8]" />
        </div>
        <div ref={box} tabIndex={0} onKeyDown={onKey} onScroll={e => setScroll(e.currentTarget.scrollTop)} className="overflow-auto outline-none" style={{ height: VIEW_H }}>
          <table className="border-collapse text-sm" style={{ tableLayout: 'fixed', width: 44 + nCols * COL_W }}>
            <colgroup><col style={{ width: 44 }} />{Array.from({ length: nCols }, (_, c) => <col key={c} style={{ width: COL_W }} />)}</colgroup>
            <thead className="sticky top-0 z-10"><tr><th className="border border-[#dadce0] bg-[#f1f3f4]" />{Array.from({ length: nCols }, (_, c) => <th key={c} className={`border border-[#dadce0] px-1 py-1 text-xs font-medium ${c === sel[1] ? 'bg-[#d2e3fc] text-[#1967d2]' : 'bg-[#f1f3f4] text-slate-400'}`}>{colName(c)}</th>)}</tr></thead>
            <tbody>
              {start > 0 && <tr style={{ height: start * ROW_H }}><td colSpan={nCols + 1} /></tr>}
              {rows.slice(start, end).map((row, i) => {
                const r = start + i, isHeader = r === wb.headerRow - 1 && (sheet.name === wb.portfolioSheet || sheet.name === wb.tcoSheet)
                return (
                  <tr key={r} style={{ height: ROW_H }}>
                    <td className={`sticky left-0 border border-[#dadce0] text-center text-xs ${r === sel[0] ? 'bg-[#d2e3fc] text-[#1967d2]' : 'bg-[#f1f3f4] text-slate-400'}`}>{r + 1}</td>
                    {Array.from({ length: nCols }, (_, c) => {
                      const cl = row[c], v = vals?.[r]?.[c] ?? null, isSel = r === sel[0] && c === sel[1]
                      const err = typeof v === 'string' && /^#[A-Z/0?!]+/.test(v)
                      return (
                        <td key={c} onClick={() => { setSel([r, c]); box.current?.focus() }} onDoubleClick={() => bar.current?.focus()} title={cl?.f ? `=${cl.f}` : undefined}
                          className={`cursor-cell overflow-hidden text-ellipsis whitespace-nowrap border border-[#e8eaed] px-2 ${isHeader ? 'bg-[#e8f0fe] font-medium' : 'bg-[#fff]'} ${typeof v === 'number' ? 'text-right' : ''} ${err ? 'text-[#c5221f]' : cl?.f ? 'text-[#1967d2]' : ''}`}
                          style={isSel ? { outline: '2px solid #1a73e8', outlineOffset: -2 } : undefined}>{show(v)}</td>)
                    })}
                  </tr>)
              })}
              {end < rows.length && <tr style={{ height: (rows.length - end) * ROW_H }}><td colSpan={nCols + 1} /></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex gap-1 overflow-x-auto border-t border-[#dadce0] bg-[#f8f9fa] px-2 py-1">
          {wb.sheets.map(s => <button key={s.name} onClick={() => { setActive(s.name); setSel([0, 0]); setScroll(0) }} className={`whitespace-nowrap rounded-t px-3 py-1 text-xs ${s.name === sheet.name ? 'bg-[#fff] font-medium text-[#1967d2] shadow-sm' : 'text-slate-400 hover:bg-white/5'}`}>{s.name}{hdr(s.name)}</button>)}
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Blue cells are formulas (hover to read). Click a cell and type, or use the formula bar. Arrow keys move, Enter edits, Delete clears. Edits recalculate every formula and update the Portfolio and TCO tabs immediately.</p>
    </div>
  )
}
