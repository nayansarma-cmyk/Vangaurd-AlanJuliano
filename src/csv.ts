import { Asset, EDGES, EdgeType, Kind, Lifecycle, Ownership, Risk, Validation } from './data'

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
  id: ['id', 'assetid'],
  name: ['name', 'assetname', 'asset', 'applicationorcomponent', 'application', 'component', 'applicationname', 'appname', 'assetorapplication', 'item', 'system', 'service'],
  domain: ['domain', 'capabilitydomain', 'architecturelayer', 'layer', 'businessdomain', 'businesscapability', 'category', 'portfolio', 'businessunit', 'function', 'tier', 'platform', 'department'],
  family: ['family', 'capabilityfamily'],
  kind: ['kind', 'type', 'assettype'],
  lifecycle: ['lifecycle', 'lifecyclestatus', 'status', 'usagestatus'],
  value: ['value', 'strategicvalue', 'strategicvaluescore'],
  adoption: ['adoption', 'adoptionlevel', 'adoptionpct', 'useradoption'],
  complexity: ['complexity', 'complexitylevel', 'maintenancecomplexityscore', 'maintenancecomplexity'],
  ownership: ['ownership', 'ownershiptype', 'sourcing', 'capabilityownership'], sourced: ['capabilitysourced'],
  owner: ['owner', 'assetowner', 'accountableowner', 'accountableteam'],
  investment: ['investment', 'investmentrequired', 'cost', 'spend', 'amount', 'annualrun'],
  risk: ['risk', 'risklevel', 'operationalrisk'],
  validation: ['validation', 'validationstatus'],
  evidence: ['scoringevidence'],
  differentiation: ['differentiation', 'strategicdifferentiation'],
  maturity: ['maturity', 'marketmaturity'],
  control: ['control', 'controlrequirement', 'controlneed'],
  integration: ['integration', 'integrationcomplexity', 'integrationload'],
  vendor: ['vendor', 'vendordependency'],
  description: ['description', 'blurb', 'notes', 'summary', 'scoringrationalevalidation', 'scoringrationale'],
  recommendation: ['recommendation'],
  dependson: ['dependson', 'dependencies', 'dependency'],
  integrateswith: ['integrateswith', 'integrations']
}
export const COLUMNS = ['id', 'name', 'domain', 'family', 'kind', 'lifecycle', 'value', 'adoption', 'complexity', 'ownership', 'investment', 'risk', 'validation',
  'differentiation', 'maturity', 'control', 'integration', 'vendor', 'owner', 'recommendation', 'description', 'depends_on', 'integrates_with']

/** rows/cols/scale let an edit on an asset be written back to the cell it was read from: rows[i] = table row (0 = header) of assets[i]; cols = column index per field; scale = multiplier applied to a score column on import. */
export interface ImportResult { assets: Asset[]; edges: [number, number, EdgeType][]; errors: string[]; warnings: string[]; rowCount: number; rows: number[]; cols: Record<string, number>; scale: Record<string, number> }

const RECS = ['Sustain', 'Invest', 'Modernize', 'Consolidate', 'Retire', 'Validate']
const REC_SYN: Record<string, string> = {
  keep: 'Sustain', retain: 'Sustain', maintain: 'Sustain', continue: 'Sustain', expand: 'Invest', modernise: 'Modernize', upgrade: 'Modernize', replace: 'Modernize',
  merge: 'Consolidate', decommission: 'Retire', sunset: 'Retire', review: 'Validate', investigate: 'Validate'
}
const LEVEL: Record<string, number> = { verylow: 1.5, low: 3, medium: 5.5, med: 5.5, moderate: 5.5, high: 8, veryhigh: 9.5, critical: 9.5 }
const pick = <T extends string>(v: string, opts: readonly T[], syn: Record<string, T> = {}): T | undefined => {
  const k = norm(v)
  return opts.find(o => norm(o) === k) ?? syn[k]
}
const number = (raw: string): number | null => {
  const t = raw.trim()
  if (t === '') return null
  const n = Number(t.replace(/[%$€£,\s]/g, ''))
  return Number.isFinite(n) ? n : null
}

