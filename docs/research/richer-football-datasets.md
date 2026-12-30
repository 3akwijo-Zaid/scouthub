# Des jeux de données football plus riches pour ScoutHub

> Recherche menée le 30 décembre 2026 pour le projet ScoutHub (Tanger, Maroc).
> Objet : identifier les sources de données capables d’enrichir la base actuelle, chiffrer
> leur coût et leur effort d’intégration, et proposer une feuille de route réaliste.

## 1. Point de départ

La base ScoutHub actuelle contient les joueurs de **5 championnats européens sur la saison
2024-25** (environ 1 800 joueurs, 96 clubs), importés depuis Transfermarkt (identité, valeur
marchande, contrat, poste, pied fort, taille) et FBref (statistiques par 90 minutes : buts,
passes décisives, xG, passes progressives, conduites progressives, dribbles, tacles,
interceptions). Les données sont complétées par les **photos**, les **observations terrain**
et les **rapports de scouting** rédigés dans l’application.

Limites constatées, qui motivent cette recherche :

1. **Pas de statistiques de gardiens** (142 gardiens sans arrêts, buts évités ni sorties).
2. **Une seule saison**, sans historique ni progression.
3. **Cinq ligues seulement**, aucune compétition africaine ni championnat marocain.
4. **Pas de contexte d’équipe** (style de jeu, possessions, adversaire, minute de jeu).
5. **Pas de données de blessures, de salaires ni de minutes par compétition**.
6. **Événements et vidéo absents** : impossible de vérifier une action ou de calculer des
   métriques avancées (pressing, portée de passe, zones de récupération).

## 2. Critères d’évaluation

| Critère | Ce que l’on cherche |
| --- | --- |
| Couverture | Ligues, saisons, joueurs et compétitions (Europe, Afrique, jeunes) |
| Profondeur | Statistiques par match, événements, tracking, salaires, blessures |
| Licence | Usage commercial ou académique autorisé, attribution, rediffusion |
| Coût | Gratuit, freemium, abonnement, contrat entreprise |
| Intégration | API/CSV stable, identifiants reliables, effort d’ETL |
| Pérennité | Source maintenue, documentation, risque juridique faible |

## 3. Panorama des sources

### 3.1 Sources ouvertes ou gratuites

| Source | Contenu | Couverture | Licence / conditions | Coût | Effort | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **StatsBomb Open Data** (GitHub) | Événements 360 (positions), compositions, xG, passes, tirs | Compétitions choisies : Coupes du monde, Euro, Liga, Premier League, Ligue 1, Champions League (saisons éparses), NWSL, etc. | Licence ouverte StatsBomb (à vérifier à chaque mise à jour ; usage non commercial/attribution selon les données) | Gratuit | Moyen : JSON riche, schéma à modéliser | **Oui, prioritaire** pour les événements et les gardiens sur les compétitions couvertes |
| **Football-data.co.uk** | Résultats, buts, corners, cartons, tirs cadrés, cotes des bookmakers | Grandes ligues européennes depuis 1993, divisions inférieures anglaises, ~22 pays | Fichiers CSV publics ; conditions d’utilisation à respecter (attribution, usage) | Gratuit | Faible : CSV propre | **Oui** pour le contexte d’équipe et l’historique de résultats |
| **Understat** (via endpoints publics) | xG, xA, tirs, passes clés par match et par joueur | 5 grands championnats + RFPL, saisons 2014-présent | Pas d’API officielle ; conditions du site à respecter, scraping à limiter | Gratuit | Moyen : extraction fragile | **Oui encadré** : compléter xG/xA historiques, avec cache et accord préalable |
| **Fantasy Premier League API** | Minutes, buts, passes, points, prix, propriété | Premier League uniquement, saison en cours | API publique non officielle, conditions à vérifier | Gratuit | Faible | **Optionnel** : démo temps réel, pas de généralisation |
| **OpenFootball** / **football-data.org** | Résultats, calendriers, compétitions | Mondial, coupes, grandes ligues | Diverses licences ouvertes ; football-data.org a un palier gratuit | Gratuit (limité) | Faible | **Optionnel** pour calendriers et compétitions |
| **Kaggle** (datasets football) | Multiples fichiers historiques, parfois scrapés | Variable | Licence propre à chaque dataset (souvent CC0/CC BY, parfois inconnue) | Gratuit | Variable | **Non prioritaire** : qualité et licence incertaines, doublons avec les sources ci-dessus |
| **FBref** (Sports Reference) | Statistiques avancées très riches : xG, xA, passes progressives, défense, gardiens, historique | 5 grands championnats, dizaines d’autres depuis 2017 | Scraping encadré par Sports Reference (limites de requêtes, pas de redistribution) ; usage commercial soumis à accord | Gratuit sous conditions | Faible car **déjà utilisée** | **Conserver** avec cache et attribution ; ne pas automatiser à outrance |
| **Transfermarkt** | Valeurs, transferts, contrats, effectifs, blessures, historique | Mondial, toutes divisions | Scraping historiquement toléré mais non autorisé contractuellement ; identifiants déjà utilisés | Gratuit sous conditions | Faible car **déjà utilisée** | **Conserver** ; ne pas republier les données en dehors de l’application |
| **Sofascore** / **FotMob** | Notes, statistiques par match, compositions, événements | Mondial | API non publiques, conditions d’utilisation strictes | Gratuit non autorisé | Élevé (juridique) | **Éviter** en production |
| **CIES Football Observatory** | Valeurs, scouting, âges, minutes, performances | Mondial, rapports | Publications gratuites et rapports payants, rediffusion limitée | Gratuit/abonnement | Moyen | **Complément** pour benchmark de valeur |

