// 100% synthetic data. No real organisations, vendors, products or metrics.
export type Domain = 'Experience' | 'Engagement' | 'Knowledge' | 'Operations' | 'Intelligence' | 'Data' | 'Integration' | 'Legacy'
export type Lifecycle = 'Emerging' | 'Growth' | 'Mature' | 'Declining' | 'Sunset'
export type Ownership = 'Built' | 'Purchased' | 'Hybrid'
export type Risk = 'Low' | 'Medium' | 'High' | 'Critical'
export type Validation = 'Validated' | 'Partially Validated' | 'Unvalidated'
export type Kind = 'Capability' | 'Platform' | 'Shared Service'

// PLACEHOLDER: every asset carries the same $100 investment until real figures are loaded.
// To set real data later, replace this with per-asset dollar amounts in the RAW list below.
export const PLACEHOLDER_INVESTMENT = 100

export const DOMAINS: Domain[] = ['Experience', 'Engagement', 'Knowledge', 'Operations', 'Intelligence', 'Data', 'Integration', 'Legacy']
export const DOMAIN_COLOR: Record<Domain, string> = {
  Experience: '#1a73e8', Engagement: '#129eaf', Knowledge: '#188038', Operations: '#7cb342',
  Intelligence: '#9334e6', Data: '#e52592', Integration: '#e8710a', Legacy: '#80868b'
}
export const DOMAIN_OWNER: Record<Domain, string> = {
  Experience: 'VP Digital Experience', Engagement: 'VP Channel Strategy', Knowledge: 'Head of Knowledge Office',
  Operations: 'COO, Service Operations', Intelligence: 'Chief Data & AI Officer', Data: 'Chief Data Officer',
  Integration: 'Chief Architect', Legacy: 'Head of Technology Transition'
}

export interface Asset {
  id: number; name: string; domain: Domain; family: string; kind: Kind; life: Lifecycle
  value: number; adoption: number; complexity: number; own: Ownership; invest: number
  risk: Risk; validation: Validation
  diff: number; maturity: number; control: number; integ: number; vendor: number
  blurb: string
}

const a = (
  id: number, name: string, domain: Domain, family: string, kind: Kind, life: Lifecycle,
  value: number, adoption: number, complexity: number, own: Ownership, invest: number,
  risk: Risk, validation: Validation, dims: [number, number, number, number, number], blurb: string
): Asset => ({ id, name, domain, family, kind, life, value, adoption, complexity, own, invest: PLACEHOLDER_INVESTMENT, risk, validation,
  diff: dims[0], maturity: dims[1], control: dims[2], integ: dims[3], vendor: dims[4], blurb })

