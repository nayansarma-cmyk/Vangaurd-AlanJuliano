import { ImportResult, importAssets } from './csv'
import { RECS, recsFor } from './logic'
import { Mapping, TcoData, buildTco, detectMapping, numericColumns, rowTotal } from './tco'
import { Computed, FilterDef, Val, Workbook, computeWorkbook, regionTable } from './workbook'

// ---------------------------------------------------------------- what the dashboards read from the workbook
export interface Derived {
  portfolio: (ImportResult & { sheetRows: number[]; left: number }) | null // sheetRows[i] = 0-based sheet row of assets[i]; left = 0-based first column of the table
  tco: { data: TcoData; cols: string[]; cands: string[]; mapping: Mapping } | null
  inViewColumn: boolean
  /** Filters (drop-downs in the workbook) that decide which rows are "in view", with their current choice. */
  filters: (FilterDef & { value: string })[]
}

const isIn = (v: string) => !(v === '' || v === '0' || v.toLowerCase() === 'false')

/** Drops rows the workbook marks as out of view (a column called "In view" holding 0/1). Keeps the sheet row of every row that stays. */
function applyInView(table: string[][], top0: number): { table: string[][]; rows: number[]; has: boolean } {
  const c = (table[0] ?? []).findIndex(h => /^in ?view$/i.test(h.trim()))
  const all = table.map((_, i) => top0 + i)
  if (c < 0) return { table, rows: all, has: false }
  const keep = table.map((r, i) => i === 0 || isIn((r[c] ?? '').trim()))
  return { table: table.filter((_, i) => keep[i]), rows: all.filter((_, i) => keep[i]), has: true }
}

export function deriveFeeds(wb: Workbook | null, comp: Computed | null): Derived {
  const out: Derived = { portfolio: null, tco: null, inViewColumn: false, filters: [] }
  if (!wb || !comp) return out
  const text = (f: FilterDef) => { const v = comp.sheets.get(f.sheet)?.[f.row]?.[f.col]; return v === null || v === undefined ? 'All' : String(v) }

  if (wb.portfolio) {
    const t = applyInView(regionTable(comp, wb.portfolio), wb.portfolio.top - 1)
    if (t.has) out.inViewColumn = true
    const res = importAssets(t.table)
    out.portfolio = { ...res, sheetRows: res.rows.map(i => t.rows[i]), left: wb.portfolio.left - 1 }
  }
  if (wb.tco) {
    const full = regionTable(comp, wb.tco)
    if (full.length < 2) out.tco = { data: { rows: [], periods: [], currency: '$' }, cols: [], cands: [], mapping: detectMapping([[]]) }
    else {
      const t = applyInView(full, wb.tco.top - 1)
      if (t.has) out.inViewColumn = true
      const m = detectMapping(full)
      if (wb.tcoPeriodHeaders) m.periods = wb.tcoPeriodHeaders.map(h => full[0].indexOf(h)).filter(i => i >= 0)
      if (wb.tcoAxis) m.axis = wb.tcoAxis
      out.tco = { data: buildTco(t.table, m, { top: wb.tco.top - 1, left: wb.tco.left - 1, rows: t.rows }).data, cols: m.periods.map(i => full[0][i]), cands: numericColumns(full, m).map(i => full[0][i]), mapping: m }
    }
  }
  // Only the filters that actually drive the "In view" column are useful here.
  const reg = wb.portfolio ?? wb.tco
  if (reg && out.inViewColumn) {
    const sheet = wb.sheets.find(s => s.name === reg.sheet)
    const head = comp.sheets.get(reg.sheet)?.[reg.top - 1] ?? []
    const c = head.findIndex(h => /^in ?view$/i.test(String(h ?? '').trim()))
    const f = c >= 0 ? sheet?.rows[reg.top]?.[c]?.f ?? '' : ''
    const drivers = (wb.filters ?? []).filter(x => f.includes(`${x.sheet}!`) || f.includes(`'${x.sheet}'!`))
    out.filters = drivers.map(x => ({ ...x, value: text(x) }))
  }
  return out
}

