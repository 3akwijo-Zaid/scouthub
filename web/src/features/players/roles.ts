/** Detailed roles and where they stand on the pitch (see src/ui/Pitch.tsx for the coordinates). */
export type Line = 'Goalkeeper' | 'Defender' | 'Midfield' | 'Attack'

export interface RoleSpot {
  role: string
  line: Line
  /** Usual French abbreviation. */
  short: string
  x: number
  y: number
}

export const ROLE_SPOTS: RoleSpot[] = [
  { role: 'Goalkeeper', line: 'Goalkeeper', short: 'GB', x: 8, y: 50 },
  { role: 'Left-Back', line: 'Defender', short: 'DG', x: 27, y: 15 },
  { role: 'Centre-Back', line: 'Defender', short: 'DC', x: 22, y: 50 },
  { role: 'Right-Back', line: 'Defender', short: 'DD', x: 27, y: 85 },
  { role: 'Defensive Midfield', line: 'Midfield', short: 'MDF', x: 38, y: 50 },
  { role: 'Left Midfield', line: 'Midfield', short: 'MG', x: 53, y: 15 },
  { role: 'Central Midfield', line: 'Midfield', short: 'MC', x: 53, y: 50 },
  { role: 'Right Midfield', line: 'Midfield', short: 'MD', x: 53, y: 85 },
  { role: 'Attacking Midfield', line: 'Midfield', short: 'MO', x: 67, y: 50 },
  { role: 'Left Winger', line: 'Attack', short: 'AG', x: 79, y: 15 },
  { role: 'Second Striker', line: 'Attack', short: 'SA', x: 80, y: 50 },
  { role: 'Right Winger', line: 'Attack', short: 'AD', x: 79, y: 85 },
  { role: 'Centre-Forward', line: 'Attack', short: 'BU', x: 93, y: 50 },
]

export const LINES: { line: Line; label: string }[] = [
  { line: 'Goalkeeper', label: 'Gardiens' },
  { line: 'Defender', label: 'Défense' },
  { line: 'Midfield', label: 'Milieu' },
  { line: 'Attack', label: 'Attaque' },
]

export const rolesOf = (line: string) => ROLE_SPOTS.filter((s) => s.line === line).map((s) => s.role)

export const spotFor = (role?: string | null) => ROLE_SPOTS.find((s) => s.role.toLowerCase() === role?.toLowerCase())