### 3.2 Sources commerciales (API ou contrats)

| Source | Contenu | Couverture | Licence | Coût indicatif | Effort | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **API-Football** (API-Sports) | Fixtures, compositions, événements, statistiques joueurs, blessures, trophées, ~1 100 ligues | Mondial, dont championnats africains et marocains | Abonnement API, redistribution limitée | Palier gratuit ~100 requêtes/jour ; payant ~20-40 $/mois (à confirmer) | Faible à moyen : API REST stable | **Oui, phase 1** : couverture africaine, gardiens, blessures, historique |
| **Sportmonks** | Données enrichies, xG, compositions, événements, cotes, ~2 500 ligues | Mondial | Abonnement, plan entreprise | ~100-500 €/mois selon plan | Moyen : API riche et documentée | **Alternative sérieuse** à API-Football |
| **Wyscout** (Hudl) | Scouting vidéo, événements, statistiques avancées, rapports | Mondial, 100+ pays | Licence entreprise par poste | Plusieurs milliers d’€/an | Élevé : API, vidéo, mapping | **Oui, phase 3** pour un club professionnel |
| **Stats Perform / Opta** | Événements, xG, tracking, données temps réel | Mondial, grands championnats | Contrat entreprise | Plusieurs dizaines de milliers d’€/an | Élevé | **Hors portée** d’un projet étudiant ; à viser plus tard |
| **SkillCorner** | Tracking vidéo, courses à haute intensité, pressing | ~50 ligues | Contrat entreprise | Élevé | Élevé : flux temps réel | **Phase 3** si besoin de données physiques/tactiques |
| **Impect** | Pressing, pack passing, dangers | Grandes ligues | Contrat entreprise | Élevé | Élevé | **Optionnel** pour le modèle tactique |
| **Capology** | Salaires par joueur et par club | 5 grands championnats + championnats majeurs | Abonnement, rediffusion encadrée | ~50-150 €/mois | Faible : tables simples | **Oui, phase 2** pour l’analyse coût/valeur |
| **CIES / académique** | Échantillons, valeurs, indicateurs de performance | Mondial | Accords de recherche | Variable | Moyen | **Ponctuel** pour études |

## 4. Ce que chaque apport débloque dans ScoutHub

| Données | Nouvelles fonctionnalités |
| --- | --- |
| Événements StatsBomb / Opta | Heatmaps, zones de récupération, passes progressives vérifiables, xG cumulé, actions défensives, gardiens (arrêts, sorties) |
| Football-data.co.uk | Historique des résultats, forme d’équipe, contexte de ligue, force de l’adversaire, comparaison domicile/extérieur |
| Understat / FBref historique | Courbes de progression, régularité saison par saison, âge-prime, comparaison de profils dans le temps |
| API-Football / Sportmonks | Couverture africaine (Botola, CAN, CAF), blessures et disponibilité, calendrier, compositions, gardiens |
| Capology | Ratio salaire / juste valeur, poids salarial par poste, analyse de recrutement budgétaire |
| Wyscout / SkillCorner | Vidéo indexée par événement, validations terrain, données physiques et tactiques |

## 5. Risques juridiques et bonnes pratiques

1. **Licences à vérifier avant ingestion** : consigner pour chaque source la licence, la date
   de consultation et les restrictions dans un registre (`docs/research/licences.md`), et
   afficher la provenance dans la page Qualité des données.
2. **Données personnelles** : les données sportives publiques restent des données personnelles
   (RGPD/loi 09-08 au Maroc). Prévoir une base légale, la minimisation, la durée de conservation
   et un droit d’accès/rectification.
3. **Scraping** : privilégier les fichiers officiels et API ; limiter la fréquence, mettre en
   cache, respecter `robots.txt` et les conditions d’utilisation. Pour Understat et Sofascore,
   demander un accord écrit ou utiliser une API autorisée.
