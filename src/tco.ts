// TCO (total cost of ownership) model: rows of cost items with an amount per column.
// The columns are either time periods (FY25, FY26...) or cost components (run licences, hosting, build...).
export interface TcoRow { item: string; category: string; type: string; costs: Record<string, number>; src?: Record<string, { row: number; col: number }> /* workbook cell behind each amount (0-based), when it can be edited */ }
export type Axis = 'time' | 'component'
export interface TcoData { rows: TcoRow[]; periods: string[]; currency: string; axis?: Axis }

/** Column indexes into the CSV header row. -1 = not used. */
export interface Mapping {
  format: 'wide' | 'long'
  axis: Axis
  item: number; category: number; type: number
  periods: number[]            // wide: the cost columns that make up the total
  periodCol: number; amountCol: number // long: one Period column and one Amount column
  currency: string
}

/** Parses "$1,234.50", "(1,200)", "1 200", "-" and "" into a number. Returns null if it is not numeric. */
export function parseMoney(s: string): number | null {
  const t = s.trim()
  if (t === '' || /^[-–—]$/.test(t)) return 0
  const core = t.replace(/[$€£¥\s]/g, '')
  // strict: only digits, thousands commas, one decimal point, a leading minus or surrounding brackets. "App 1" and "APP-014" are text.
  if (!/^\(?-?[\d,]*\.?\d+\)?$/.test(core)) return null
  const neg = /^\(.*\)$/.test(core) || core.startsWith('-')
  const n = Number(core.replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? (neg ? -n : n) : null
}
const isNumeric = (s: string) => parseMoney(s) !== null && /[0-9]/.test(s)

export function detectMapping(table: string[][]): Mapping {
  const head = table[0] ?? [], body = table.slice(1)
  const numericShare = (c: number) => {
    const vals = body.map(r => (r[c] ?? '').trim()).filter(v => v !== '')
    return vals.length ? vals.filter(isNumeric).length / vals.length : 0
  }
  const textual = (i: number) => numericShare(i) < 0.5
  const findText = (re: RegExp, skip: number[] = []) => head.findIndex((h, i) => !skip.includes(i) && textual(i) && re.test(h.trim()))
  const find = (re: RegExp) => head.findIndex(h => re.test(h.trim()))

  const periodCol = find(/^(period|year|fiscal ?year|fy|month)$/i), amountCol = find(/^(amount|cost|spend|value|total cost)$/i)
  const category = findText(/categor|layer|family|group|class|area|domain|bucket/i)
  const type = findText(/^(cost )?type$|capex|opex|recurring|nature/i, [category])
  let item = findText(/application|component|item|service|product|name/i, [category, type])
  if (item < 0) item = findText(/asset|line|description/i, [category, type])
  if (item < 0) item = head.findIndex((_, i) => i !== category && i !== type && textual(i))
  const longCols = periodCol >= 0 && amountCol >= 0 ? [periodCol, amountCol] : []
  const skip = new Set([item, category, type, ...longCols])

  const isTotal = (h: string) => /total|^sum$|tco|grand|cumulative|annual run/i.test(h)
  const isSaving = (h: string) => /net|avoid|replacement|opportunit|saving|benefit|score|index|complexity|^id$|\bid$/i.test(h)
  const costLike = /run|host|licen|support|build|exit|capex|opex|cost|spend|capital|maintenance|subscription|migration/i
  const candidates = head.map((_, i) => i).filter(i => !skip.has(i) && numericShare(i) >= 0.5)

  // 1) Cost components as columns (run licences, hosting, support, build, exit...). Totals and savings columns are left out.
  let periods = candidates.filter(i => costLike.test(head[i]) && !isTotal(head[i]) && !isSaving(head[i]))
  let axis: Axis = 'component'
  // Rating columns (1-5 scores) can look like costs by name, for example "Internal Support". Drop columns whose values are tiny next to the real cost columns.
  const colMax = (i: number) => Math.max(0, ...body.map(r => Math.abs(parseMoney(r[i] ?? '') ?? 0)))
  const biggest = Math.max(0, ...periods.map(colMax))
  if (biggest >= 1000) periods = periods.filter(i => colMax(i) > 10)
  if (periods.length < 3) {
    // 2) Time periods as columns (FY25, 2026, Year 1...)
    const yearHead = /^(fy|cy|y|yr|year|q)?\s*[-_ ]?((19|20)?\d{2}|\d{1,2})([-/ ]((19|20)?\d{2}))?$/i
    periods = candidates.filter(i => !isTotal(head[i]) && yearHead.test(head[i].trim()))
    axis = 'time'
    if (!periods.length) periods = candidates.filter(i => !isTotal(head[i]) && !isSaving(head[i]) && numericShare(i) >= 0.8)
  }
  const long = longCols.length === 2 && periods.length < 2
  const sample = body.flatMap(r => periods.map(p => r[p] ?? '')).join(' ')
  const currency = sample.match(/[$€£¥]/)?.[0] ?? '$'
  return { format: long ? 'long' : 'wide', axis: long ? 'time' : axis, item, category, type, periods, periodCol, amountCol, currency }
}

/** origin = where the table's header sits in the sheet (0-based), so each amount can be traced back to its workbook cell. */
export function buildTco(table: string[][], m: Mapping, origin?: { top: number; left: number; rows?: number[] }): { data: TcoData; warnings: string[] } {
  const body = table.slice(1), head = table[0] ?? []
  const warnings: string[] = []
  const cell = (r: string[], c: number) => (c >= 0 ? (r[c] ?? '').trim() : '')
  const isTotalRow = (name: string) => /^(grand\s+)?(total|subtotal|sum)\b/i.test(name)
  const rows = new Map<string, TcoRow>()
  const periodSet: string[] = []
  const addPeriod = (p: string) => { if (!periodSet.includes(p)) periodSet.push(p) }
  let bad = 0, skippedTotals = 0
  body.forEach((r, i) => {
    const item = cell(r, m.item) || `Row ${i + 2}`
    if (isTotalRow(item)) { skippedTotals++; return }
    const category = cell(r, m.category) || 'Uncategorised', type = cell(r, m.type)
    const key = [item, category, type].join('|')
    const existing = rows.get(key)
    const row = existing ?? { item, category, type, costs: {} }
    if (existing) row.src = undefined // lines that were merged from several rows cannot be edited in one place
    const put = (period: string, raw: string) => {
      const v = parseMoney(raw)
      if (v === null) { bad++; return }
      addPeriod(period)
      row.costs[period] = (row.costs[period] ?? 0) + v
    }
    if (m.format === 'wide') {
      const seen = new Map<string, number>()
      if (!existing && origin) row.src = {}
      m.periods.forEach(c => {
        let p = head[c]?.trim() || `Column ${c + 1}`
        const n = (seen.get(p) ?? 0) + 1; seen.set(p, n); if (n > 1) p = `${p} (${n})`
        put(p, r[c] ?? '')
        if (row.src && origin) row.src[p] = { row: origin.rows ? origin.rows[i + 1] : origin.top + 1 + i, col: origin.left + c }
      })
    } else put(cell(r, m.periodCol) || 'Total', cell(r, m.amountCol))
    rows.set(key, row)
  })
  if (bad) warnings.push(`${bad} cell(s) were not numeric and were ignored.`)
  if (skippedTotals) warnings.push(`${skippedTotals} total/subtotal row(s) were skipped so costs are not double-counted.`)
  if (m.format === 'wide' && !m.periods.length) warnings.push('No cost columns are selected, so every cost will be 0.')
  if (m.format === 'wide' && m.axis === 'component' && m.periods.length > 1) warnings.push('Cost columns are added together to form the total. Tick only columns that are not already a sum or a saving of other columns.')
  const periods = m.format === 'long' ? [...periodSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : periodSet
  return { data: { rows: [...rows.values()], periods, currency: m.currency || '$', axis: m.axis }, warnings }
}

export const rowTotal = (r: TcoRow) => Object.values(r.costs).reduce((a, b) => a + b, 0)

/** Compact money: $1.2M, $845K, $120. Full value is shown in tooltips. */
export function fmt(n: number, cur = '$', full = false): string {
  const a = Math.abs(n), s = n < 0 ? '-' : ''
  if (full || a < 1000) return `${s}${cur}${Math.round(a).toLocaleString()}`
  const [d, u] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : [1e3, 'K']
  const v = a / d * (1 + 1e-12) // nudge so 4.265M rounds up to 4.27M like Excel
  const t = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)
  return `${s}${cur}${t.includes('.') ? t.replace(/\.?0+$/, '') : t}${u}` // only trim zeros after a decimal point: 150K must stay 150K
}

/** Indexes of columns that hold numbers (candidates for the cost columns), excluding the item/category/type columns. */
export function numericColumns(table: string[][], m: Mapping): number[] {
  const head = table[0] ?? [], body = table.slice(1)
  return head.map((_, i) => i).filter(i => {
    if ([m.item, m.category, m.type].includes(i)) return false
    const vals = body.map(r => (r[i] ?? '').trim()).filter(v => v !== '')
    return vals.length > 0 && vals.filter(isNumeric).length / vals.length >= 0.5
  })
}
