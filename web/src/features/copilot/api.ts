import { api } from '@/lib/api'

export interface ReportSummary {
  id: number
  title: string
  playerId?: number | null
  chunks: number
  createdAt: string
  authorEmail?: string | null
  updatedAt?: string | null
}

export interface ReportDetail extends ReportSummary {
  body: string
}

export interface ReportCreated {
  id: number
  title: string
  playerId?: number | null
  chunks: number
}

export interface ReportPage {
  content: ReportSummary[]
  totalItems: number
  page: number
  pageSize: number
}

export interface CopilotSource {
  rank: number
  reportId: number
  title: string
  playerId?: number | null
  score: number
  excerpt: string
}

export interface CopilotAnswer {
  answer: string
  sources: CopilotSource[]
}

const RECENT_REPORTS_SIZE = 50

export async function listReports(q?: string, playerId?: number): Promise<ReportPage> {
  const params: Record<string, string | number> = { page: 0, size: RECENT_REPORTS_SIZE }
  if (q?.trim()) params.q = q.trim()
  if (playerId) params.playerId = playerId
  const { data } = await api.get<ReportPage>('/reports', { params })
  return data
}

export async function getReport(id: number): Promise<ReportDetail> {
  const { data } = await api.get<ReportDetail>(`/reports/${id}`)
  return data
}

export async function askCopilot(question: string, playerId?: number): Promise<CopilotAnswer> {
  const { data } = await api.post<CopilotAnswer>('/copilot/ask', { question, playerId })
  return data
}

export interface CopilotProvider {
  provider: string
  groqAvailable: boolean
}

export async function getCopilotProvider(): Promise<CopilotProvider> {
  const { data } = await api.get<CopilotProvider>('/copilot/provider')
  return data
}

export async function setCopilotProvider(provider: string): Promise<CopilotProvider> {
  const { data } = await api.post<CopilotProvider>('/copilot/provider', { provider })
  return data
}

export async function createReport(title: string, body: string, playerId?: number): Promise<ReportCreated> {
  const { data } = await api.post<ReportCreated>('/reports', { title, body, playerId })
  return data
}

export async function updateReport(id: number, title: string, body: string, playerId?: number): Promise<ReportCreated> {
  const { data } = await api.put<ReportCreated>(`/reports/${id}`, { title, body, playerId })
  return data
}

export async function deleteReport(id: number): Promise<void> {
  await api.delete(`/reports/${id}`)
}
