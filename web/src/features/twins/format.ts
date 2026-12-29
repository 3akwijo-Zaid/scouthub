import { num } from '@/lib/format'

export { money, playerLine as subtitle, roleLabel } from '@/lib/format'

export function decimal(value: number | undefined, digits = 2): string {
  return num(value, digits)
}

export function ordinalPercentile(p: number): string {
  const n = Math.round(p)
  return n <= 1 ? `${n}er` : `${n}e`
}

/** "5 fois moins cher", "30 % plus cher" or nothing when the values are close or unknown. */
export function valueVerdict(ratio?: number): { text: string; cheaper: boolean } | undefined {
  if (ratio == null || ratio <= 0) return undefined
  if (ratio <= 0.8) {
    const times = 1 / ratio
    return { text: times >= 1.95 ? `${Math.round(times)} fois moins cher` : `${Math.round((1 - ratio) * 100)} % moins cher`, cheaper: true }
  }
  if (ratio >= 1.25) {
    return { text: ratio >= 1.95 ? `${Math.round(ratio)} fois plus cher` : `${Math.round((ratio - 1) * 100)} % plus cher`, cheaper: false }
  }
  return undefined
}