// ---------------------------------------------------------------- headline numbers (scenarios, "what changed")
export interface Metrics {
  tco: number
  invest: number
  assets: number
  avgValue: number
  recs: Record<string, number>
  recByName: Record<string, string>
  byColumn: Record<string, number>
}
export function metricsOf(d: Derived): Metrics {
  const rows = d.tco?.data.rows ?? [], assets = d.portfolio?.assets ?? []
  const byColumn: Record<string, number> = {}
  rows.forEach(r => Object.entries(r.costs).forEach(([k, v]) => { byColumn[k] = (byColumn[k] ?? 0) + v }))
  const recs = recsFor(assets)
  const count: Record<string, number> = Object.fromEntries(RECS.map(r => [r, 0]))
  const recByName: Record<string, string> = {}
  recs.forEach((r, i) => { count[r]++; recByName[assets[i].name] = r })
  return {
    tco: rows.reduce((s, r) => s + rowTotal(r), 0), invest: assets.reduce((s, a) => s + a.invest, 0), assets: assets.length,
    avgValue: assets.length ? assets.reduce((s, a) => s + a.value, 0) / assets.length : 0, recs: count, recByName, byColumn
  }
}

export function metricsForWorkbook(wb: Workbook): Metrics { return metricsOf(deriveFeeds(wb, computeWorkbook(wb))) }

// ---------------------------------------------------------------- scenarios: the typed values of a workbook, saved under a name
export interface Scenario { id: string; name: string; savedAt: string; values: Record<string, Val[][]> }
const SCEN = 'pdip.scenarios.v1'
export const loadScenarios = (): Scenario[] => { try { return JSON.parse(localStorage.getItem(SCEN) ?? '[]') } catch { return [] } }
export const saveScenarios = (s: Scenario[]): boolean => { try { localStorage.setItem(SCEN, JSON.stringify(s)); return true } catch { return false } }
/** Only typed values are stored. Formula cells are recalculated, so they are left out. */
export const snapshotValues = (wb: Workbook): Scenario['values'] =>
  Object.fromEntries(wb.sheets.map(s => [s.name, s.rows.map(r => r.map(c => (c.f ? null : c.v)))]))
export function applyValues(wb: Workbook, values: Scenario['values']): Workbook {
  return { ...wb, sheets: wb.sheets.map(s => {
    const v = values[s.name]; if (!v) return s
    return { ...s, rows: s.rows.map((row, r) => row.map((cell, c) => (cell.f || v[r]?.[c] === undefined ? cell : { v: v[r][c] }))) }
  }) }
}

// ---------------------------------------------------------------- data checks
export interface Check { level: 'warn' | 'info'; title: string; detail: string }
export function runChecks(wb: Workbook | null, comp: Computed | null, d: Derived): Check[] {
  const out: Check[] = []
  if (!wb || !comp) return out
  if (comp.errors > 0) out.push({ level: 'warn', title: `${comp.errors} cell(s) show a formula error`, detail: 'Find them in the Workbook tab (values starting with #). Anything built on those cells will be wrong or missing.' })
  if (comp.unsupported > 0) out.push({ level: 'warn', title: `${comp.unsupported} formula(s) cannot be recalculated here`, detail: `They keep Excel's last value, so editing their inputs will not change them. Functions: ${comp.functions.join(', ') || 'see the Workbook tab'}.` })
  if (!wb.portfolio) out.push({ level: 'warn', title: 'No table feeds the Portfolio tabs', detail: 'Choose the sheet that lists your applications in the Workbook tab, under "Portfolio tabs read from".' })
  if (!wb.tco) out.push({ level: 'warn', title: 'No table feeds the TCO tab', detail: 'Choose a cost table in the Workbook tab, under "TCO tab reads from".' })
  const t = d.tco
  if (t && t.data.rows.length) {
    const builds = t.cols.filter(c => /build|funded|proposed|capex/i.test(c))
    if (builds.length > 1) out.push({ level: 'warn', title: 'Several build columns are added into the total', detail: `${builds.join(', ')}. If one is a subset or a restatement of another, the total double-counts. Untick the overlap under "TCO tab reads from".` })
    const none = t.data.rows.filter(r => rowTotal(r) === 0)
    if (none.length) out.push({ level: 'warn', title: `${none.length} of ${t.data.rows.length} cost lines have no cost`, detail: `They count as $0 in every total. First few: ${none.slice(0, 4).map(r => r.item).join(', ')}${none.length > 4 ? '…' : ''}.` })
    const neg = t.data.rows.filter(r => Object.values(r.costs).some(v => v < 0))
    if (neg.length) out.push({ level: 'info', title: `${neg.length} cost line(s) contain negative amounts`, detail: 'Check these are credits or savings and not a typing mistake.' })
  }
  const p = d.portfolio
  if (p) {
    const names = new Map<string, number>()
    p.assets.forEach(a => names.set(a.name.toLowerCase(), (names.get(a.name.toLowerCase()) ?? 0) + 1))
    const dup = [...names.entries()].filter(([, n]) => n > 1)
    if (dup.length) out.push({ level: 'warn', title: `${dup.length} application name(s) appear more than once`, detail: dup.slice(0, 4).map(([n]) => n).join(', ') })
    p.warnings.forEach(w => out.push({ level: 'info', title: 'Import note', detail: w }))
    if (p.errors.length) out.push({ level: 'warn', title: `${p.errors.length} row(s) could not be read as applications`, detail: p.errors.slice(0, 3).join(' ') })
  }
  const active = d.filters.filter(f => f.value !== 'All')
  if (active.length) out.push({ level: 'info', title: 'The dashboards show a filtered view', detail: active.map(f => `${f.label}: ${f.value}`).join(' · ') + '. Set the filters back to All to see the whole portfolio.' })
  return out
}

