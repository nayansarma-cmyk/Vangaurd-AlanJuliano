import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { Asset, EdgeType } from './data'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in .env.local */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export type Edge = [number, number, EdgeType]
export interface Portfolio { assets: Asset[]; edges: Edge[] }

export async function fetchPortfolio(): Promise<Portfolio | null> {
  if (!supabase) return null
  const [a, l] = await Promise.all([
    supabase.from('portfolio_assets').select('*').order('id'),
    supabase.from('portfolio_links').select('from_id,to_id,link_type')
  ])
  if (a.error) throw a.error
  if (l.error) throw l.error
  if (!a.data.length) return null
  const n = (v: unknown) => Number(v)
  return {
    assets: a.data.map(r => ({
      id: n(r.id), name: r.name, domain: r.domain, family: r.family, kind: r.kind, life: r.lifecycle, value: n(r.value), adoption: n(r.adoption),
      complexity: n(r.complexity), own: r.ownership, invest: n(r.investment), risk: r.risk, validation: r.validation, diff: n(r.differentiation),
      maturity: n(r.maturity), control: n(r.control), integ: n(r.integration), vendor: n(r.vendor), blurb: r.description ?? '', owner: r.owner ?? '', recommendation: r.recommendation ?? ''
    })),
    edges: l.data.map(r => [n(r.from_id), n(r.to_id), r.link_type as EdgeType])
  }
}

/** Upserts the portfolio, then removes rows no longer present. Not one transaction: if it fails part-way, run it again. */
export async function savePortfolio(assets: Asset[], edges: Edge[]) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data: u, error: ue } = await supabase.auth.getUser()
  if (ue || !u.user) throw new Error('Sign in to save to Supabase.')
  const uid = u.user.id
  const rows = assets.map(a => ({
    user_id: uid, id: a.id, name: a.name, domain: a.domain, family: a.family, kind: a.kind, lifecycle: a.life, value: a.value, adoption: a.adoption,
    complexity: a.complexity, ownership: a.own, investment: a.invest, risk: a.risk, validation: a.validation, differentiation: a.diff,
    maturity: a.maturity, control: a.control, integration: a.integ, vendor: a.vendor, owner: a.owner, recommendation: a.recommendation ?? '', description: a.blurb
  }))
  for (let i = 0; i < rows.length; i += 500) {
    const r = await supabase.from('portfolio_assets').upsert(rows.slice(i, i + 500), { onConflict: 'user_id,id' })
    if (r.error) throw r.error
  }
  const keep = `(${assets.map(a => a.id).join(',')})`
  const d = await supabase.from('portfolio_assets').delete().eq('user_id', uid).not('id', 'in', keep)
  if (d.error) throw d.error
  const dl = await supabase.from('portfolio_links').delete().eq('user_id', uid)
  if (dl.error) throw dl.error
  const links = edges.map(([f, t, ty]) => ({ user_id: uid, from_id: f, to_id: t, link_type: ty }))
  for (let i = 0; i < links.length; i += 500) {
    const r = await supabase.from('portfolio_links').insert(links.slice(i, i + 500))
    if (r.error) throw r.error
  }
}
