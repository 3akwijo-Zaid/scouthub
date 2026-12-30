/** Plain-language definitions of the numbers and ideas shown across ScoutHub. */
export interface GlossaryEntry {
  key: string
  label: string
  short: string
  definition: string
  formula?: string
  group: 'Statistiques' | 'Valeur et contrat' | 'Méthode'
}

export const GLOSSARY: GlossaryEntry[] = [
  { key: 'goalsP90', label: 'Buts par 90', group: 'Statistiques', short: 'Buts marqués rapportés à 90 minutes jouées.',
    definition: 'Nombre de buts marqués ramené à 90 minutes jouées. Cela permet de comparer un titulaire et un remplaçant sur la même base.', formula: 'buts ÷ minutes × 90' },
  { key: 'assistsP90', label: 'Passes décisives par 90', group: 'Statistiques', short: 'Passes ayant mené directement à un but.',
    definition: 'Passes décisives ramenées à 90 minutes. Le total dépend aussi de la qualité des finisseurs : à croiser avec les xG.', formula: 'passes décisives ÷ minutes × 90' },
  { key: 'xgP90', label: 'xG par 90', group: 'Statistiques', short: 'Qualité des occasions créées ou cadrées.',
    definition: 'Buts attendus : la probabilité qu’une frappe devienne un but, selon sa position et sa situation. Un écart positif et durable entre buts et xG peut signaler une réussite au-dessus de la moyenne.', formula: 'somme des xG des frappes ÷ minutes × 90' },
  { key: 'progPassesP90', label: 'Passes progressives par 90', group: 'Statistiques', short: 'Passes qui font avancer le ballon vers le but adverse.',
    definition: 'Passes qui rapprochent significativement le ballon du but adverse par rapport à la position de départ, ou qui atteignent la surface.', formula: 'passes progressives ÷ minutes × 90' },
  { key: 'progCarriesP90', label: 'Conduites progressives par 90', group: 'Statistiques', short: 'Courses balle au pied vers l’avant.',
    definition: 'Actions où le joueur avance significativement avec le ballon vers le but adverse. Mesure la capacité à casser une ligne en portant le ballon.', formula: 'conduites progressives ÷ minutes × 90' },
  { key: 'tacklesP90', label: 'Tacles par 90', group: 'Statistiques', short: 'Tacles réussis ou tentés, ramenés à 90 minutes.',
    definition: 'Tacles effectués par le joueur. Un nombre élevé peut aussi refléter une équipe qui défend bas : à lire avec le poste et le contexte.', formula: 'tacles ÷ minutes × 90' },
  { key: 'interceptionsP90', label: 'Interceptions par 90', group: 'Statistiques', short: 'Ballons coupés dans la passe adverse.',
    definition: 'Interceptions de passes adverses ramenées à 90 minutes. Complète les tacles pour juger le volume défensif.', formula: 'interceptions ÷ minutes × 90' },
  { key: 'dribblesP90', label: 'Dribbles réussis par 90', group: 'Statistiques', short: 'Éliminations balle au pied réussies.',
    definition: 'Dribbles réussis : situations où le joueur élimine un adversaire en gardant le contrôle du ballon.', formula: 'dribbles réussis ÷ minutes × 90' },
  { key: 'minutes', label: 'Minutes jouées', group: 'Statistiques', short: 'Temps de jeu total cette saison.',
    definition: 'Temps de jeu cumulé. En dessous de 450 minutes, les statistiques par 90 sont considérées comme trop instables pour comparer.' },
  { key: 'per90', label: 'Par 90 minutes', group: 'Statistiques', short: 'Ramène une statistique à une durée de match complète.',
    definition: 'Les totaux bruts favorisent ceux qui jouent plus. Toutes les statistiques de performance sont divisées par les minutes puis multipliées par 90.', formula: 'valeur ÷ minutes jouées × 90' },
  { key: 'percentile', label: 'Percentile', group: 'Méthode', short: 'Rang du joueur parmi ses pairs, de 1 à 100.',
    definition: '« Devant 82 % des joueurs comparés » signifie que 82 % des joueurs du même poste font moins bien sur ce critère. Les pairs se limitent au même poste, avec au moins 450 minutes.' },
  { key: 'marketValue', label: 'Valeur marchande', group: 'Valeur et contrat', short: 'Valeur de référence sur le marché.',
    definition: 'Valeur estimée du joueur sur le marché (Transfermarkt), utilisée comme point de comparaison avec notre juste valeur.' },
  { key: 'fairValue', label: 'Juste valeur', group: 'Valeur et contrat', short: 'Notre estimation, à comparer au prix demandé.',
    definition: 'Estimation du modèle ScoutHub à partir de l’âge, des statistiques, du poste et du championnat. Elle se trompe souvent d’un tiers : nous l’affichons donc comme une fourchette, de la moitié au double. Salaire et indemnités ne sont pas compris.' },
  { key: 'valueGap', label: 'Écart à la juste valeur', group: 'Valeur et contrat', short: 'Écart entre juste valeur et valeur marchande, en %.',
    definition: 'Nous ne parlons de joueur sous-évalué ou surévalué que si la valeur marchande sort de la fourchette : moins de la moitié, ou plus du double de notre estimation.', formula: '(juste valeur − valeur marchande) ÷ valeur marchande × 100' },
  { key: 'contract', label: 'Fin de contrat', group: 'Valeur et contrat', short: 'Date de fin du contrat en cours.',
    definition: 'Un contrat qui se termine dans moins de 18 mois est une fenêtre de négociation : le club vendeur a moins de levier.' },
  { key: 'exposure', label: 'Au moins 450 minutes', group: 'Méthode', short: 'Seuil de fiabilité des statistiques.',
    definition: 'En dessous de 450 minutes (environ cinq matchs complets), les chiffres par 90 bougent trop pour être comparés sérieusement. Ces joueurs restent visibles dans la recherche.' },
  { key: 'twin', label: 'Statistical Twin', group: 'Méthode', short: 'Le joueur au profil statistique le plus proche.',
    definition: 'Le Statistical Twin compare les rangs du joueur cible à ceux de tous les joueurs du même poste sur huit statistiques par 90 minutes. Le score (0 à 100) retire des points pour chaque écart et pour un poste voisin.' },
  { key: 'mission', label: 'Mission de remplacement', group: 'Méthode', short: 'Partir d’un joueur qui part et trouver ses remplaçants.',
    definition: 'La Mission classe des profils proches du joueur sortant en tenant compte du budget, de l’âge et des Statistical Twins. Chaque proposition est explicable.' },
  { key: 'galaxy', label: 'Player Galaxy', group: 'Méthode', short: 'Carte des styles de jeu.',
    definition: 'Chaque point est un joueur placé selon ses statistiques par 90 minutes (projection UMAP). Les zones sont trouvées automatiquement (HDBSCAN). La distance compte ; haut et bas ne veulent rien dire.' },
  { key: 'pipeline', label: 'Pipeline de recrutement', group: 'Méthode', short: 'Où en est chaque cible dans votre shortlist.',
    definition: 'Statuts : À surveiller, Contacté, En négociation, Signé, Écarté. La priorité et les tags permettent de trier et de filtrer la shortlist.' },
  { key: 'zones', label: 'Zones', group: 'Méthode', short: 'Groupes de joueurs qui se ressemblent sur la carte.',
    definition: 'Sur le Player Galaxy, les zones rassemblent les joueurs dont les profils statistiques sont proches. Leur nom vient des statistiques dominantes du groupe.' },
]

export const glossaryByKey = new Map(GLOSSARY.map((g) => [g.key, g]))
