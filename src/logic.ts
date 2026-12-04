import { Asset, DOMAINS, EDGES, EdgeType, Risk, Validation } from './data'
import { RULES as R } from './rules'

export type Rec = 'Sustain' | 'Invest' | 'Modernize' | 'Consolidate' | 'Retire' | 'Validate'
export type Sourcing = 'Build' | 'Buy' | 'Hybrid'
export type Priority = 'Critical' | 'High' | 'Medium'

export const RECS: Rec[] = ['Invest', 'Modernize', 'Consolidate', 'Retire', 'Validate', 'Sustain']
export const REC_COLOR: Record<Rec, string> = {
  Sustain: '#1a73e8', Invest: '#188038', Modernize: '#9334e6', Consolidate: '#e37400', Retire: '#d93025', Validate: '#5f6368'
}
export const SRC_COLOR: Record<Sourcing, string> = { Build: '#9334e6', Buy: '#1a73e8', Hybrid: '#188038' }
export const RISK_COLOR: Record<Risk, string> = { Low: '#188038', Medium: '#e37400', High: '#d56e0c', Critical: '#d93025' }

export interface EAsset extends Asset {
  rec: Rec; recWhy: string
  sourcing: Sourcing; srcScore: number; srcWhy: string
  health: number; dependents: number[]; dependencies: number[]; familySize: number
}

const riskScore = (r: Risk) => (r === 'Low' ? R.rLow : r === 'Medium' ? R.rMed : r === 'High' ? R.rHigh : R.rCrit)
const valScore = (v: Validation) => (v === 'Validated' ? R.vOk : v === 'Partially Validated' ? R.vPart : R.vNone)

/** Recommendation rules (evaluated in order). Returns recommendation plus the rule that fired. */
function recommend(x: Asset, dup: boolean): [Rec, string] {
  if (x.validation === 'Unvalidated') return ['Validate', 'Insufficient evidence: benefit case is unvalidated, so commit no spend until proven.']
  if (x.life === 'Sunset' && x.value <= R.sunsetMaxValue) return ['Retire', 'Sunset lifecycle with low strategic value; keeping it only adds risk and run cost.']
  if (x.value >= R.highValue) {
    if (x.complexity >= R.highComplexity) return ['Modernize', 'High strategic value but high complexity: the asset matters too much to leave in its current shape.']
    if (x.adoption < R.rampAdoption && (x.life === 'Emerging' || x.life === 'Growth')) return ['Invest', 'High strategic value with adoption still ramping: incremental funding has the highest marginal return.']
    return ['Sustain', 'High strategic value with manageable complexity: protect and operate.']
  }
  if (x.value <= R.lowValue) {
    if (x.adoption < R.retireAdoption) return ['Retire', 'Low strategic value and low usage: no case for continued funding.']
    return ['Consolidate', 'Low strategic value but meaningful usage: migrate users into a stronger platform, then retire.']
  }
  if (dup) return ['Consolidate', 'Mid strategic value and overlaps with another asset in the same capability family.']
  if (x.complexity >= R.highComplexity) return ['Modernize', 'Mid strategic value but high complexity is constraining change.']
  return ['Sustain', 'Adequate value and manageable complexity: keep running, review annually.']
}

/** Weighted build-score: differentiation and control push towards Build; market maturity pushes towards Buy. */
function sourcing(x: Asset): [Sourcing, number, string] {
  const s = R.wDiff * x.diff + R.wControl * x.control + R.wImmature * (10 - x.maturity) + R.wIntegration * x.integ
  const sc = Math.round(s * 10) / 10
  const dec: Sourcing = s >= R.buildAt ? 'Build' : s <= R.buyAt ? 'Buy' : 'Hybrid'
  const why =
    dec === 'Build'
      ? `Differentiation ${x.diff}/10 and control need ${x.control}/10 outweigh market maturity (${x.maturity}/10): keep this logic in-house.` +
        (x.vendor >= 6 ? ' Vendor dependency is currently high; reduce it.' : '')
      : dec === 'Buy'
      ? `Market maturity ${x.maturity}/10 with low differentiation (${x.diff}/10): a commodity capability that is cheaper to buy than to own.` +
        (x.vendor >= 7 ? ' Negotiate exit terms and avoid deeper lock-in (dependency ' + x.vendor + '/10).' : '')
      : `Mixed signal (score ${sc}): buy the commodity core and build enterprise-specific workflow on top. Integration complexity ${x.integ}/10 needs an explicit seam.`
  return [dec, sc, why]
}

export const ASSETS: EAsset[] = []

