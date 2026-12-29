import { api } from '@/lib/api'

export type Verdict = 'SIGN' | 'FOLLOW' | 'PASS'

/** GET /observations: what a scout saw at the ground, sent by the mobile app. */
export interface Observation {
  id: number
  playerId?: number
  playerName: string
  matchLabel?: string
  seenAt: string
  technique?: number
  vision?: number
  physique?: number
  mental?: number
  speed?: number
  average?: number
  verdict: Verdict
  note?: string
  /** "x,y;x,y" in % of the pitch, attacking to the right. */
  zones?: string
  place?: string
  latitude?: number
  longitude?: number
  hasPhoto: boolean
  author: string
  mine: boolean
}

export const MARKS = [
  { key: 'technique', label: 'Technique' },
  { key: 'vision', label: 'Vision' },
  { key: 'physique', label: 'Physique' },
  { key: 'mental', label: 'Mental' },
  { key: 'speed', label: 'Vitesse' },
] as const

export const VERDICTS: Record<Verdict, string> = { SIGN: 'À recruter', FOLLOW: 'À revoir', PASS: 'Non retenu' }

export async function playerObservations(playerId: number): Promise<Observation[]> {
  return (await api.get<{ content: Observation[] }>('/observations', { params: { playerId, size: 20 } })).data.content
}

/** The photo needs the session, so an <img> cannot load it directly. The caller revokes the address. */
export async function photoAddress(id: number): Promise<string> {
  return URL.createObjectURL((await api.get<Blob>(`/observations/${id}/photo`, { responseType: 'blob' })).data)
}
