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
  { value: 'SCOUT', role: 'Scout', title: 'Il voit les matchs.', does: 'Il écrit ses rapports, compare un joueur observé à la base et propose des noms.', start: { to: '/copilot?ecrire=1', label: 'Écrire un rapport' } },
  { value: 'RECRUITER', role: 'Recruteur', title: 'Il doit remplacer un départ.', does: 'Il lance une mission, fixe le budget, classe les candidats et prépare la décision.', start: { to: '/mission', label: 'Lancer une mission' } },
  { value: 'ANALYST', role: 'Analyste', title: 'Il apporte les données.', does: 'Il importe des cohortes, contrôle leur qualité et compare clubs et championnats.', start: { to: '/datasets', label: 'Ouvrir les cohortes' } },
  { value: 'ADMIN', role: 'Admin', title: 'Il ouvre les portes.', does: 'Il attribue les rôles et active ou suspend les comptes. Il a aussi accès à tout le reste.', start: { to: '/admin/users', label: 'Gérer les comptes' } },
]

export const missionOf = (role: Role) => MISSIONS.find((m) => m.value === role)!
