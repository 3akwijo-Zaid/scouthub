const POSITIONS: Record<string, string> = {
  attack: 'Attaquants',
  midfield: 'Milieux',
  defender: 'Défenseurs',
  goalkeeper: 'Gardiens',
}

const POSITION: Record<string, string> = {
  attack: 'Attaquant',
  midfield: 'Milieu',
  defender: 'Défenseur',
  goalkeeper: 'Gardien',
}

export function positionsLabel(p: string): string {
  return POSITIONS[p.toLowerCase()] ?? p
}

export function positionLabel(p?: string): string | undefined {
  return p ? POSITION[p.toLowerCase()] ?? p : undefined
}

/** 5 359 500 000 → "5,36 Md€", 12 500 000 → "12,5 M€", 800 000 → "800 k€" */
export function money(value?: number): string {
  if (value == null) return '–'
  if (value >= 1e9) return `${(value / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Md€`
  if (value >= 1e6) {
    const m = value / 1e6
    return `${m.toLocaleString('fr-FR', { maximumFractionDigits: m < 10 ? 1 : 0 })} M€`
  }
  return `${Math.round(value / 1000).toLocaleString('fr-FR')} k€`
}

export function num(value?: number, digits = 0): string {
  if (value == null) return '–'
  return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function monthYear(iso?: string): string {
  if (!iso) return '–'
  const d = new Date(iso)
  return d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
}