4. **Redistribution** : ne jamais exposer publiquement une API qui recopie une source
   commerciale ; conserver les données en interne et n’afficher que des agrégats.
5. **Attribution** : mentionner les sources sur les fiches et dans les exports.

## 6. Recommandation : feuille de route en trois phases

### Phase 0 — Ouverte et gratuite (1 à 2 sprints, coût 0 €)

- **StatsBomb Open Data** : importer les événements des compétitions disponibles pour
  calculer les métriques avancées, les zones de jeu et les statistiques gardiens.
- **Football-data.co.uk** : ingérer les résultats historiques des 5 ligues actuelles (et de la
  Botola si publiée) pour la forme d’équipe et le contexte de match.
- **Understat** : compléter les séries xG/xA par saison avec un cache respectueux.
- **Étendre la base actuelle** : saisons 2022-23, 2023-24, 2024-25 depuis FBref/Transfermarkt.

### Phase 1 — API commerciale accessible (2 à 3 sprints, ~20 à 100 €/mois)

- **API-Football** (ou Sportmonks) : couverture mondiale, championnat marocain, coupes
  africaines, blessures, calendrier, gardiens, historiques.
- **Capology** : salaires pour l’analyse coût/valeur.
- Ajouter dans l’application une page **Qualité et fraîcheur** par source (déjà en place) et
  un modèle de données `player_match_stats`, `team_match_stats`, `injuries`, `salaries`.

### Phase 2 — Professionnalisation (si ScoutHub devient un outil de club)

- **Wyscout** pour le scouting vidéo et les événements experts, ou **Opta** pour des données
  de diffusion ; **SkillCorner** si le besoin physique/tactique se confirme.
- Contrats, SLA, formation des scouts à la vidéo indexée par événement.

## 7. Modèle de données cible

```
competitions(id, name, country, level, source)
seasons(id, competition_id, label, start_date, end_date)
teams(id, name, competition_id, source, external_ids)
players(id, source_id, transfermarkt_id, name, ...)        -- table existante enrichie
player_seasons(player_id, season_id, minutes, goals, xg, ...) -- existe déjà
player_match_stats(player_id, match_id, minutes, goals, assists, xg, xa,
                   progressive_passes, tackles, interceptions, saves, ...)
team_match_stats(match_id, team_id, possession, shots, xg, pressing, ...)
events(id, match_id, player_id, minute, type, x, y, end_x, end_y, outcome, source)
injuries(player_id, start_date, expected_return, body_part, source)
salaries(player_id, season_id, club_id, gross_annual, currency, source)
data_sources(key, label, licence, url, last_synced_at, cadence)
```

Points d’attention : clé de jointure par **identifiant source + nom normalisé + date de
naissance** (les identifiants Transfermarkt ≠ FBref ≠ StatsBomb), versionner les imports,
et tester chaque import avec le contrôle qualité automatique (complétude, unicité, types,
cohérence des minutes).

## 8. Estimation d’effort

| Action | Effort | Prérequis |
| --- | --- | --- |
| Ingestion StatsBomb Open Data (événements + métriques) | 5-8 jours | Modèle match/événements, parser JSON |
| Ingestion Football-data.co.uk | 2-3 jours | Modèle résultats/équipes |
| Enrichissement historique FBref/Understat | 3-5 jours | Mapping saisons, cache |
| Intégration API-Football (gardiens, blessures, calendrier, Botola) | 5-10 jours | Clé API, quota, mapping ligues |
| Salaires Capology | 2-4 jours | Licence, mapping joueurs |
| Wyscout / SkillCorner | 4-6 semaines | Contrat, infrastructure vidéo |

## 9. Conclusion

Pour un coût nul et un effort raisonnable, **StatsBomb Open Data + Football-data.co.uk +
l’extension FBref/Transfermarkt sur trois saisons** apportent déjà l’essentiel : événements,
gardiens, historique, contexte d’équipe. L’abonnement à **API-Football** (ou Sportmonks) ouvre
ensuite la couverture mondiale et africaine, les blessures et le championnat marocain pour
moins de 100 €/mois. Les données vidéo et tracking professionnelles (Wyscout, Opta,
SkillCorner) ne se justifient qu’une fois ScoutHub utilisé par un club avec un budget dédié.

### Sources consultées (décembre 2026)

- StatsBomb Open Data — github.com/statsbomb/open-data
- Football-data.co.uk — football-data.co.uk
- Understat — understat.com
- FBref — fbref.com
- Transfermarkt — transfermarkt.com
- API-Football — api-football.com
- Sportmonks — sportmonks.com
- Wyscout — wyscout.com
- Stats Perform / Opta — statsperform.com
- SkillCorner — skillcorner.com
- Impect — impect.com
- Capology — capology.com
- CIES Football Observatory — football-observatory.com
- football-data.org — football-data.org