export function importAssets(input: string | string[][]): ImportResult {
  const res: ImportResult = { assets: [], edges: [], errors: [], warnings: [], rowCount: 0, rows: [], cols: {}, scale: {} }
  const rows = typeof input === "string" ? parseCSV(input) : input.filter(r => r.some(c => c.trim() !== ""))
  if (rows.length < 2) { res.errors.push('The file needs a header row and at least one data row.'); return res }
  const colIdx: Record<string, number> = {}
  rows[0].forEach((h, i) => {
    const n = norm(h)
    for (const [k, al] of Object.entries(ALIASES)) {
      if ((al.includes(n) || (k === 'control' && n.includes('controlneed'))) && colIdx[k] === undefined) colIdx[k] = i
    }
  })
  for (const req of ['name']) if (colIdx[req] === undefined) res.errors.push(`Missing required column "${req}" (accepted headers include "Application or component" and "Architecture layer").`)
  if (res.errors.length) return res
  res.cols = colIdx
  const body = rows.slice(1)
  res.rowCount = body.length

  const get = (r: string[], k: string): string => {
    const v = colIdx[k] === undefined ? '' : (r[colIdx[k]] ?? '').trim()
    return v === '' && k === 'ownership' ? get(r, 'sourced') : v // fall back to the second ownership-style column when the first is blank
  }
  const defaulted = new Map<string, number>()
  const dflt = (k: string) => defaulted.set(k, (defaulted.get(k) ?? 0) + 1)
  const unparsed = new Map<string, Set<string>>()
  const note = (k: string, v: string) => unparsed.set(k, (unparsed.get(k) ?? new Set()).add(v))

  // Score columns may be 1-5, 1-10 or 0-100. Work out each column's scale from its own values and convert to 1-10 (adoption: 0-100).
  const scale = new Map<string, number>()
  const scaleNotes: string[] = []
  for (const [k, target] of [['value', 10], ['complexity', 10], ['differentiation', 10], ['maturity', 10], ['control', 10], ['integration', 10], ['vendor', 10], ['adoption', 100]] as const) {
    if (colIdx[k] === undefined) continue
    const vals = body.map(r => number(get(r, k))).filter((v): v is number => v !== null)
    const max = vals.length ? Math.max(...vals) : 0
    const f = target === 10 ? (max <= 5 ? 2 : max <= 10 ? 1 : 0.1) : (max <= 5 ? 20 : max <= 10 ? 10 : 1)
    scale.set(k, f); res.scale[k] = f
    if (f !== 1 && vals.length) scaleNotes.push(`${k} (max ${max}) rescaled by ×${f}`)
  }
  const score = (r: string[], k: string, d: number, target: 10 | 100 = 10): number => {
    const raw = get(r, k)
    if (raw === '') { dflt(k); return d }
    const lvl = LEVEL[norm(raw)]
    if (lvl !== undefined) return target === 10 ? lvl : lvl * 10
    const n = number(raw)
    if (n === null) { note(k, raw); dflt(k); return d }
    const v = Math.round(n * (scale.get(k) ?? 1) * 10) / 10
    return Math.min(target, Math.max(target === 10 ? 1 : 0, v))
  }
  const en = <T extends string>(r: string[], k: string, opts: readonly T[], d: T, syn: Record<string, T> = {}): T => {
    const raw = get(r, k)
    if (raw === '') { dflt(k); return d }
    const v = pick(raw, opts, syn)
    if (!v) { note(k, raw); return d }
    return v
  }
  const maxInv = Math.max(0, ...body.map(r => number(get(r, 'investment')) ?? 0))
  const maxRisk = Math.max(5, ...body.map(x => number(get(x, 'risk')) ?? 0))
  const riskNum = (raw: string): Risk | undefined => {
    const n = number(raw)
    if (n === null) return undefined
    const q = n / maxRisk
    return q <= 0.33 ? 'Low' : q <= 0.66 ? 'Medium' : q <= 0.85 ? 'High' : 'Critical'
  }

  const refs: { from: number; type: EdgeType; tokens: string[]; line: number }[] = []
  const usedIds = new Set<number>()
  const domainCase = new Map<string, string>()
  const evidenceAssumed = colIdx.validation === undefined && colIdx.evidence !== undefined
  const diffFallback = colIdx.differentiation === undefined && colIdx.value !== undefined
  let auto = 1, blankRows = 0
  body.forEach((r, i) => {
    const line = i + 2, errs: string[] = []
    const name = get(r, 'name')
    if (!name) { blankRows++; return } // template rows with formulas but no application
    const rawDomain = get(r, 'domain')
    if (!rawDomain && colIdx.domain !== undefined) dflt('domain')
    const domain0 = rawDomain || 'Unassigned'
    const domain = domainCase.get(domain0.toLowerCase()) ?? (domainCase.set(domain0.toLowerCase(), domain0), domain0)
    let id: number
    const rawId = get(r, 'id')
    if (rawId && /^\d+$/.test(rawId) && Number(rawId) >= 1) {
      id = Number(rawId)
      if (usedIds.has(id)) errs.push(`Row ${line}: duplicate id ${id}.`)
    } else {
      // blank or non-numeric ids (for example "APP-014") are replaced by an automatic number
      if (rawId) note('id', rawId)
      while (usedIds.has(auto)) auto++
      id = auto
    }
    const value = score(r, 'value', 5)
    const a: Asset = {
      id, name, domain, family: get(r, 'family') || name, kind: 'Capability', life: 'Mature',
      value, adoption: score(r, 'adoption', 50, 100), complexity: score(r, 'complexity', 5),
      own: 'Hybrid', owner: get(r, 'owner'), invest: Math.max(0, number(get(r, 'investment')) ?? 0), risk: 'Medium', validation: 'Unvalidated',
      diff: diffFallback ? value : score(r, 'differentiation', 5), maturity: score(r, 'maturity', 5), control: score(r, 'control', 5),
      integ: score(r, 'integration', 5), vendor: score(r, 'vendor', 5), blurb: get(r, 'description'), recommendation: ''
    }
    if (get(r, 'investment') === '') dflt('investment')
    a.kind = en<Kind>(r, 'kind', ['Capability', 'Platform', 'Shared Service'], 'Capability', { sharedservice: 'Shared Service', shared: 'Shared Service' })
    a.life = en<Lifecycle>(r, 'lifecycle', ['Emerging', 'Growth', 'Mature', 'Declining', 'Sunset'], 'Mature',
      { retired: 'Sunset', legacy: 'Sunset', retiring: 'Sunset', unused: 'Sunset', decommissioned: 'Sunset', new: 'Emerging', pilot: 'Emerging', planned: 'Emerging',
        active: 'Mature', inuse: 'Mature', live: 'Mature', inproduction: 'Mature', plannedpilot: 'Emerging', low: 'Declining', lowusage: 'Declining', noobserveduse: 'Sunset', unverified: 'Mature', notinuse: 'Sunset' })
    a.own = en<Ownership>(r, 'ownership', ['Built', 'Purchased', 'Hybrid'], 'Hybrid',
      { internal: 'Built', inhouse: 'Built', build: 'Built', custom: 'Built', owned: 'Built', buy: 'Purchased', bought: 'Purchased', vendor: 'Purchased', external: 'Purchased', cots: 'Purchased',
        saas: 'Purchased', commercial: 'Purchased', thirdparty: 'Purchased', mixed: 'Hybrid' })
    const rawRisk = get(r, 'risk')
    if (rawRisk === '') dflt('risk')
    else a.risk = pick(rawRisk, ['Low', 'Medium', 'High', 'Critical'] as const, { med: 'Medium', moderate: 'Medium', severe: 'Critical' }) ?? riskNum(rawRisk) ?? (note('risk', rawRisk), 'Medium')
    if (evidenceAssumed) a.validation = get(r, 'evidence') ? 'Validated' : 'Unvalidated'
    else a.validation = en<Validation>(r, 'validation', ['Validated', 'Partially Validated', 'Unvalidated'], 'Unvalidated',
      { partial: 'Partially Validated', partiallyvalidated: 'Partially Validated', notvalidated: 'Unvalidated', unverified: 'Unvalidated', verified: 'Validated' })
    const rawRec = get(r, 'recommendation')
    if (rawRec) { const rc = pick(rawRec, RECS, REC_SYN); if (rc) a.recommendation = rc; else note('recommendation', rawRec) }
    if (errs.length) { res.errors.push(...errs); return }
    usedIds.add(id)
    res.assets.push(a); res.rows.push(i + 1)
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
  unparsed.forEach((vals, k) => res.warnings.push(`Column "${k}": ${vals.size} unrecognised value(s) were replaced by a default (${[...vals].slice(0, 4).join(', ')}${vals.size > 4 ? '…' : ''}).`))
  if (scaleNotes.length) res.warnings.push(`Score scales were detected from your data: ${scaleNotes.join('; ')}.`)
  if (evidenceAssumed) res.warnings.push('No validation column found: rows with Scoring Evidence filled in were treated as Validated. Check this assumption.')
  if (diffFallback) res.warnings.push('No differentiation column found: strategic value was used for differentiation in the build-vs-buy score.')
  if (colIdx.investment !== undefined && maxInv === 0) res.warnings.push('Every investment value is 0 or blank, so charts sized by investment will look uniform.')
  if (blankRows) res.warnings.push(`${blankRows} row(s) with no application name were skipped.`)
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
    a.diff, a.maturity, a.control, a.integ, a.vendor, a.owner, a.recommendation ?? '', a.blurb, rel(a.id, 'dependency'), rel(a.id, 'integration')].map(esc).join(',')))
  return lines.join('\r\n') + '\r\n'
}

/** Header-only template: no sample rows, so nothing invented can end up in your data. */
export function templateCSV(): string {
  return COLUMNS.join(',') + '\r\n'
}
