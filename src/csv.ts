import { Asset, DOMAINS, Domain, EDGES, EdgeType, Kind, Lifecycle, Ownership, Risk, Validation, PLACEHOLDER_INVESTMENT } from './data'

/** RFC-4180-style parser: quotes, escaped quotes, CRLF, BOM; delimiter auto-detected (comma, semicolon or tab). */
export function parseCSV(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c
    } else if (c === '"') q = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim() !== ''))
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const ALIASES: Record<string, string[]> = {
  id: ['id', 'assetid'], name: ['name', 'assetname', 'asset'], domain: ['domain', 'capabilitydomain'], family: ['family', 'capabilityfamily'],
  kind: ['kind', 'type', 'assettype'], lifecycle: ['lifecycle', 'lifecyclestatus', 'status'], value: ['value', 'strategicvalue'],
  adoption: ['adoption', 'adoptionlevel', 'adoptionpct'], complexity: ['complexity', 'complexitylevel'], ownership: ['ownership', 'ownershiptype', 'owner'],
  investment: ['investment', 'investmentrequired', 'cost', 'spend', 'amount'], risk: ['risk', 'risklevel'], validation: ['validation', 'validationstatus'],
  differentiation: ['differentiation', 'strategicdifferentiation'], maturity: ['maturity', 'marketmaturity'], control: ['control', 'controlrequirement'],
  integration: ['integration', 'integrationcomplexity'], vendor: ['vendor', 'vendordependency'], description: ['description', 'blurb', 'notes', 'summary'],
  dependson: ['dependson', 'dependencies', 'dependency'], integrateswith: ['integrateswith', 'integrations']
}
export const COLUMNS = ['id', 'name', 'domain', 'family', 'kind', 'lifecycle', 'value', 'adoption', 'complexity', 'ownership', 'investment', 'risk', 'validation',
  'differentiation', 'maturity', 'control', 'integration', 'vendor', 'description', 'depends_on', 'integrates_with']

export interface ImportResult { assets: Asset[]; edges: [number, number, EdgeType][]; errors: string[]; warnings: string[]; rowCount: number }

const pick = <T extends string>(v: string, opts: readonly T[], syn: Record<string, T> = {}): T | undefined => {
  const k = norm(v)
  return opts.find(o => norm(o) === k) ?? syn[k]
}

