# Jeux de données

| Fichier | Saison | Lignes | Colonnes | Contenu |
|---|---|---:|---:|---|
| `processed/players_clean.csv` | 2024-25 | 1 797 | 25 | Un joueur par ligne : identité, club, contrat, valeur marchande et statistiques par 90 minutes |
| `season/fbref_2026_27.csv` | 2026-27, copie du 29/12/2026 | 2 395 | 53 | Une ligne par joueur et par club, voir [`season/README.md`](season/README.md) |

## `players_clean.csv`

Il couvre les 96 clubs des cinq grands championnats européens. La date de référence est le 30/06/2025.

- Sources : tables Transfermarkt pour l'identité, le contrat et la valeur, export FBref 2024-25 pour les statistiques. Les empreintes des fichiers d'origine sont dans [`reports/source_manifest.json`](../reports/source_manifest.json). Leurs adresses de téléchargement n'ont pas été enregistrées.
- Préparation : [`notebooks/01_preparation.ipynb`](../notebooks/01_preparation.ipynb). Seuls les joueurs ayant au moins 450 minutes de jeu et reliés entre les deux sources sont gardés.

| Colonne | Description |
|---|---|
| `player_id` | Identifiant Transfermarkt, unique |
| `name`, `birth_date`, `age` | Nom, date de naissance, âge au 30/06/2025 |
| `position`, `sub_position`, `foot`, `height` | Ligne, poste précis, pied fort, taille en cm |
| `nationality`, `country_of_birth` | Nationalité et pays de naissance |
| `club_id`, `club`, `league` | Club et championnat (GB1, ES1, IT1, L1, FR1) |
| `contract_expiration` | Fin de contrat |
| `market_value_eur` | Valeur marchande en euros |
| `minutes` | Minutes jouées en championnat |
| `goals_p90`, `assists_p90`, `xg_p90` | Buts, passes décisives et buts attendus par 90 minutes |
| `prog_passes_p90`, `prog_carries_p90`, `dribbles_p90` | Passes progressives, conduites progressives et dribbles réussis par 90 minutes |
| `tackles_p90`, `interceptions_p90` | Tacles et interceptions par 90 minutes |
| `fbref_id` | Vide : l'export FBref ne donne pas d'identifiant |

À savoir avant de l'utiliser :

- `contract_expiration` manque pour 187 joueurs et `foot` pour un seul ;
- 95 rapprochements entre les deux sources restent incertains (70 sur le nom seul, 25 avec un autre club). Leurs statistiques figurent dans ce fichier, alors que l'application les masque ;
- pour un joueur transféré en cours de saison, une seule des lignes FBref est gardée ;
- l'importeur Java n'utilise pas ce fichier, mais les trois exports décrits dans le [guide de préparation](../docs/preparation-and-loading.md).

Les fichiers bruts ne sont pas versionnés à cause de leur taille.
