import { useRef, useState } from 'react'
import { EDGES } from './data'
import { ASSETS } from './logic'
import { ImportResult, COLUMNS, exportCSV, importAssets, templateCSV } from './csv'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

export default function ImportDialog({ close, apply }: { close: () => void; apply: (r: ImportResult) => void }) {
  const [res, setRes] = useState<ImportResult | null>(null)
  const [file, setFile] = useState('')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const read = async (f?: File) => { if (!f) return; setFile(f.name); setRes(importAssets(await f.text())) }
  const ok = res && res.assets.length > 0
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fff] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div><h2 className="text-xl font-medium text-white">Import portfolio from CSV</h2>
            <p className="mt-1 text-sm text-slate-400">Replaces the data currently shown. Everything stays in your browser; nothing is uploaded.</p></div>
          <button onClick={close} className="rounded-full px-2 py-1 text-lg text-slate-400 hover:bg-white/5">✕</button>
        </div>

        <div onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files[0]) }}
          className={`mt-5 flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed p-8 text-center transition ${drag ? 'border-sky-400 bg-sky-500/10' : 'border-white/20 hover:bg-white/5'}`}
          onClick={() => input.current?.click()}>
          <div className="text-3xl text-sky-400">⬆</div>
          <div className="mt-2 text-sm font-medium text-white">{file || 'Drop a .csv file here, or click to browse'}</div>
          <div className="mt-1 text-xs text-slate-400">Comma, semicolon or tab separated · UTF-8</div>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={e => read(e.target.files?.[0])} />
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <button onClick={() => download('portfolio-template.csv', templateCSV())} className="rounded-full border border-white/20 px-4 py-1.5 text-sky-300 hover:bg-sky-500/10">Download template</button>
          <button onClick={() => download('portfolio-current.csv', exportCSV(ASSETS, EDGES))} className="rounded-full border border-white/20 px-4 py-1.5 text-sky-300 hover:bg-sky-500/10">Export current data</button>
        </div>

        {res && (
          <div className="mt-5 space-y-3 text-sm">
            <div className="flex flex-wrap gap-3">
              <span className="rounded-full bg-[#e6f4ea] px-3 py-1 text-[#137333]">{res.assets.length} valid row(s)</span>
              <span className="rounded-full bg-[#e8f0fe] px-3 py-1 text-[#1967d2]">{res.edges.length} link(s)</span>
              {res.errors.length > 0 && <span className="rounded-full bg-[#fce8e6] px-3 py-1 text-[#c5221f]">{res.errors.length} error(s)</span>}
              {res.warnings.length > 0 && <span className="rounded-full bg-[#fef7e0] px-3 py-1 text-[#b06000]">{res.warnings.length} warning(s)</span>}
            </div>
            {res.errors.length > 0 && <ul className="max-h-36 list-disc space-y-0.5 overflow-y-auto rounded-lg bg-[#fce8e6] p-3 pl-7 text-xs text-[#c5221f]">{res.errors.slice(0, 25).map((e, i) => <li key={i}>{e}</li>)}{res.errors.length > 25 && <li>…and {res.errors.length - 25} more</li>}</ul>}
            {res.warnings.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-[#fef7e0] p-3 pl-7 text-xs text-[#b06000]">{res.warnings.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            {ok && res.errors.length > 0 && <p className="text-xs text-slate-400">Rows with errors will be skipped; the {res.assets.length} valid row(s) will be imported.</p>}
          </div>
        )}

        <details className="mt-5 text-xs text-slate-400">
          <summary className="cursor-pointer text-slate-300">Column reference</summary>
          <p className="mt-2"><b>Required:</b> name, domain. Everything else is optional and defaults to a neutral value (scores 5, adoption 50, investment $0, risk Medium, validation Unvalidated).</p>
          <p className="mt-1 font-mono text-[11px] leading-relaxed">{COLUMNS.join(', ')}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            <li>domain: Experience, Engagement, Knowledge, Operations, Intelligence, Data, Integration, Legacy</li>
            <li>kind: Capability, Platform, Shared Service · lifecycle: Emerging, Growth, Mature, Declining, Sunset</li>
            <li>ownership: Built, Purchased, Hybrid · risk: Low, Medium, High, Critical · validation: Validated, Partially Validated, Unvalidated</li>
            <li>value, complexity, differentiation, maturity, control, integration, vendor: 1–10 · adoption: 0–100 · investment: dollars</li>
            <li>owner: accountable person or team (shown in the Leadership Actions queue; blank = Unassigned)</li>
            <li>depends_on / integrates_with: other assets' ids or names, separated by ; (leave id blank to auto-number)</li>
          </ul>
        </details>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={close} className="rounded-full px-5 py-2 text-sm text-sky-300 hover:bg-sky-500/10">Cancel</button>
          <button disabled={!ok} onClick={() => res && apply(res)}
            className="rounded-full bg-[#1a73e8] px-6 py-2 text-sm font-medium text-[#fff] shadow hover:bg-[#1765cc] disabled:cursor-not-allowed disabled:opacity-40">
            {ok ? `Import ${res!.assets.length} asset${res!.assets.length === 1 ? '' : 's'}` : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}
