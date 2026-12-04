import { FormulaError } from 'fast-formula-parser'
import { Infix } from 'fast-formula-parser/formulas/operators'

// Excel compares an empty cell equal to both 0 and "", and compares text without regard to case. The engine does neither.
const baseCompare = Infix.compareOp, baseMath = Infix.mathOp
const blankSide = (v: unknown, other: unknown) => (v === null || v === undefined ? (typeof other === 'string' ? '' : typeof other === 'boolean' ? false : 0) : v)
const lower = (x: unknown) => (typeof x === 'string' ? x.toLowerCase() : x)
/** Applies an operator to single values, or element by element when either side is a range (as Excel does inside SUMPRODUCT and array formulas). */
function elementwise(v1: unknown, v2: unknown, a1: boolean | undefined, a2: boolean | undefined, one: (x: unknown, y: unknown) => unknown): unknown {
  // the engine does not flag a range reference as an array, so look at the value itself
  a1 = Array.isArray(v1); a2 = Array.isArray(v2)
  if (!a1 && !a2) return one(v1, v2)
  const g1 = a1 ? (v1 as unknown[][]) : [[v1]], g2 = a2 ? (v2 as unknown[][]) : [[v2]]
  const rows = Math.max(g1.length, g2.length), cols = Math.max(g1[0]?.length ?? 1, g2[0]?.length ?? 1)
  const at = (g: unknown[][], r: number, c: number) => g[g.length === 1 ? 0 : r]?.[(g[0]?.length ?? 1) === 1 ? 0 : c]
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => one(at(g1, r, c), at(g2, r, c))))
}
Infix.compareOp = (v1: unknown, op: string, v2: unknown, a1?: boolean, a2?: boolean) =>
  elementwise(v1, v2, a1, a2, (x, y) => baseCompare(lower(blankSide(x, y)), op, lower(blankSide(y, x)), false, false))
Infix.mathOp = (v1: unknown, op: string, v2: unknown, a1?: boolean, a2?: boolean) =>
  elementwise(v1, v2, a1, a2, (x, y) => baseMath(typeof x === 'boolean' ? Number(x) : x, op, typeof y === 'boolean' ? Number(y) : y, false, false))

type Arg = { value: unknown; isArray?: boolean } | null | undefined
const val = (a: Arg): unknown => (a && typeof a === 'object' && 'value' in a ? a.value : a)
const flat = (a: Arg): unknown[] => { const v = val(a); return Array.isArray(v) ? (v as unknown[][]).flat() : [v] }
const grid = (a: Arg): unknown[][] => { const v = val(a); return Array.isArray(v) ? (v as unknown[][]) : [[v]] }
const isNum = (x: unknown): x is number => typeof x === 'number' && !Number.isNaN(x)
const blank = (x: unknown) => x === null || x === undefined || x === ''
const num = (a: Arg): number => { const v = val(a); const n = typeof v === 'number' ? v : Number(v); if (Number.isNaN(n)) throw new FormulaError('#VALUE!'); return n }
const fail = (code: string): never => { throw new FormulaError(code) }

const numbers = (args: Arg[]) => {
  const out: number[] = []
  for (const a of args) {
    const v = val(a)
    if (Array.isArray(v)) for (const x of (v as unknown[][]).flat()) { if (isNum(x)) out.push(x) }
    else if (isNum(v)) out.push(v)
    else if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) out.push(Number(v))
  }
  return out
}

const wild = (pattern: string) => new RegExp('^' + pattern.replace(/[.+^${}()|\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/~\?/g, '\u0002').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\u0001/g, '\\*').replace(/\u0002/g, '\\?') + '$', 'i')

/** Excel criteria such as ">5", "<>x", "=A", "abc*" or a plain value. */
export function matcher(criteria: unknown): (x: unknown) => boolean {
  if (typeof criteria === 'number' || typeof criteria === 'boolean') return x => (typeof x === typeof criteria ? x === criteria : String(x).toLowerCase() === String(criteria).toLowerCase())
  const text = blank(criteria) ? '' : String(criteria)
  const m = text.match(/^(>=|<=|<>|>|<|=)(.*)$/)
  const op = m ? m[1] : '='
  const rhs = m ? m[2] : text
  const n = rhs.trim() === '' ? NaN : Number(rhs)
  if (!Number.isNaN(n)) {
    return x => {
      const xv = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN
      if (Number.isNaN(xv)) return op === '<>'
      return op === '=' ? xv === n : op === '<>' ? xv !== n : op === '>' ? xv > n : op === '<' ? xv < n : op === '>=' ? xv >= n : xv <= n
    }
  }
  if (op === '=' || op === '<>') {
    if (rhs === '') return x => (op === '=' ? blank(x) : !blank(x))
    const re = wild(rhs)
    return x => (op === '=' ? re.test(String(x ?? '')) : !re.test(String(x ?? '')))
  }
  const l = rhs.toLowerCase()
  return x => { const s = String(x ?? '').toLowerCase(); return op === '>' ? s > l : op === '<' ? s < l : op === '>=' ? s >= l : s <= l }
}

