// Types and constants only. This app ships with no data: portfolios come from CSV import or Supabase.
export type Domain = 'Experience' | 'Engagement' | 'Knowledge' | 'Operations' | 'Intelligence' | 'Data' | 'Integration' | 'Legacy'
export type Lifecycle = 'Emerging' | 'Growth' | 'Mature' | 'Declining' | 'Sunset'
export type Ownership = 'Built' | 'Purchased' | 'Hybrid'
export type Risk = 'Low' | 'Medium' | 'High' | 'Critical'
export type Validation = 'Validated' | 'Partially Validated' | 'Unvalidated'
export type Kind = 'Capability' | 'Platform' | 'Shared Service'

export const DOMAINS: Domain[] = ['Experience', 'Engagement', 'Knowledge', 'Operations', 'Intelligence', 'Data', 'Integration', 'Legacy']
export const DOMAIN_COLOR: Record<Domain, string> = {
  Experience: '#1a73e8', Engagement: '#129eaf', Knowledge: '#188038', Operations: '#7cb342',
  Intelligence: '#9334e6', Data: '#e52592', Integration: '#e8710a', Legacy: '#80868b'
}

export interface Asset {
  id: number; name: string; domain: Domain; family: string; kind: Kind; life: Lifecycle
  value: number; adoption: number; complexity: number; own: Ownership; invest: number
  risk: Risk; validation: Validation
  diff: number; maturity: number; control: number; integ: number; vendor: number
  blurb: string; owner: string
}

export type EdgeType = 'dependency' | 'integration'
/** Live dependency list. Starts empty and is filled by loadPortfolio (CSV import or Supabase). */
export const EDGES: [number, number, EdgeType][] = []