/** Replace the live portfolio (imported CSV or Supabase rows); pass empty arrays to clear it. Mutates ASSETS and EDGES in place so importers see the update. */
let lastRaw: Asset[] = [], lastEdges: [number, number, EdgeType][] = []
/** Recompute every derived field from the last loaded data (used after the rules change). */
export const recompute = () => loadPortfolio(lastRaw, lastEdges)
export function loadPortfolio(raw: Asset[], edges: [number, number, EdgeType][]) {
  lastRaw = raw; lastEdges = edges
  const familyCount = new Map<string, number>()
  raw.forEach(x => familyCount.set(x.family, (familyCount.get(x.family) ?? 0) + 1))
  const ids = new Set(raw.map(x => x.id))
  const clean = edges.filter(([f, t]) => f !== t && ids.has(f) && ids.has(t))
  EDGES.length = 0
  EDGES.push(...clean)
  const dependents = new Map<number, number[]>(), dependencies = new Map<number, number[]>()
  clean.forEach(([f, t]) => {
    dependencies.set(f, [...(dependencies.get(f) ?? []), t])
    dependents.set(t, [...(dependents.get(t) ?? []), f])
  })
  const enriched = raw.map(x => {
    const dup = (familyCount.get(x.family) ?? 1) > 1
    const [r0, w0] = recommend(x, dup)
    const forced = RECS.includes(x.recommendation as Rec) ? (x.recommendation as Rec) : undefined
    const rec: Rec = forced ?? r0
    const recWhy = forced ? `Taken from your data${forced !== r0 ? ` (the scoring rules would suggest ${r0}: ${w0})` : ''}. ${x.blurb}`.trim() : w0
    const [src, srcScore, srcWhy] = sourcing(x)
    const health = Math.round(100 * (R.hValue * (x.value / 10) + R.hSimple * ((10 - x.complexity) / 10) + R.hRisk * riskScore(x.risk) + R.hValidation * valScore(x.validation)))
    return { ...x, owner: x.owner ?? '', rec, recWhy, sourcing: src, srcScore, srcWhy, health,
      dependents: dependents.get(x.id) ?? [], dependencies: dependencies.get(x.id) ?? [], familySize: familyCount.get(x.family) ?? 1 }
  })
  DOMAINS.length = 0
  DOMAINS.push(...new Set(raw.map(x => x.domain)))
  ASSETS.length = 0
  ASSETS.push(...enriched)
}
/** The recommendation for each raw asset, exactly as loadPortfolio would assign it, without touching the live data (used to compare scenarios and show what changed). */
export function recsFor(raw: Asset[]): Rec[] {
  const family = new Map<string, number>()
  raw.forEach(x => family.set(x.family, (family.get(x.family) ?? 0) + 1))
  return raw.map(x => (RECS.includes(x.recommendation as Rec) ? (x.recommendation as Rec) : recommend(x, (family.get(x.family) ?? 1) > 1)[0]))
}
export const clearPortfolio = () => loadPortfolio([], [])
export const byId = (id: number) => ASSETS.find(x => x.id === id)!

// ---------- Indices ----------
export interface Indices { health: number; modernization: number; rationalization: number; complexity: number; alignment: number }
export const indexMethod = (): Record<keyof Indices, { label: string; formula: string; read: string }> => ({
  health: { label: 'Portfolio Health Score', formula: `Mean asset health, where asset health = ${Math.round(R.hValue * 100)}% strategic value + ${Math.round(R.hSimple * 100)}% simplicity (10 − complexity) + ${Math.round(R.hRisk * 100)}% risk posture + ${Math.round(R.hValidation * 100)}% validation confidence. Change the weights in the Formulas tab.`, read: '80+ strong · 60–79 watch · <60 intervene' },
  modernization: { label: 'Modernization Index', formula: `% of strategic assets (value ≥ ${R.highValue}) with complexity ≤ ${R.modernReady}, i.e. already in a changeable state.`, read: 'Higher = more of the strategic estate is ready to evolve' },
  rationalization: { label: 'Rationalization Index', formula: '% of assets whose recommendation is Consolidate or Retire (waste still to remove).', read: 'Lower is better; above 30 signals material duplication' },
  complexity: { label: 'Complexity Index', formula: 'Adoption-weighted mean complexity × 10. Complexity is weighted by how many users it affects.', read: 'Lower is better; above 60 means change is expensive' },
  alignment: { label: 'Strategic Alignment Index', formula: `% of investment sitting in assets with strategic value ≥ ${R.highValue}.`, read: 'Higher is better; below 60 means spend is drifting from strategy' }
})
export function indices(list: EAsset[]): Indices {
  if (!list.length) return { health: 0, modernization: 0, rationalization: 0, complexity: 0, alignment: 0 }
  const strategic = list.filter(x => x.value >= R.highValue)
  const totAd = list.reduce((s, x) => s + x.adoption, 0) || 1
  const totInv = list.reduce((s, x) => s + x.invest, 0) || 1
  return {
    health: Math.round(list.reduce((s, x) => s + x.health, 0) / list.length),
    modernization: strategic.length ? Math.round(100 * strategic.filter(x => x.complexity <= R.modernReady).length / strategic.length) : 0,
    rationalization: Math.round(100 * list.filter(x => x.rec === 'Consolidate' || x.rec === 'Retire').length / list.length),
    complexity: Math.round(10 * list.reduce((s, x) => s + x.complexity * x.adoption, 0) / totAd),
    alignment: Math.round(100 * strategic.reduce((s, x) => s + x.invest, 0) / totInv)
  }
}

