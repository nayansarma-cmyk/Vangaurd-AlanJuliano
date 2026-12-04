import FormulaParser from 'fast-formula-parser'
import { parseCSV } from './csv'
import { extraFunctions, extraFunctionsNeedContext } from './extraFunctions'

// A small spreadsheet model: sheets of cells, each cell either a value or a formula (with the value Excel last calculated).
export type Val = string | number | boolean | null
export interface Cell { v: Val; f?: string }
export interface Sheet { name: string; rows: Cell[][] }
/** An Excel table (ListObject) and a named range, kept so formulas such as Table[@Column] and Rate can be calculated. */
export interface TableDef { name: string; sheet: string; top: number; left: number; bottom: number; headerRow: boolean; totalsRow: boolean; cols: string[] }
export interface NameDef { name: string; ref: string }
/** A drop-down cell in the workbook whose list starts with "All" (for example the filters on a Dashboard sheet). Row and col are 0-based. */
export interface FilterDef { label: string; sheet: string; row: number; col: number; options: string[] }
/** A table inside a sheet. Row and column numbers are 1-based, like Excel. bottom 0 = until the first blank row. */
export interface Region { sheet: string; top: number; left: number; bottom: number }
export interface Workbook {
  name: string
  sheets: Sheet[]
  tables?: TableDef[]
  names?: NameDef[]
  filters?: FilterDef[]
  portfolio: Region | null        // table that feeds the Portfolio tabs
  tco: Region | null              // table that feeds the TCO tab
  tcoPeriodHeaders?: string[]     // optional override: cost columns (by header name) that make up the TCO total
  tcoAxis?: 'time' | 'component'
}
export interface Computed { sheets: Map<string, Val[][]>; errors: number; unsupported: number; problems: { sheet: string; cell: string; why: string }[]; functions: string[] }

const STORE = 'pdip.workbook.v1'
const MAX_ROWS = 5000, MAX_COLS = 200

export function loadWorkbook(): Workbook | null {
  try {
    const s = localStorage.getItem(STORE)
    if (!s) return null
    const w = JSON.parse(s)
    // workbooks saved by an earlier version used one header row per sheet
    if (w.portfolio === undefined) {
      w.portfolio = w.portfolioSheet ? { sheet: w.portfolioSheet, top: w.headerRow ?? 1, left: 1, bottom: 0 } : null
      w.tco = w.tcoSheet ? { sheet: w.tcoSheet, top: w.headerRow ?? 1, left: 1, bottom: 0 } : null
    }
    return w
  } catch { return null }
}
/** Returns false when the browser refuses to store it (for example the file is too large). */
export function saveWorkbook(wb: Workbook | null): boolean {
  try { if (wb) localStorage.setItem(STORE, JSON.stringify(wb)); else localStorage.removeItem(STORE); return true } catch { return false }
}

export const colName = (c: number): string => { let s = '', n = c + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s }
export const addr = (r: number, c: number) => `${colName(c)}${r + 1}`

/** Loads the Excel library. If this tab is running an old build whose file no longer exists on the server, reload once to get the new build. */
async function loadExcelJS() {
  try { return (await import('exceljs')).default }
  catch (e) {
    if (!sessionStorage.getItem('pdip.reloaded')) { sessionStorage.setItem('pdip.reloaded', '1'); location.reload(); return new Promise<never>(() => {}) }
    throw new Error('The app was updated while this tab was open. Please hard-refresh the page (Ctrl+Shift+R) and try again.')
  }
}

