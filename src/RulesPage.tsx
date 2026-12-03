import { DEFAULT_RULES, RULES, RULE_GROUPS, Rules, resetRules, saveRules } from './rules'
import { ASSETS, REC_COLOR, RECS, recompute, SRC_COLOR, indices } from './logic'

export default function RulesPage({ changed }: { changed: () => void }) {
  const set = (key: keyof Rules, value: number) => { if (!Number.isFinite(value)) return; saveRules({ [key]: value }); recompute(); changed() }
  const reset = () => { resetRules(); recompute(); changed() }
  const R = RULES
  const ix = indices(ASSETS)
  const dirty = (Object.keys(DEFAULT_RULES) as (keyof Rules)[]).filter(k => R[k] !== DEFAULT_RULES[k])
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-[260px] flex-1 text-sm text-slate-300"><b>These are the formulas behind every recommendation, score and index.</b> Change a number and all tabs recalculate straight away. Settings are saved in this browser.
          <div className="mt-1 text-xs text-slate-500">{dirty.length ? `${dirty.length} setting(s) differ from the defaults.` : 'All settings are at their defaults.'}</div></div>
        <button onClick={reset} disabled={!dirty.length} className="rounded-full border border-[#dadce0] px-4 py-1.5 text-sm text-sky-300 hover:bg-sky-500/10 disabled:opacity-40">Reset to defaults</button>
      </div>

      <div className="card p-4">
        <h3 className="mb-2 text-sm font-medium text-white">Live result of your settings ({ASSETS.length} assets)</h3>
        <div className="flex flex-wrap gap-2 text-xs">
          {RECS.map(r => <span key={r} className="rounded-full px-3 py-1" style={{ background: REC_COLOR[r] + '22', color: REC_COLOR[r] }}>{r}: {ASSETS.filter(a => a.rec === r).length}</span>)}
          {(['Build', 'Buy', 'Hybrid'] as const).map(s => <span key={s} className="rounded-full px-3 py-1" style={{ background: SRC_COLOR[s] + '22', color: SRC_COLOR[s] }}>{s}: {ASSETS.filter(a => a.sourcing === s).length}</span>)}
          <span className="rounded-full bg-[#f1f3f4] px-3 py-1 text-slate-300">Health {ix.health}</span>
        </div>
      </div>

      <div className="card p-4 text-sm text-slate-300">
        <h3 className="mb-2 font-medium text-white">How a recommendation is decided (current settings, first match wins)</h3>
        <ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed">
          <li>No validation evidence → <b>Validate</b></li>
          <li>Sunset lifecycle and value ≤ {R.sunsetMaxValue} → <b>Retire</b></li>
          <li>Value ≥ {R.highValue}: complexity ≥ {R.highComplexity} → <b>Modernize</b>; else adoption &lt; {R.rampAdoption}% and Emerging/Growth → <b>Invest</b>; else <b>Sustain</b></li>
          <li>Value ≤ {R.lowValue}: adoption &lt; {R.retireAdoption}% → <b>Retire</b>; else <b>Consolidate</b></li>
          <li>Between: shares a capability family with another asset → <b>Consolidate</b>; complexity ≥ {R.highComplexity} → <b>Modernize</b>; else <b>Sustain</b></li>
          <li>A recommendation filled in your data always overrides the rules above.</li>
        </ol>
      </div>

      {RULE_GROUPS.map(g => (
        <section key={g.title} className="card p-4">
          <h3 className="text-sm font-medium text-white">{g.title}</h3>
          <p className="mb-3 mt-0.5 font-mono text-[11px] text-slate-500">{g.blurb}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.fields.map(f => (
              <label key={f.key} className="text-xs text-slate-400">
                <span className="flex justify-between"><span>{f.label}</span>{R[f.key] !== DEFAULT_RULES[f.key] && <button onClick={() => set(f.key, DEFAULT_RULES[f.key])} className="text-[#1967d2] hover:underline">reset ({DEFAULT_RULES[f.key]})</button>}</span>
                <input type="number" min={f.min} max={f.max} step={f.step} value={R[f.key]} onChange={e => set(f.key, Math.min(f.max, Math.max(f.min, Number(e.target.value))))}
                  className="mt-1 block w-full rounded-lg border border-[#dadce0] px-2 py-1.5 text-sm text-slate-300 outline-none focus:border-[#1a73e8]" />
                {f.help && <span className="mt-0.5 block text-[11px] text-slate-500">{f.help}</span>}
              </label>))}
          </div>
        </section>))}
      <p className="text-[11px] text-slate-500">Spreadsheet formulas (in the Workbook tab) and these scoring settings work together: change a cell in the workbook and the scores recalculate; change a setting here and the same data is re-scored.</p>
    </div>
  )
}
