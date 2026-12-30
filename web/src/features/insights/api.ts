import { api } from '@/lib/api'

export interface FreshnessItem {
  key: string
  label: string
  description: string
  count: number
  detail: string
  lastUpdated: string | null
  cadence: string
}

export interface FreshnessReport {
  generatedAt: string
  sources: FreshnessItem[]
}

export interface QualityCheck {
  key: string
  label: string
  covered: number
  total: number
  pct: number
  hint: string
}

export interface QualityReport {
  generatedAt: string
  overallScore: number
  playerCount: number
  datasetCount: number
  averageDatasetScore: number | null
  checks: QualityCheck[]
}

export async function getFreshness(): Promise<FreshnessReport> {
  return (await api.get<FreshnessReport>('/insights/freshness')).data
}

export async function getQuality(): Promise<QualityReport> {
  return (await api.get<QualityReport>('/insights/quality')).data
}
