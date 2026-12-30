import type { Role } from './types'

/** The four accounts, in one place: public page, sign-up and home. What each may do is enforced by the API. */
export interface MissionInfo {
  value: Role
  role: string
  title: string
  does: string
  /** Where this person usually starts. */
  start: { to: string; label: string }
}

export const MISSIONS: MissionInfo[] = [
  { value: 'SCOUT', role: 'Scout', title: 'Il aime le foot, et il a l’œil.', does: 'Il part d’une star, trouve le jeune qui joue comme lui, le suit avant tout le monde et va le voir au stade.', start: { to: '/talents', label: 'Les moins de 18 ans' } },
  { value: 'RECRUITER', role: 'Recruteur', title: 'Il cherche pour son club.', does: 'Il envoie les scouts voir les jeunes, compare les candidats et prépare la décision.', start: { to: '/mission', label: 'Lancer une mission' } },
  { value: 'ANALYST', role: 'Analyste', title: 'Il apporte les données.', does: 'Il importe des cohortes, contrôle leur qualité et compare clubs et championnats.', start: { to: '/datasets', label: 'Ouvrir les cohortes' } },
  { value: 'ADMIN', role: 'Admin', title: 'Il ouvre les portes.', does: 'Il attribue les rôles et active ou suspend les comptes. Il a aussi accès à tout le reste.', start: { to: '/admin/users', label: 'Gérer les comptes' } },
]

export const missionOf = (role: Role) => MISSIONS.find((m) => m.value === role)!