// ---------------------------------------------------------------- saving a copy
/** Lets the user choose where to save (Edge or Chrome); otherwise downloads the file. */
export async function saveBlob(blob: Blob, filename: string): Promise<'saved' | 'downloaded' | 'cancelled'> {
  const picker = (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }> }).showSaveFilePicker
  if (picker) {
    try {
      const h = await picker({ suggestedName: filename, types: [{ description: 'Excel workbook', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }] })
      const w = await h.createWritable(); await w.write(blob); await w.close()
      return 'saved'
    } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href)
  return 'downloaded'
}

export interface Headline { label: string; value: number | string; cell: string; pct?: boolean }
const HEADLINES: [RegExp, string, boolean?][] = [
  [/^(total )?annual run( cost)?(, costed plus estimated)?$/i, 'Annual run cost'],
  [/^of which costed$/i, 'of which costed'],
  [/^of which analyst estimate$/i, 'of which analyst estimate'],
  [/^fy ?2027 build( spend| ask.*)?$/i, 'FY2027 build'],
  [/^(net|identified) annual opportunity.*$/i, 'Net annual opportunity'],
  [/^opportunity as share of fy2027 build$/i, 'Opportunity as share of FY2027 build', true],
  [/^complexity cost exposure$/i, 'Complexity cost exposure'],
  [/^largest external vendor$/i, 'Largest external vendor'],
  [/^components in view$/i, 'Components in view'],
]
/** Reads labelled headline cells (label with its value to the right or below) from the recalculated workbook. */
export function headlineFigures(comp: Computed | null): Headline[] {
  const out = new Map<string, Headline>()
  if (!comp) return []
  const col = (i: number) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s }
  const ok = (x: unknown): x is number | string => (typeof x === 'number' && isFinite(x)) || (typeof x === 'string' && x.trim() !== '' && !/^#/.test(x))
  for (const [sheet, rows] of comp.sheets) rows.forEach((row, r) => row.forEach((x, c) => {
    if (typeof x !== 'string') return
    const h = HEADLINES.find(p => p[0].test(x.trim()))
    if (!h || out.has(h[1])) return
    const right = row[c + 1], below = rows[r + 1]?.[c]
    const textRight = typeof right === 'string' && ok(right) && !HEADLINES.some(p => p[0].test(right.trim()))
    const val = typeof right === 'number' ? right : typeof below === 'number' ? below : textRight ? right : undefined
    if (val === undefined) return
    const at = val === right ? `${col(c + 1)}${r + 1}` : `${col(c)}${r + 2}`
    out.set(h[1], { label: h[1], value: val, cell: `${sheet}!${at}`, pct: h[2] })
  }))
  return [...out.values()]
}