/** Indexes of the cells that satisfy every (range, criteria) pair. */
function matches(pairs: Arg[]): number[] {
  if (pairs.length < 2 || pairs.length % 2) fail('#VALUE!')
  const first = flat(pairs[0]).length
  let keep: number[] = Array.from({ length: first }, (_, i) => i)
  for (let p = 0; p < pairs.length; p += 2) {
    const cells = flat(pairs[p])
    if (cells.length !== first) fail('#VALUE!')
    const test = matcher(val(pairs[p + 1]))
    keep = keep.filter(i => test(cells[i]))
  }
  return keep
}

const lookupKey = (x: unknown) => (typeof x === 'string' ? x.toLowerCase() : x)

const mapArg = (a: Arg, fn: (x: unknown) => unknown): unknown => { const v = val(a); return Array.isArray(v) ? (v as unknown[][]).map(r => r.map(fn)) : fn(v) }
const asNum = (x: unknown) => (typeof x === 'number' ? x : typeof x === 'boolean' ? Number(x) : 0)

export const extraFunctions: Record<string, (...a: Arg[]) => unknown> = {
  // Excel rounds on the 15 significant digits it displays, so 57.49999999999999 (floating-point noise) rounds like 57.5.
  ROUND: (x, d) => { const n = num(x), f = 10 ** (d === undefined ? 0 : num(d)); return Math.sign(n) * Math.round(Number((Math.abs(n) * f).toPrecision(15))) / f },
  ROUNDUP: (x, d) => { const n = num(x), f = 10 ** (d === undefined ? 0 : num(d)); return Math.sign(n) * Math.ceil(Number((Math.abs(n) * f).toPrecision(15))) / f },
  ROUNDDOWN: (x, d) => { const n = num(x), f = 10 ** (d === undefined ? 0 : num(d)); return Math.sign(n) * Math.floor(Number((Math.abs(n) * f).toPrecision(15))) / f },
  ISNUMBER: a => mapArg(a, x => typeof x === 'number'),
  ISTEXT: a => mapArg(a, x => typeof x === 'string' && x !== ''),
  ISBLANK: a => mapArg(a, x => x === null || x === undefined || x === ''),
  NOT: a => mapArg(a, x => !x),
  SUMPRODUCT: (...arrs) => {
    const grids = arrs.map(grid)
    const n = grids[0].length, m = grids[0][0]?.length ?? 0
    if (grids.some(g => g.length !== n || (g[0]?.length ?? 0) !== m)) return fail('#VALUE!')
    let sum = 0
    for (let r = 0; r < n; r++) for (let c = 0; c < m; c++) sum += grids.reduce((p, g) => p * (typeof g[r][c] === 'number' ? (g[r][c] as number) : arrs.length === 1 || typeof g[r][c] === 'boolean' ? asNum(g[r][c]) : 0), 1)
    return sum
  },
  MAX: (...a) => { const n = numbers(a); return n.length ? Math.max(...n) : 0 },
  MIN: (...a) => { const n = numbers(a); return n.length ? Math.min(...n) : 0 },
  MAXA: (...a) => { const n = numbers(a); return n.length ? Math.max(...n) : 0 },
  MINA: (...a) => { const n = numbers(a); return n.length ? Math.min(...n) : 0 },
  MEDIAN: (...a) => { const n = numbers(a).sort((x, y) => x - y); if (!n.length) return fail('#NUM!'); const h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2 },
  LARGE: (r, k) => { const n = numbers([r]).sort((x, y) => y - x); const i = num(k); if (i < 1 || i > n.length) return fail('#NUM!'); return n[i - 1] },
  SMALL: (r, k) => { const n = numbers([r]).sort((x, y) => x - y); const i = num(k); if (i < 1 || i > n.length) return fail('#NUM!'); return n[i - 1] },
  COUNTA: (...a) => a.reduce((s, x) => s + flat(x).filter(v => !blank(v)).length, 0),
  COUNTBLANK: (...a) => a.reduce((s, x) => s + flat(x).filter(blank).length, 0),
  UPPER: t => String(val(t) ?? '').toUpperCase(),
  VALUE: t => { const v = val(t); const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[,$\s]/g, '')); return Number.isNaN(n) ? fail('#VALUE!') : n },
  SUBSTITUTE: (t, o, n, inst) => {
    const s = String(val(t) ?? ''), from = String(val(o) ?? ''), to = String(val(n) ?? '')
    if (!from) return s
    if (inst === undefined || val(inst) === null || val(inst) === '') return s.split(from).join(to)
    let k = num(inst), idx = -1
    while (k-- > 0) { idx = s.indexOf(from, idx + 1); if (idx < 0) return s }
    return s.slice(0, idx) + to + s.slice(idx + from.length)
  },
  TEXTJOIN: (delim, skip, ...rest) => {
    const parts = rest.flatMap(flat).filter(v => !(val(skip) && blank(v))).map(v => (blank(v) ? '' : String(v)))
    return parts.join(String(val(delim) ?? ''))
  },
  SWITCH: (expr, ...rest) => {
    const target = lookupKey(val(expr))
    for (let i = 0; i + 1 < rest.length; i += 2) if (lookupKey(val(rest[i])) === target) return val(rest[i + 1])
    return rest.length % 2 ? val(rest[rest.length - 1]) : fail('#N/A')
  },
  MATCH: (look, range, type) => {
    const cells = flat(range), t = type === undefined || val(type) === null ? 1 : num(type)
    const key = lookupKey(val(look))
    if (t === 0) {
      if (typeof key === 'string') { const re = wild(key); const i = cells.findIndex(c => typeof c === 'string' && re.test(c)); return i < 0 ? fail('#N/A') : i + 1 }
      const i = cells.findIndex(c => lookupKey(c) === key)
      return i < 0 ? fail('#N/A') : i + 1
    }
    let best = -1
    for (let i = 0; i < cells.length; i++) {
      const c = lookupKey(cells[i])
      if (blank(c) || typeof c !== typeof key) continue
      if (t > 0 ? (c as number) <= (key as number) : (c as number) >= (key as number)) best = i
      else if (t > 0) break
    }
    return best < 0 ? fail('#N/A') : best + 1
  },
  XLOOKUP: (look, lookRange, retRange, notFound, mode) => {
    const cells = flat(lookRange), key = lookupKey(val(look)), m = mode === undefined ? 0 : num(mode)
    const i = m === 2 && typeof key === 'string' ? cells.findIndex(c => typeof c === 'string' && wild(key).test(c)) : cells.findIndex(c => lookupKey(c) === key)
    if (i < 0) { if (notFound !== undefined && val(notFound) !== null) return val(notFound); return fail('#N/A') }
    const rg = grid(retRange)
    return rg.length > 1 && rg[0].length === 1 ? rg[i][0] : rg.length === 1 ? rg[0][i] : rg.flat()[i]
  },
  SUMIFS: (sum, ...pairs) => { const v = flat(sum); return matches(pairs).reduce((s, i) => s + (isNum(v[i]) ? v[i] : 0), 0) },
  COUNTIF: (r, c) => matches([r, c]).length,
  COUNTIFS: (...pairs) => matches(pairs).length,
  AVERAGEIFS: (avg, ...pairs) => { const v = flat(avg); const n = matches(pairs).map(i => v[i]).filter(isNum); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : fail('#DIV/0!') },
  MAXIFS: (m, ...pairs) => { const v = flat(m); const n = matches(pairs).map(i => v[i]).filter(isNum); return n.length ? Math.max(...n) : 0 },
  MINIFS: (m, ...pairs) => { const v = flat(m); const n = matches(pairs).map(i => v[i]).filter(isNum); return n.length ? Math.min(...n) : 0 }
}