// ---------------------------------------------------------------- calculation
const colIndexOf = (letters: string) => letters.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)
const quoteSheet = (n: string) => (/^[A-Za-z0-9_]+$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`)
const cellRef = (r1: number, c1: number) => `${colName(c1 - 1)}${r1}`

/** Rewrites Excel table references (Inventory[@Cost], [@[Run licenses]], Inventory[Cost]) into ordinary cell references. */
export function translateStructured(f: string, sheet: string, row0: number, col0: number, tables: TableDef[]): string {
  if (!f.includes('[') || !tables.length) return f
  const re = /([A-Za-z_][\w.]*)?\[((?:[^\[\]]|\[[^\[\]]*\])*)\]/g
  return f.replace(re, (whole, tname: string | undefined, inner: string) => {
    if (/^\d+$/.test(inner.trim())) return whole // external workbook index such as [1]Sheet!A1
    const here = tables.find(t => t.sheet === sheet && row0 + 1 >= t.top && row0 + 1 <= t.bottom && col0 + 1 >= t.left && col0 + 1 < t.left + t.cols.length)
    const t = tname ? tables.find(x => x.name.toLowerCase() === tname.toLowerCase()) : here
    if (!t) return whole
    let content = inner.trim(), thisRow = false
    if (content.startsWith('@')) { thisRow = true; content = content.slice(1).trim() }
    const toks = content === '' ? [] : content.split(/,(?![^\[]*\])/).map(x => x.trim())
    const specs = new Set<string>(), names: string[] = []
    for (const tok of (thisRow && content && !content.includes(',') ? [content] : toks)) {
      const clean = tok.replace(/^\[|\]$/g, '').replace(/'([\[\]#'])/g, '$1')
      if (/^#/.test(clean)) specs.add(clean.toLowerCase()); else if (clean) names.push(clean)
    }
    if (specs.has('#this row')) thisRow = true
    const lookup = (n: string) => t.cols.findIndex(c => c.toLowerCase() === n.toLowerCase())
    let c1 = 0, c2 = t.cols.length - 1
    if (names.length) {
      const range = names[0].split(/\]\s*:\s*\[/)
      const i1 = lookup(range[0]), i2 = range.length > 1 ? lookup(range[1]) : i1
      if (i1 < 0 || i2 < 0) return whole
      c1 = Math.min(i1, i2); c2 = Math.max(i1, i2)
    }
    const dataTop = t.top + (t.headerRow ? 1 : 0), dataBottom = t.bottom - (t.totalsRow ? 1 : 0)
    let r1 = dataTop, r2 = dataBottom
    if (thisRow) { r1 = r2 = row0 + 1 }
    else if (specs.has('#headers')) { r1 = r2 = t.top }
    else if (specs.has('#totals')) { r1 = r2 = t.bottom }
    else if (specs.has('#all')) { r1 = t.top; r2 = t.bottom }
    const L = t.left + c1, R = t.left + c2
    const q = quoteSheet(t.sheet) + '!'
    return r1 === r2 && L === R ? `${q}${cellRef(r1, L)}` : `${q}${cellRef(r1, L)}:${cellRef(r2, R)}`
  })
}

/** Evaluates every formula. Formulas the engine cannot calculate keep the value Excel cached, and are reported. */
export function computeWorkbook(wb: Workbook): Computed {
  const byName = new Map(wb.sheets.map(s => [s.name, s]))
  const tables = wb.tables ?? []
  const names = new Map((wb.names ?? []).map(n => [n.name.toLowerCase(), n.ref]))
  const done = new Map<string, Val>(), busy = new Set<string>(), translated = new Map<string, string>()
  const idle: { parse: (f: string, pos: { sheet: string; row: number; col: number }) => unknown }[] = []
  const problems: Computed['problems'] = [], fns = new Set<string>()
  let errors = 0, unsupported = 0
  const key = (sh: string, r: number, c: number) => `${sh}\u0001${r}\u0001${c}`
  const evalCell = (sh: string, r: number, c: number): Val => {
    const k = key(sh, r, c)
    if (done.has(k)) return done.get(k)!
    const cell = byName.get(sh)?.rows[r]?.[c]
    if (!cell) return null
    if (!cell.f) { done.set(k, cell.v); return cell.v }
    if (busy.has(k)) { errors++; return '#CYCLE!' } // circular reference
    busy.add(k)
    let out: Val
    try {
      let f = translated.get(k)
      if (f === undefined) { f = translateStructured(cell.f, sh, r, c, tables).replace(/(^|[(,=+*\/&<>^-])\s*--(?=[A-Za-z(\[$'])/g, '$11*'); translated.set(k, f) } // --x turns TRUE/FALSE into 1/0, which this engine does not do by itself
      const pos = { sheet: sh, row: r + 1, col: c + 1 }
      // The engine is not re-entrant and a formula can depend on other formulas, so each nested calculation checks out its own parser.
      const p = idle.pop() ?? makeParser()
      let res: unknown
      try { res = p.parse(f, pos) } finally { idle.push(p) }
      if (res && typeof res === 'object' && 'error' in res) { out = String((res as { error: unknown }).error); errors++ }
      else if (Array.isArray(res)) out = ((res as Val[][])[0]?.[0] ?? null) as Val
      else out = (res ?? null) as Val
    } catch (e) {
      unsupported++
      const msg = String((e as Error).message ?? e)
      const fn = msg.match(/Function (\S+) is not implemented/)
      if (fn) fns.add(fn[1])
      if (problems.length < 100) problems.push({ sheet: sh, cell: addr(r, c), why: fn ? `uses ${fn[1]}` : msg.slice(0, 80) })
      out = cell.v // keep the value Excel cached
    }
    busy.delete(k)
    done.set(k, out)
    return out
  }
  const parseRef = (ref: string, fallback: string) => {
    const m = ref.match(/^(?:'((?:[^']|'')+)'|([^!']+))!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/)
    if (!m) return undefined
    const sheet = (m[1] ?? m[2] ?? fallback).replace(/''/g, "'")
    const from = { row: Number(m[4]), col: colIndexOf(m[3]) }
    return m[5] ? { sheet, from, to: { row: Number(m[6]), col: colIndexOf(m[5]) } } : { sheet, ...from }
  }
  const makeParser = () => new FormulaParser({
    functions: extraFunctions,
    functionsNeedContext: extraFunctionsNeedContext,
    onCell: ({ sheet, row, col }: { sheet: string; row: number; col: number }) => evalCell(sheet, row - 1, col - 1),
    onRange: ({ sheet, from, to }: { sheet: string; from: { row: number; col: number }; to: { row: number; col: number } }) => {
      const out: Val[][] = []
      for (let r = from.row; r <= to.row; r++) { const line: Val[] = []; for (let c = from.col; c <= to.col; c++) line.push(evalCell(sheet, r - 1, c - 1)); out.push(line) }
      return out
    },
    onVariable: (name: string, sheet: string) => { const ref = names.get(String(name).toLowerCase()); return ref ? parseRef(ref, sheet) : null }
  })
  const sheets = new Map<string, Val[][]>()
  wb.sheets.forEach(s => sheets.set(s.name, s.rows.map((row, r) => row.map((_, c) => evalCell(s.name, r, c)))))
  return { sheets, errors, unsupported, problems, functions: [...fns] }
}

const isBlank = (v: Val | undefined) => v === null || v === undefined || v === ''
const asText = (v: Val | undefined): string => (isBlank(v) ? '' : typeof v === 'number' ? String(Math.round(v * 1e9) / 1e9) : String(v))

/** The computed values of a table as text: header row first. Stops at the first blank row unless a last row is set. */
export function regionTable(comp: Computed | null, reg: Region | null): string[][] {
  const vals = comp?.sheets.get(reg?.sheet ?? '')
  if (!reg || !vals) return []
  const top = Math.max(0, reg.top - 1), left = Math.max(0, reg.left - 1)
  const head = vals[top] ?? []
  let right = head.length
  while (right > left && isBlank(head[right - 1])) right--
  if (right <= left) return []
  let end = reg.bottom > 0 ? Math.min(vals.length, reg.bottom) : top + 1
  if (reg.bottom <= 0) while (end < vals.length && vals[end].slice(left, right).some(v => !isBlank(v))) end++
  return vals.slice(top, end).map(r => r.slice(left, right).map(asText))
}

/** Every table on a sheet: runs of non-blank rows separated by blank rows, each starting at its real header row and first column. */
export function findTables(vals: Val[][] | undefined): Region[] {
  if (!vals) return []
  const out: Region[] = []
  let r = 0
  const filled = (row: Val[]) => row.filter(v => !isBlank(v)).length
  while (r < vals.length) {
    if (filled(vals[r]) === 0) { r++; continue }
    let end = r
    while (end + 1 < vals.length && filled(vals[end + 1]) > 0) end++
    let h = r
    while (h < end && filled(vals[h]) < 3) h++ // skip title lines above the header
    if (end - h >= 1 && filled(vals[h]) >= 2) {
      const left = vals[h].findIndex(v => !isBlank(v))
      out.push({ sheet: '', top: h + 1, left: left + 1, bottom: end + 1 })
    }
    r = end + 1
  }
  return out
}

// ---------------------------------------------------------------- editing
/** Turns what the user typed into a cell: "=A1+B1" is a formula, anything else a number, TRUE/FALSE or text. */
export function parseInput(text: string, prev?: Cell): Cell {
  const t = text.trim()
  if (t.startsWith('=') && t.length > 1) return { v: prev?.v ?? null, f: t.slice(1) }
  if (t === '') return { v: null }
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(t)) return { v: Number(t) }
  if (/^(true|false)$/i.test(t)) return { v: t.toLowerCase() === 'true' }
  return { v: text }
}
export const rawText = (c?: Cell): string => (!c ? '' : c.f ? `=${c.f}` : c.v === null || c.v === undefined ? '' : String(c.v))

export function setCell(wb: Workbook, sheet: string, r: number, c: number, text: string): Workbook {
  return {
    ...wb,
    sheets: wb.sheets.map(s => {
      if (s.name !== sheet) return s
      const rows = s.rows.map(x => x.slice())
      while (rows.length <= r) rows.push([])
      const width = Math.max(...rows.map(x => x.length), c + 1)
      rows.forEach(x => { while (x.length < width) x.push({ v: null }) })
      rows[r][c] = parseInput(text, rows[r][c])
      return { ...s, rows }
    })
  }
}
export const addRow = (wb: Workbook, sheet: string): Workbook => ({ ...wb, sheets: wb.sheets.map(s => s.name !== sheet ? s : { ...s, rows: [...s.rows, Array.from({ length: s.rows[0]?.length ?? 1 }, () => ({ v: null }))] }) })
export const addColumn = (wb: Workbook, sheet: string): Workbook => ({ ...wb, sheets: wb.sheets.map(s => s.name !== sheet ? s : { ...s, rows: s.rows.map(r => [...r, { v: null }]) }) })

// ---------------------------------------------------------------- Excel / CSV in and out
const ensureRect = (rows: Cell[][]): Cell[][] => {
  const w = Math.max(1, ...rows.map(r => r.length))
  return rows.map(r => { const o = r.slice(); while (o.length < w) o.push({ v: null }); return o })
}

export async function openFile(file: File): Promise<{ wb: Workbook; notes: string[] }> {
  const notes: string[] = []
  const base = file.name.replace(/\.[^.]+$/, '')
  if (/\.csv$|\.txt$/i.test(file.name)) {
    const table = parseCSV(await file.text())
    const rows = table.map(r => r.map((t): Cell => (/^-?\d+(\.\d+)?$/.test(t.trim()) ? { v: Number(t) } : { v: t === '' ? null : t })))
    notes.push('CSV files cannot carry formulas. Type formulas in the grid, or open an .xlsx file to keep your own.')
    return { wb: { name: base, sheets: [{ name: base.slice(0, 31) || 'Sheet1', rows: ensureRect(rows) }], portfolio: null, tco: null }, notes }
  }
  const ExcelJS = (await loadExcelJS())
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const sheets: Sheet[] = []
  const tables: TableDef[] = []
  const filters: FilterDef[] = []
  book.eachSheet(ws => {
    const dv = (ws as unknown as { dataValidations?: { model?: Record<string, { type?: string; formulae?: string[] }> } }).dataValidations?.model ?? {}
    for (const [addrKey, v] of Object.entries(dv)) {
      const m = addrKey.match(/^([A-Z]+)(\d+)$/), f = v?.formulae?.[0]
      if (!m || v.type !== 'list' || !f || !/^"/.test(f)) continue
      const options = f.replace(/^"|"$/g, '').split(',').map(x => x.trim())
      if (options[0] !== 'All') continue
      const row = Number(m[2]) - 1, col = colIndexOf(m[1]) - 1
      const left = ws.getCell(row + 1, Math.max(1, col)).value
      filters.push({ label: col > 0 && typeof left === 'string' ? left : `Filter ${filters.length + 1}`, sheet: ws.name, row, col, options })
    }
    for (const t of ws.getTables()) {
      const m = ((Array.isArray(t) ? t[0] : t) as unknown as { model: unknown }).model as { name: string; tableRef: string; headerRow?: boolean; totalsRow?: boolean; columns: { name: string }[] }
      const mm = m.tableRef.match(/^\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/)
      if (!mm) continue
      const top = Number(mm[2]), left = colIndexOf(mm[1])
      const bottom = mm[4] ? Number(mm[4]) : top + 1 + (m.totalsRow ? 1 : 0)
      tables.push({ name: m.name, sheet: ws.name, top, left, bottom, headerRow: m.headerRow !== false, totalsRow: !!m.totalsRow, cols: m.columns.map(c => String(c.name)) })
    }
    const nr = Math.min(ws.rowCount, MAX_ROWS), nc = Math.min(ws.columnCount, MAX_COLS)
    if (ws.rowCount > MAX_ROWS || ws.columnCount > MAX_COLS) notes.push(`Sheet "${ws.name}" was cut to ${MAX_ROWS} rows and ${MAX_COLS} columns.`)
    const rows: Cell[][] = []
    for (let r = 1; r <= nr; r++) {
      const row: Cell[] = []
      for (let c = 1; c <= nc; c++) {
        const cell = ws.getCell(r, c)
        const raw = cell.value as unknown
        if (raw === null || raw === undefined) { row.push({ v: null }); continue }
        if (cell.type === ExcelJS.ValueType.Formula || (typeof raw === 'object' && raw !== null && ('formula' in raw || 'sharedFormula' in raw))) {
          const res = (raw as { result?: unknown }).result
          const f = cell.formula
          const v = res instanceof Date ? res.toISOString().slice(0, 10) : typeof res === 'object' && res !== null ? String((res as { error?: string }).error ?? '') : ((res ?? null) as Val)
          row.push(f ? { v, f } : { v })
        } else if (raw instanceof Date) row.push({ v: raw.toISOString().slice(0, 10) })
        else if (typeof raw === 'object') {
          const o = raw as { richText?: { text: string }[]; text?: string; error?: string }
          row.push({ v: o.richText ? o.richText.map(t => t.text).join('') : (o.text ?? o.error ?? String(cell.text ?? '')) })
        } else row.push({ v: raw as Val })
      }
      rows.push(row)
    }
    sheets.push({ name: ws.name, rows: ensureRect(rows) })
  })
  if (!sheets.length) throw new Error('The workbook has no sheets.')
  const names: NameDef[] = ((book.definedNames as unknown as { model: { name: string; ranges: string[] }[] }).model ?? []).filter(n => n.ranges?.[0]).map(n => ({ name: n.name, ref: n.ranges[0] }))
  const formulas = sheets.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.filter(c => c.f).length, 0), 0)
  const hiddenNames = new Set<string>()
  book.eachSheet(ws => { if (ws.state !== 'visible') hiddenNames.add(ws.name) })
  notes.push(`Loaded ${sheets.length} sheet(s): ` + sheets.map(s => `${s.name}${hiddenNames.has(s.name) ? ' (hidden)' : ''} ${s.rows.length}×${s.rows[0]?.length ?? 0}`).join(', ') + '.')
  notes.push(formulas ? `${formulas} formula(s) were found and kept.` : 'No formulas found in this workbook.')
  if (tables.length) notes.push(`${tables.length} Excel table(s) found: ${tables.map(t => t.name).join(', ')}.`)
  notes.push('Cell formatting, charts and pivot tables are not carried over; values and formulas are.')
  return { wb: { name: base, sheets, tables, names, filters, portfolio: null, tco: null }, notes }
}

/** Writes the workbook back to .xlsx with formulas intact (and the latest calculated values cached). */
export async function exportXlsx(wb: Workbook, comp: Computed): Promise<Blob> {
  const ExcelJS = (await loadExcelJS())
  const book = new ExcelJS.Workbook()
  wb.sheets.forEach(s => {
    const ws = book.addWorksheet(s.name)
    const vals = comp.sheets.get(s.name)
    s.rows.forEach((row, r) => row.forEach((cell, c) => {
      const target = ws.getCell(r + 1, c + 1)
      if (cell.f) target.value = { formula: cell.f, result: (vals?.[r]?.[c] ?? undefined) as never }
      else if (cell.v !== null && cell.v !== '') target.value = cell.v as never
    }))
  })
  const buf = await book.xlsx.writeBuffer()
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
