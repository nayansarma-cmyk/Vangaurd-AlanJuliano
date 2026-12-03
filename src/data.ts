// Types and constants only. This app ships with no data: portfolios come from CSV import or Supabase.
export type Domain = string // taken from your data (for example the "Architecture layer" column)
export type Lifecycle = 'Emerging' | 'Growth' | 'Mature' | 'Declining' | 'Sunset'
export type Ownership = 'Built' | 'Purchased' | 'Hybrid'
export type Risk = 'Low' | 'Medium' | 'High' | 'Critical'
export type Validation = 'Validated' | 'Partially Validated' | 'Unvalidated'
export type Kind = 'Capability' | 'Platform' | 'Shared Service'

/** Live list of domains in the loaded data (filled in place by loadPortfolio). */
export const DOMAINS: Domain[] = []
const PALETTE = ['#1a73e8', '#188038', '#e37400', '#9334e6', '#d93025', '#129eaf', '#e52592', '#7cb342', '#5f6368', '#c26401', '#3367d6', '#a142f4']
export const domainColor = (d: Domain) => PALETTE[Math.max(0, DOMAINS.indexOf(d)) % PALETTE.length]

export interface Asset {
  id: number; name: string; domain: Domain; family: string; kind: Kind; life: Lifecycle
  value: number; adoption: number; complexity: number; own: Ownership; invest: number
  risk: Risk; validation: Validation
  diff: number; maturity: number; control: number; integ: number; vendor: number
  blurb: string; owner: string
  /** A recommendation supplied in your data. When present it overrides the computed one. */
  recommendation?: string
}

export type EdgeType = 'dependency' | 'integration'
/** Live dependency list. Starts empty and is filled by loadPortfolio (CSV import or Supabase). */
export const EDGES: [number, number, EdgeType][] = []