// ---------- Overlap / duplicates ----------
export interface OverlapGroup { family: string; assets: EAsset[]; domains: string[]; invest: number; avgAdoption: number }
export function overlaps(list: EAsset[]): OverlapGroup[] {
  const m = new Map<string, EAsset[]>()
  list.forEach(x => m.set(x.family, [...(m.get(x.family) ?? []), x]))
  return [...m.entries()].filter(([, v]) => v.length > 1).map(([family, assets]) => ({
    family, assets, domains: [...new Set(assets.map(x => x.domain))],
    invest: assets.reduce((s, x) => s + x.invest, 0),
    avgAdoption: Math.round(assets.reduce((s, x) => s + x.adoption, 0) / assets.length)
  })).sort((a, b) => b.invest - a.invest)
}

// ---------- Executive actions ----------
export interface Action { id: string; priority: Priority; rec: Rec; owner: string; decision: string; risk: Risk; outcome: string; assetIds: number[] }
const RISK_RANK: Record<Risk, number> = { Low: 0, Medium: 1, High: 2, Critical: 3 }
const PRI_RANK: Record<Priority, number> = { Critical: 0, High: 1, Medium: 2 }
export function actions(list: EAsset[]): Action[] {
  const out: Action[] = []
  const pri = (x: EAsset[], rec: Rec): Priority => {
    const worst = Math.max(...x.map(a => RISK_RANK[a.risk])), val = Math.max(...x.map(a => a.value))
    if (worst === 3 || (worst === 2 && val >= 7 && rec !== 'Invest')) return 'Critical'
    if (worst === 2 || val >= 8) return 'High'
    return 'Medium'
  }
  const worstRisk = (x: EAsset[]) => x.reduce((r, a) => (RISK_RANK[a.risk] > RISK_RANK[r] ? a.risk : r), 'Low' as Risk)
  const cons = new Map<string, EAsset[]>()
  list.forEach(x => {
    if (x.rec === 'Consolidate') cons.set(x.family, [...(cons.get(x.family) ?? []), x])
    else if (x.rec === 'Modernize') out.push({ id: 'm' + x.id, priority: pri([x], x.rec), rec: x.rec, owner: x.owner || 'Unassigned', risk: x.risk,
      decision: `Approve modernization of ${x.name}`, outcome: `Reduce complexity from ${x.complexity}/10 and lower change risk on a ${x.value}/10 strategic asset.`, assetIds: [x.id] })
    else if (x.rec === 'Retire') out.push({ id: 'r' + x.id, priority: pri([x], x.rec), rec: x.rec, owner: x.owner || 'Unassigned', risk: x.risk,
      decision: `Retire ${x.name}`, outcome: `Remove ${x.risk.toLowerCase()}-risk asset with ${x.adoption}% adoption; ${x.dependents.length} dependent(s) to migrate first.`, assetIds: [x.id] })
    else if (x.rec === 'Invest') out.push({ id: 'i' + x.id, priority: pri([x], x.rec), rec: x.rec, owner: x.owner || 'Unassigned', risk: x.risk,
      decision: `Fund scale-up of ${x.name}`, outcome: `Lift adoption from ${x.adoption}% on a ${x.value}/10 strategic asset.`, assetIds: [x.id] })
    else if (x.rec === 'Validate') out.push({ id: 'v' + x.id, priority: 'Medium', rec: x.rec, owner: x.owner || 'Unassigned', risk: x.risk,
      decision: `Commission evidence review for ${x.name}`, outcome: 'Convert an unvalidated claim into an invest / retire decision within one quarter.', assetIds: [x.id] })
  })
  cons.forEach((g, family) => out.push({ id: 'c' + family, priority: pri(g, 'Consolidate'), rec: 'Consolidate', owner: [...new Set(g.map(a => a.owner || 'Unassigned'))].join(', '), risk: worstRisk(g),
    decision: `Consolidate ${family} assets (${g.map(a => a.name).join(', ')})`,
    outcome: `Collapse ${g.length} overlapping assets and release $${g.reduce((s, a) => s + a.invest, 0)} of run investment.`, assetIds: g.map(a => a.id) }))
  return out.sort((a, b) => PRI_RANK[a.priority] - PRI_RANK[b.priority] || RISK_RANK[b.risk] - RISK_RANK[a.risk])
}

// ---------- Architecture insights ----------
export const singlePointsOfFailure = (list: EAsset[]) => list.filter(x => x.dependents.length >= R.spofDependents).sort((a, b) => b.dependents.length - a.dependents.length)