/** CHOOSE needs the parser context as its first argument. */
type Ctx = { utils: { extractRefValue: (a: unknown) => { val: unknown; isArray: boolean } } }
const got = (ctx: Ctx, a: unknown): Arg => { if (a === null || a === undefined) return { value: null }; const r = ctx.utils.extractRefValue(a); return { value: r.val, isArray: r.isArray } }
export const extraFunctionsNeedContext: Record<string, (ctx: any, ...a: any[]) => unknown> = {
  // These two receive unresolved references from the engine, so resolve them here.
  INDEX: (ctx: Ctx, r, rowN, colN) => {
    const g = grid(got(ctx, r)), rows = g.length, cols = g[0]?.length ?? 0
    const rn = rowN === undefined || rowN === null ? 0 : num(got(ctx, rowN)), cn = colN === undefined || colN === null ? 0 : num(got(ctx, colN))
    let i = rn, j = cn
    if (rows === 1 && colN === undefined) { i = 1; j = rn } // one row: the single number picks the column
    else if (cols === 1 && colN === undefined) { j = 1 }
    if (i < 0 || j < 0 || i > rows || j > cols) return fail('#REF!')
    const v = g[(i || 1) - 1][(j || 1) - 1]
    return v === undefined ? null : v
  },
  SUMIF: (ctx: Ctx, r, c, sr) => { const range = got(ctx, r), vals = flat(sr === undefined ? range : got(ctx, sr)); return matches([range, got(ctx, c)]).reduce((s, i) => s + (isNum(vals[i]) ? (vals[i] as number) : 0), 0) },
  AVERAGEIF: (ctx: Ctx, r, c, ar) => { const range = got(ctx, r), vals = flat(ar === undefined ? range : got(ctx, ar)); const n = matches([range, got(ctx, c)]).map(i => vals[i]).filter(isNum); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : fail('#DIV/0!') },
  CHOOSE: (_ctx, idx, ...options) => { const i = num(idx); return i >= 1 && i <= options.length ? val(options[i - 1]) : fail('#VALUE!') }
}
