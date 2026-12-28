import { api } from '@/lib/api'

export interface ReportSummary {
  id: number
  title: string
  playerId?: number | null
  chunks: number
  createdAt: string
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

export async function listReports(): Promise<ReportPage> {
  const { data } = await api.get<ReportPage>('/reports', { params: { page: 0, size: RECENT_REPORTS_SIZE } })
  return data
}

export async function getReport(id: number): Promise<ReportDetail> {
  const { data } = await api.get<ReportDetail>(`/reports/${id}`)
  return data
}

export async function askCopilot(question: string): Promise<CopilotAnswer> {
  const { data } = await api.post<CopilotAnswer>('/copilot/ask', { question })
  return data
}

export async function createReport(title: string, body: string, playerId?: number): Promise<ReportCreated> {
  const { data } = await api.post<ReportCreated>('/reports', { title, body, playerId })
  return data
}