// dims = [differentiation, market maturity, control requirement, integration complexity, vendor dependency]
export const DEMO_ASSETS: Asset[] = [
  a(1, 'Unified Agent Workspace', 'Experience', 'Agent Desktop', 'Platform', 'Growth', 9, 78, 7, 'Built', 8, 'High', 'Validated', [8, 5, 8, 8, 3], 'Single workspace that brings guidance, context and actions into one working surface.'),
  a(2, 'Guided Interaction Canvas', 'Experience', 'Agent Desktop', 'Capability', 'Mature', 5, 40, 6, 'Hybrid', 4, 'Medium', 'Validated', [5, 6, 5, 6, 5], 'Scripted interaction flows that overlap with the unified workspace.'),
  a(3, 'Customer Self-Service Portal', 'Experience', 'Digital Front Door', 'Capability', 'Mature', 7, 82, 4, 'Purchased', 3, 'Low', 'Validated', [3, 8, 3, 4, 6], 'Authenticated self-service for common requests and status tracking.'),
  a(4, 'Omnichannel Routing Engine', 'Engagement', 'Interaction Routing', 'Platform', 'Mature', 8, 88, 8, 'Hybrid', 7, 'High', 'Validated', [6, 7, 6, 8, 7], 'Skills-based routing and queue orchestration across all interaction channels.'),
  a(5, 'Conversation Messaging Gateway', 'Engagement', 'Channel Connectivity', 'Platform', 'Growth', 7, 65, 5, 'Purchased', 4, 'Medium', 'Validated', [3, 9, 3, 5, 7], 'Asynchronous messaging connectivity to external channels.'),
  a(6, 'Voice Interaction Gateway', 'Engagement', 'Channel Connectivity', 'Platform', 'Mature', 5, 70, 7, 'Purchased', 5, 'Medium', 'Validated', [2, 9, 3, 7, 8], 'Telephony and voice session handling; overlaps with messaging connectivity.'),
  a(7, 'Proactive Outreach Orchestrator', 'Engagement', 'Outbound Engagement', 'Capability', 'Emerging', 8, 35, 5, 'Built', 6, 'Medium', 'Partially Validated', [8, 4, 7, 6, 2], 'Event-triggered outbound engagement that anticipates customer needs.'),
  a(8, 'Knowledge Intelligence Hub', 'Knowledge', 'Knowledge Management', 'Platform', 'Growth', 9, 55, 5, 'Hybrid', 7, 'Medium', 'Validated', [7, 5, 6, 5, 4], 'Semantic knowledge retrieval with authoring workflow and governance.'),
  a(9, 'Unified Guidance Service', 'Knowledge', 'Knowledge Management', 'Capability', 'Mature', 6, 45, 6, 'Built', 4, 'Medium', 'Validated', [4, 6, 5, 6, 2], 'Rule-driven guidance delivery; functionally adjacent to the knowledge hub.'),
  a(10, 'Policy Content Repository', 'Knowledge', 'Content Store', 'Capability', 'Mature', 4, 50, 5, 'Purchased', 2, 'Low', 'Validated', [2, 8, 3, 4, 6], 'Controlled store for policy and procedure documents.'),
  a(11, 'Operational Workflow Engine', 'Operations', 'Workflow', 'Platform', 'Mature', 9, 85, 9, 'Built', 9, 'High', 'Validated', [9, 4, 9, 9, 2], 'Core business-logic engine that sequences every service workflow.'),
  a(12, 'Case Management Suite', 'Operations', 'Workflow', 'Platform', 'Mature', 7, 75, 8, 'Purchased', 6, 'High', 'Validated', [4, 8, 4, 8, 8], 'Case lifecycle tracking, escalation and resolution management.'),
  a(13, 'Workforce Planning Toolkit', 'Operations', 'Workforce Management', 'Capability', 'Mature', 6, 80, 4, 'Purchased', 2, 'Low', 'Validated', [2, 9, 2, 3, 6], 'Forecast-driven scheduling and capacity planning.'),
  a(14, 'Quality Assurance Analyzer', 'Operations', 'Quality Monitoring', 'Capability', 'Growth', 6, 48, 5, 'Hybrid', 3, 'Medium', 'Partially Validated', [4, 6, 4, 5, 5], 'Interaction sampling and scorecarding for service quality.'),
  a(15, 'AI Recommendation Engine', 'Intelligence', 'Decisioning AI', 'Platform', 'Emerging', 9, 30, 6, 'Built', 9, 'Medium', 'Partially Validated', [9, 3, 8, 6, 2], 'Next-best-action models that guide interactions in real time.'),
  a(16, 'Conversation Insight Analyzer', 'Intelligence', 'Interaction Analytics', 'Capability', 'Growth', 7, 52, 5, 'Hybrid', 5, 'Medium', 'Validated', [5, 6, 5, 5, 5], 'Topic, sentiment and intent mining across interactions.'),
  a(17, 'Predictive Demand Forecaster', 'Intelligence', 'Forecasting', 'Capability', 'Emerging', 6, 20, 4, 'Built', 3, 'Medium', 'Unvalidated', [5, 6, 4, 4, 2], 'Volume and demand prediction; benefit case not yet evidenced.'),
  a(18, 'Customer Context Platform', 'Data', 'Customer Context', 'Platform', 'Growth', 10, 70, 8, 'Built', 9, 'High', 'Validated', [9, 4, 9, 9, 2], 'Unified, real-time customer profile consumed by most other assets.'),
  a(19, 'Customer History Repository', 'Data', 'Customer Context', 'Shared Service', 'Mature', 6, 62, 6, 'Built', 4, 'Medium', 'Validated', [4, 6, 6, 7, 2], 'Historical interaction store that duplicates part of the context platform.'),
  a(20, 'Enterprise Reporting Datamart', 'Data', 'Reporting', 'Platform', 'Declining', 4, 55, 7, 'Purchased', 4, 'High', 'Validated', [2, 8, 3, 7, 7], 'Batch reporting datamart with shrinking user base.'),
  a(21, 'Service Orchestration Layer', 'Integration', 'Integration Fabric', 'Shared Service', 'Mature', 8, 90, 7, 'Hybrid', 6, 'High', 'Validated', [6, 6, 7, 9, 5], 'Synchronous service mediation connecting nearly every capability.'),
  a(22, 'Event Distribution Platform', 'Integration', 'Integration Fabric', 'Shared Service', 'Growth', 8, 68, 5, 'Hybrid', 5, 'Medium', 'Validated', [5, 7, 5, 6, 5], 'Asynchronous event backbone for near-real-time data movement.'),
  a(23, 'Partner API Gateway', 'Integration', 'API Management', 'Shared Service', 'Mature', 7, 77, 4, 'Purchased', 2, 'Low', 'Validated', [2, 9, 3, 3, 6], 'External API exposure, throttling and security.'),
  a(24, 'Legacy Reporting Service', 'Legacy', 'Reporting', 'Capability', 'Sunset', 2, 12, 8, 'Built', 3, 'High', 'Validated', [1, 3, 2, 6, 1], 'Pre-modernisation reporting service retained for a handful of users.'),
  a(25, 'Legacy Interaction Archive', 'Legacy', 'Interaction Archive', 'Capability', 'Sunset', 3, 18, 6, 'Purchased', 2, 'Critical', 'Validated', [1, 5, 2, 5, 8], 'Aging archive on unsupported infrastructure; compliance exposure rising.')
]

