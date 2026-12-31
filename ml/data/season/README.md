# Saison en cours

`fbref_2026_27.csv` : statistiques FBref des joueurs des cinq grands championnats, saison 2026-27.

- Source : [Football Players Stats (2026-2027)](https://www.kaggle.com/datasets/hubertsidorowicz/football-players-stats-2026-2027), Hubert Sidorowicz, licence MIT indiquée par l'auteur, mis à jour chaque jour.
- Copie du 29/12/2026 : 2 395 lignes, une par joueur et par club.
- Colonnes utilisées : `Player`, `Nation`, `Pos`, `Squad`, `Comp`, `Born`, `MP`, `Starts`, `Min`, `Gls`, `Ast`, `Sh`, `TklW`, `Int`.
- Limites : année de naissance sans le jour ; ni xG, ni passes et conduites progressives, ni dribbles (retirés de FBref en janvier 2026). PitchAPI les apporte, voir `scripts/update_season.py`.

`profile_2024_25.csv` : la saison 2024-25 des 1 708 joueurs dont l'identité est vérifiée, tirée de `data/processed/players_clean.csv` (totaux de la saison). Les 89 joueurs non vérifiés n'y sont pas.

La saison 2025-26 et les statistiques détaillées de 2026-27 viennent de [PitchAPI](https://pitchapi.dev) (clé gratuite). Les matchs déjà téléchargés sont dans `cache/` : la commande `python scripts/update_season.py pitchapi` les charge sans clé. Avec une clé, elle ajoute les matchs joués depuis. Les fichiers `calendar_*` (quel match, quelle saison, quels clubs) ont été reconstruits à partir des effectifs : chaque club y a bien ses 34 ou 38 matchs de 2025-26.

`calendar_2026_27.csv` et `calendar_2025_26.csv` : les 1 752 matchs de chaque saison, tirés d'[openfootball](https://github.com/openfootball/football.json) (domaine public), copie du 31/12/2026. Heures en UTC ; vides quand la ligue ne les a pas encore fixées. `python scripts/update_matches.py` y ajoute les résultats, les buts et les cartons de PitchAPI. Pour 2025-26, chaque match est daté par son score, puis par celui de la mi-temps : 53 matchs aux deux scores identiques restent sans détail. Contrôle : sur 251 matchs dont openfootball donne le score, 250 sont identiques.

`squads_2026_27.csv` : photo, numéro, postes, taille et valeur estimée de 2 172 joueurs, relevés sur les pages d'effectif des 96 clubs de [FotMob](https://www.fotmob.com) le 31/12/2026, rapprochés par club et par nom. Valeurs données en dollars par le site, converties en euros (1,137 $ pour 1 €) et arrondies. `python scripts/update_squads.py` les charge sans remplacer ce que la base sait déjà ; la valeur estimée reste à part de la valeur Transfermarkt.
