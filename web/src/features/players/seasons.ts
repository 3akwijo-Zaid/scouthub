import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

/** GET /seasons: which seasons the base holds. No page writes a season down any more. */
export interface SeasonList {
  /** The one being played; null while none is loaded. */
  current: string | null
  /** The one described by the per-90 profiles. */
  stats: string | null
  available: string[]
}

/** "2026-27" as it is read: 2026–27. */
export const seasonLabel = (season: string) => season.replace('-', '–')

let asked: Promise<SeasonList> | null = null
const ask = () => (asked ??= api.get<SeasonList>('/seasons').then((r) => r.data).catch((e: unknown) => { asked = null; throw e }))

/** Season of the figures on the page, ready to be written; empty until it is known. */
export function useStatsSeason(): string {
  const [label, setLabel] = useState('')
  useEffect(() => {
    let live = true
    ask().then((s) => live && s.stats && setLabel(seasonLabel(s.stats))).catch(() => undefined) // the sentence then goes without it
    return () => { live = false }
  }, [])
  return label
}