export function importAssets(text: string): ImportResult {
  const res: ImportResult = { assets: [], edges: [], errors: [], warnings: [], rowCount: 0 }
  const rows = parseCSV(text)
  if (rows.length < 2) { res.errors.push('The file needs a header row and at least one data row.'); return res }
  const colIdx: Record<string, number> = {}
  rows[0].forEach((h, i) => { for (const [k, al] of Object.entries(ALIASES)) if (al.includes(norm(h)) && colIdx[k] === undefined) colIdx[k] = i })
  for (const req of ['name', 'domain']) if (colIdx[req] === undefined) res.errors.push(`Missing required column "${req}".`)
  if (res.errors.length) return res
  res.rowCount = rows.length - 1

  const get = (r: string[], k: string) => (colIdx[k] === undefined ? '' : (r[colIdx[k]] ?? '').trim())
  const defaulted = new Map<string, number>()
  const dflt = (k: string) => defaulted.set(k, (defaulted.get(k) ?? 0) + 1)
  const num = (r: string[], k: string, lo: number, hi: number, d: number, line: number, errs: string[]): number => {
    const raw = get(r, k).replace(/[$,%\s]/g, '')
    if (raw === '') { dflt(k); return d }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < lo || n > hi) { errs.push(`Row ${line}: "${k}" must be a number between ${lo} and ${hi} (got "${get(r, k)}").`); return d }
    return n
  }
  const en = <T extends string>(r: string[], k: string, opts: readonly T[], d: T, line: number, errs: string[], syn: Record<string, T> = {}): T => {
    const raw = get(r, k)
    if (raw === '') { dflt(k); return d }
    const v = pick(raw, opts, syn)
    if (!v) { errs.push(`Row ${line}: "${k}" value "${raw}" is not one of ${opts.join(', ')}.`); return d }
    return v
  }

  const refs: { from: number; type: EdgeType; tokens: string[]; line: number }[] = []
  const usedIds = new Set<number>()
  let auto = 1
  rows.slice(1).forEach((r, i) => {
    const line = i + 2, errs: string[] = []
    const name = get(r, 'name')
    if (!name) errs.push(`Row ${line}: name is empty.`)
    const domain = pick(get(r, 'domain'), DOMAINS) as Domain | undefined
    if (!domain) errs.push(`Row ${line}: domain "${get(r, 'domain')}" must be one of ${DOMAINS.join(', ')}.`)
    let id: number
    const rawId = get(r, 'id')
    if (rawId) { id = Number(rawId); if (!Number.isInteger(id) || id < 1) { errs.push(`Row ${line}: id must be a positive whole number.`); id = -1 } else if (usedIds.has(id)) errs.push(`Row ${line}: duplicate id ${id}.`) }
    else { while (usedIds.has(auto)) auto++; id = auto }
    const a: Asset = {
      id, name, domain: domain ?? 'Legacy', family: get(r, 'family') || name, kind: 'Capability', life: 'Mature',
      value: num(r, 'value', 1, 10, 5, line, errs), adoption: num(r, 'adoption', 0, 100, 50, line, errs), complexity: num(r, 'complexity', 1, 10, 5, line, errs),
      own: 'Hybrid', invest: num(r, 'investment', 0, 1e12, PLACEHOLDER_INVESTMENT, line, errs), risk: 'Medium', validation: 'Unvalidated',
      diff: num(r, 'differentiation', 1, 10, 5, line, errs), maturity: num(r, 'maturity', 1, 10, 5, line, errs), control: num(r, 'control', 1, 10, 5, line, errs),
      integ: num(r, 'integration', 1, 10, 5, line, errs), vendor: num(r, 'vendor', 1, 10, 5, line, errs), blurb: get(r, 'description')
    }
    a.kind = en<Kind>(r, 'kind', ['Capability', 'Platform', 'Shared Service'], 'Capability', line, errs, { sharedservice: 'Shared Service', shared: 'Shared Service' })
    a.life = en<Lifecycle>(r, 'lifecycle', ['Emerging', 'Growth', 'Mature', 'Declining', 'Sunset'], 'Mature', line, errs, { retired: 'Sunset', legacy: 'Sunset', new: 'Emerging' })
    a.own = en<Ownership>(r, 'ownership', ['Built', 'Purchased', 'Hybrid'], 'Hybrid', line, errs,
      { internal: 'Built', inhouse: 'Built', build: 'Built', custom: 'Built', buy: 'Purchased', bought: 'Purchased', vendor: 'Purchased', external: 'Purchased', cots: 'Purchased' })
    a.risk = en<Risk>(r, 'risk', ['Low', 'Medium', 'High', 'Critical'], 'Medium', line, errs)
    a.validation = en<Validation>(r, 'validation', ['Validated', 'Partially Validated', 'Unvalidated'], 'Unvalidated', line, errs,
      { partial: 'Partially Validated', partiallyvalidated: 'Partially Validated', notvalidated: 'Unvalidated', unverified: 'Unvalidated', verified: 'Validated' })
    if (errs.length) { res.errors.push(...errs); return }
    usedIds.add(id)
    res.assets.push(a)
    const split = (s: string) => s.split(/[;|]/).map(t => t.trim()).filter(Boolean)
    refs.push({ from: id, type: 'dependency', tokens: split(get(r, 'dependson')), line }, { from: id, type: 'integration', tokens: split(get(r, 'integrateswith')), line })
  })

  const byName = new Map(res.assets.map(a => [a.name.toLowerCase(), a.id]))
  const seen = new Set<string>()
  const unknown: string[] = []
  refs.forEach(ref => ref.tokens.forEach(t => {
    const to = /^\d+$/.test(t) && usedIds.has(Number(t)) ? Number(t) : byName.get(t.toLowerCase())
    if (to === undefined) { unknown.push(`Row ${ref.line}: "${t}"`); return }
    if (to === ref.from) return
    const key = `${ref.from}>${to}`
    if (seen.has(key)) return
    seen.add(key)
    res.edges.push([ref.from, to, ref.type])
  }))
  if (unknown.length) res.warnings.push(`${unknown.length} dependency reference(s) did not match any asset id or name and were skipped (${unknown.slice(0, 3).join('; ')}${unknown.length > 3 ? '…' : ''}).`)
  if (defaulted.size) res.warnings.push(`Defaults were used for blank or missing values in: ${[...defaulted.keys()].join(', ')}. Add these columns to your file for accurate recommendations.`)
  const names = new Map<string, number>()
  res.assets.forEach(a => names.set(a.name.toLowerCase(), (names.get(a.name.toLowerCase()) ?? 0) + 1))
  names.forEach((n, k) => { if (n > 1) res.warnings.push(`Asset name "${k}" appears ${n} times; dependency references by name resolve to the last one.`) })
  return res
}

const esc = (v: string | number) => { const s = String(v); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

export function exportCSV(assets: Asset[], edges: [number, number, EdgeType][] = EDGES): string {
  const rel = (id: number, t: EdgeType) => edges.filter(([f, , ty]) => f === id && ty === t).map(([, to]) => to).join(';')
  const lines = [COLUMNS.join(',')]
  assets.forEach(a => lines.push([a.id, a.name, a.domain, a.family, a.kind, a.life, a.value, a.adoption, a.complexity, a.own, a.invest, a.risk, a.validation,
    a.diff, a.maturity, a.control, a.integ, a.vendor, a.blurb, rel(a.id, 'dependency'), rel(a.id, 'integration')].map(esc).join(',')))
  return lines.join('\r\n') + '\r\n'
}

/** A small blank-ish template: header plus two illustrative rows. */
export function templateCSV(): string {
  return COLUMNS.join(',') + '\r\n' +
    '1,Example Platform,Data,Customer Context,Platform,Growth,9,70,7,Built,100,High,Validated,8,5,8,8,3,"Describe the asset here",2,\r\n' +
    '2,Example Service,Integration,Integration Fabric,Shared Service,Mature,6,80,4,Purchased,100,Low,Validated,3,8,3,4,6,,,1\r\n'
}