export type EdgeType = 'dependency' | 'integration'
export const DEMO_EDGES: [number, number, EdgeType][] = [
  [1, 4, 'dependency'], [1, 18, 'dependency'], [1, 8, 'dependency'], [1, 11, 'integration'], [2, 8, 'dependency'], [2, 4, 'dependency'],
  [3, 21, 'integration'], [3, 18, 'dependency'], [4, 5, 'integration'], [4, 6, 'integration'], [4, 21, 'dependency'], [4, 15, 'integration'],
  [5, 21, 'integration'], [6, 21, 'integration'], [7, 4, 'dependency'], [7, 18, 'dependency'], [7, 15, 'dependency'],
  [8, 10, 'dependency'], [8, 18, 'dependency'], [9, 10, 'dependency'], [9, 18, 'dependency'],
  [11, 21, 'dependency'], [11, 18, 'dependency'], [11, 12, 'integration'], [12, 21, 'dependency'], [12, 19, 'dependency'],
  [13, 4, 'dependency'], [14, 16, 'integration'], [14, 18, 'dependency'], [15, 18, 'dependency'], [15, 22, 'integration'],
  [16, 18, 'dependency'], [16, 22, 'integration'], [17, 18, 'dependency'], [17, 19, 'dependency'],
  [18, 21, 'dependency'], [18, 22, 'integration'], [19, 21, 'dependency'], [20, 18, 'dependency'], [20, 19, 'dependency'],
  [22, 21, 'integration'], [23, 21, 'dependency'], [24, 19, 'dependency'], [24, 20, 'integration'], [25, 6, 'dependency'], [25, 21, 'integration']
]

// Live edge list (mutated in place by loadPortfolio when a CSV is imported).
export const EDGES: [number, number, EdgeType][] = [...DEMO_EDGES]
