// Every threshold and weight used by the recommendation, sourcing, health and index formulas.
// Edit them in the Formulas tab; changes are saved in this browser and recalculate every tab.
export interface Rules {
  highValue: number; lowValue: number; highComplexity: number; rampAdoption: number; retireAdoption: number; sunsetMaxValue: number
  wDiff: number; wControl: number; wImmature: number; wIntegration: number; buildAt: number; buyAt: number
  hValue: number; hSimple: number; hRisk: number; hValidation: number
  rLow: number; rMed: number; rHigh: number; rCrit: number; vOk: number; vPart: number; vNone: number
  modernReady: number; spofDependents: number
}

export const DEFAULT_RULES: Rules = {
  highValue: 7, lowValue: 4, highComplexity: 7, rampAdoption: 60, retireAdoption: 30, sunsetMaxValue: 5,
  wDiff: 0.4, wControl: 0.25, wImmature: 0.2, wIntegration: 0.15, buildAt: 6.2, buyAt: 4.2,
  hValue: 0.3, hSimple: 0.25, hRisk: 0.25, hValidation: 0.2,
  rLow: 1, rMed: 0.7, rHigh: 0.4, rCrit: 0.1, vOk: 1, vPart: 0.6, vNone: 0.2,
  modernReady: 6, spofDependents: 5
}

export interface RuleField { key: keyof Rules; label: string; help: string; min: number; max: number; step: number }
export interface RuleGroup { title: string; blurb: string; fields: RuleField[] }
export const RULE_GROUPS: RuleGroup[] = [
  { title: 'Recommendation rules', blurb: 'Decide Invest / Modernize / Consolidate / Retire / Sustain. "Validate" always applies first when evidence is missing.', fields: [
    { key: 'highValue', label: 'High strategic value from', help: 'Score at or above this counts as high value (0-10)', min: 0, max: 10, step: 0.5 },
    { key: 'lowValue', label: 'Low strategic value up to', help: 'Score at or below this counts as low value (0-10)', min: 0, max: 10, step: 0.5 },
    { key: 'highComplexity', label: 'High complexity from', help: 'Complexity at or above this triggers Modernize for valuable assets (0-10)', min: 0, max: 10, step: 0.5 },
    { key: 'rampAdoption', label: 'Adoption still ramping below (%)', help: 'High-value assets below this adoption, in Emerging or Growth, become Invest', min: 0, max: 100, step: 5 },
    { key: 'retireAdoption', label: 'Retire when adoption below (%)', help: 'Low-value assets under this adoption are Retire, otherwise Consolidate', min: 0, max: 100, step: 5 },
    { key: 'sunsetMaxValue', label: 'Sunset assets retire up to value', help: 'Sunset-lifecycle assets at or below this value are Retire', min: 0, max: 10, step: 0.5 }] },
  { title: 'Build vs buy score', blurb: 'score = wD·Differentiation + wC·Control + wM·(10 − Market maturity) + wI·Integration', fields: [
    { key: 'wDiff', label: 'Weight: differentiation', help: 'How strongly differentiation pushes toward Build', min: 0, max: 1, step: 0.05 },
    { key: 'wControl', label: 'Weight: control need', help: 'How strongly control needs push toward Build', min: 0, max: 1, step: 0.05 },
    { key: 'wImmature', label: 'Weight: market immaturity', help: 'Immature markets push toward Build', min: 0, max: 1, step: 0.05 },
    { key: 'wIntegration', label: 'Weight: integration load', help: 'Heavy integration pushes toward Build/Hybrid', min: 0, max: 1, step: 0.05 },
    { key: 'buildAt', label: 'Build at or above', help: 'Score cut-off for Build', min: 0, max: 10, step: 0.1 },
    { key: 'buyAt', label: 'Buy at or below', help: 'Score cut-off for Buy; between the two is Hybrid', min: 0, max: 10, step: 0.1 }] },
  { title: 'Asset health score', blurb: 'health = 100 × (wV·value/10 + wS·(10 − complexity)/10 + wR·risk posture + wC·validation confidence)', fields: [
    { key: 'hValue', label: 'Weight: strategic value', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'hSimple', label: 'Weight: simplicity', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'hRisk', label: 'Weight: risk posture', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'hValidation', label: 'Weight: validation confidence', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'rLow', label: 'Risk posture: Low', help: '1 = best', min: 0, max: 1, step: 0.05 },
    { key: 'rMed', label: 'Risk posture: Medium', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'rHigh', label: 'Risk posture: High', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'rCrit', label: 'Risk posture: Critical', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'vOk', label: 'Confidence: Validated', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'vPart', label: 'Confidence: Partially validated', help: '', min: 0, max: 1, step: 0.05 },
    { key: 'vNone', label: 'Confidence: Unvalidated', help: '', min: 0, max: 1, step: 0.05 }] },
  { title: 'Indices and architecture', blurb: 'Used by the Overview indices and the Architecture map.', fields: [
    { key: 'modernReady', label: 'Strategic asset is change-ready at complexity up to', help: 'Modernization Index counts strategic assets at or below this complexity', min: 0, max: 10, step: 0.5 },
    { key: 'spofDependents', label: 'Single point of failure at dependents ≥', help: 'Assets with at least this many dependents are flagged', min: 1, max: 50, step: 1 }] }
]

const STORE = 'pdip.rules.v1'
export const RULES: Rules = { ...DEFAULT_RULES }
try { const s = localStorage.getItem(STORE); if (s) Object.assign(RULES, JSON.parse(s)) } catch { /* use defaults */ }

export function saveRules(p: Partial<Rules>) {
  Object.assign(RULES, p)
  try { localStorage.setItem(STORE, JSON.stringify(RULES)) } catch { /* storage may be unavailable */ }
}
export function resetRules() {
  Object.assign(RULES, DEFAULT_RULES)
  try { localStorage.removeItem(STORE) } catch { /* ignore */ }
}
