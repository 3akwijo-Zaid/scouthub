import type { Grade } from './types'

/** The grade in words; it is about the file, never about the players in it. */
export const QUALITY: Record<Grade, { label: string; tone: 'up' | 'neutral' | 'warn' | 'down' }> = {
  A: { label: 'Très bon fichier', tone: 'up' },
  B: { label: 'Bon fichier', tone: 'neutral' },
  C: { label: 'À vérifier', tone: 'warn' },
  D: { label: 'Peu fiable', tone: 'down' },
}
