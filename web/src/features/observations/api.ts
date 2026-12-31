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

export type MarkKey = (typeof MARKS)[number]['key']
export type MarkSet = Partial<Record<MarkKey, number>>

/** GET /observations/marks: one vote per person. `others` leaves me out. */
export interface PlayerMarks {
  voters: number
  others: MarkSet
  mine: MarkSet
}

export async function playerMarks(playerId: number): Promise<PlayerMarks> {
  return (await api.get<PlayerMarks>('/observations/marks', { params: { playerId } })).data
}

/** Note of the demonstration accounts (infra/demo/avis.sql). */
const DEMO = 'Avis de démonstration'

/** Is there more in it than five marks? Marks alone are already in the average. */
export function worthReading(o: Observation): boolean {
  return o.note !== DEMO && Boolean(o.note || o.zones || o.hasPhoto || o.matchLabel || o.place || o.average == null)
}

export const VERDICTS: Record<Verdict, string> = { SIGN: 'À recruter', FOLLOW: 'À revoir', PASS: 'Non retenu' }

export async function playerObservations(playerId: number): Promise<Observation[]> {
  return (await api.get<{ content: Observation[] }>('/observations', { params: { playerId, size: 20 } })).data.content
}

/** The photo needs the session, so an <img> cannot load it directly. The caller revokes the address. */
export async function photoAddress(id: number): Promise<string> {
  return URL.createObjectURL((await api.get<Blob>(`/observations/${id}/photo`, { responseType: 'blob' })).data)
}

export interface NewObservation {
  playerId: number
  playerName: string
  matchLabel?: string
  verdict: Verdict
  note?: string
  technique?: number
  vision?: number
  physique?: number
  mental?: number
  speed?: number
}

export async function sendObservation(o: NewObservation): Promise<Observation> {
  return (await api.post<Observation>('/observations', { ...o, clientId: newId(), seenAt: new Date().toISOString() })).data
}

/** Random UUID. crypto.randomUUID is missing when the page is opened by the address of the computer on the local network. */
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = [...b].map((v) => v.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}
