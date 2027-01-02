# ScoutHub

> Votre star. Et le jeune qui joue déjà comme elle.

ScoutHub s'adresse aux passionnés de football. On part d'un joueur qu'on aime, on découvre un jeune qui joue comme lui,
on le suit, puis on va le voir au stade et on note ce qu'on a vu depuis son téléphone. Les rôles recruteur et analyste
vont plus loin : remplacer un joueur, envoyer quelqu'un observer, importer et contrôler des données.

Application web en React, application mobile en Flutter, API Spring Boot, service de science des données en Python
(estimation de valeur par régression ridge, carte des styles avec UMAP et HDBSCAN) et Copilot sur les rapports
(Ollama et pgvector). Projet réalisé à trois, de novembre à décembre 2026.

## Structure

```
scouthub/
├── backend/   Role A — Spring Boot API (Java 21, Gradle)
├── web/       Role B — React + TypeScript + Vite + deck.gl
├── mobile/    Role B — Flutter
├── ml/        Role C — Python, FastAPI, scikit-learn, UMAP, HDBSCAN
├── infra/     Nginx, Prometheus, Grafana configs
├── docs/api/  OpenAPI contract (mock with Prism)
└── docker-compose.yml
```

## Démarrage rapide

```bash
cp .env.example .env          # copier et adapter les secrets
docker compose up -d          # postgres + redis + backend + ml + web
docker compose --profile ai up -d           # + Ollama
docker compose --profile ai exec ollama ollama pull nomic-embed-text  # embeddings du Scout Copilot
docker compose --profile ai exec ollama ollama pull qwen2.5:3b        # réponses du Scout Copilot
docker compose --profile monitoring up -d   # + Prometheus + Grafana
```

## Application mobile

L'application Flutter des scouts est dans `mobile/` : installation sur Android et iPhone, adresse du serveur et connexion Google
sont expliquées dans [mobile/README.md](mobile/README.md).

## Notifications push

Le serveur envoie les alertes des joueurs suivis (but, carton, valeur, match) au téléphone via Firebase Cloud Messaging HTTP v1.
Renseigner `FIREBASE_SERVICE_ACCOUNT_JSON` (clé du compte de service Firebase, sur une ligne) et les variables `FIREBASE_*`
de la CI mobile : voir [mobile/README.md](mobile/README.md#notifications-push). Sans clé, le push à distance est désactivé et
l'application mobile garde ses notifications locales.

## Connexion avec Google

Le bouton est toujours affiché. Tant que les identifiants ci-dessous manquent, il le dit et la connexion se fait par e-mail.

1. Dans la [console Google Cloud](https://console.cloud.google.com/auth/clients), créer un projet, puis les clients OAuth :

   | Pour | Type de client | À remplir | Dans `.env` |
   |---|---|---|---|
   | Le site | **Application Web** | Origines JavaScript autorisées : `http://localhost` et `http://localhost:5173` | `GOOGLE_CLIENT_ID` |
   | L'iPhone | **iOS** | ID du bundle : `com.scouthub.scouthubMobile` | `GOOGLE_IOS_CLIENT_ID` |
   | Android | **Android** | Voir [mobile/README.md](mobile/README.md) | rien |

   Aucune URI de redirection ni code secret n'est nécessaire.
2. Copier les identifiants dans `.env`. Ils finissent par `.apps.googleusercontent.com`.
3. Relancer l'API : `docker compose up -d --build backend`
   L'API ignore un identifiant laissé à sa valeur d'exemple et l'écrit dans ses logs.
4. Si une adresse d'organisation (par exemple `@esi.ac.ma`) est refusée, publier l'application dans l'onglet **Audience**.

Un nouveau compte Google reçoit le rôle Scout. Si un compte avec mot de passe existe déjà pour la même adresse,
ce mot de passe est demandé une fois pour relier les deux.

## Mock API (Sprint 0 — Role B sans backend)

```bash
npx @stoplight/prism-cli mock docs/api/openapi.yaml
# → mock server sur http://localhost:4010
```

## Passer à la saison 2026-27

La base livrée par la préparation décrit la saison 2024-25. Une commande la met à jour :

```bash
docker compose up -d --build
docker compose exec ml python scripts/update_season.py fbref             # clubs, joueurs et chiffres de 2026-27
docker compose exec ml python scripts/update_season.py fbref --refresh   # la même chose, avec le fichier du jour
```

Elle déplace les joueurs dans leur club actuel, ajoute ceux qui manquent (dont les moins de 18 ans de la page
**One to watch**) et note les chiffres de la saison. Un joueur absent des cinq championnats cette saison n'est plus proposé
comme remplaçant. Les valeurs marchandes restent celles du 30/06/2025 : cette source n'en donne pas.

FBref n'a plus les xG ni les passes et conduites progressives. Elles viennent de [PitchAPI](https://pitchapi.dev), pour 2025-26
et 2026-27, dont les matchs déjà téléchargés sont dans `ml/data/season/cache` : aucune clé n'est nécessaire.

```bash
docker compose exec ml python scripts/update_season.py pitchapi     # les trois saisons et le profil de chaque joueur
docker compose exec ml python scripts/update_squads.py             # photo, poste, taille et valeur estimée des nouveaux joueurs
docker compose exec ml python scripts/update_matches.py            # matchs, buts, cartons : page Matchs et alertes
docker compose restart ml backend
```

Avec une clé PitchAPI, `python scripts/update_matches.py --watch 900` ajoute les matchs terminés tous les quarts d'heure. Pour voir
l'annonce d'un but à la connexion, charger les suivis de démonstration :
`docker compose exec -T postgres psql -U scouthub -d scouthub < infra/demo/suivis.sql`.

Pour ajouter les matchs joués depuis, créer une [clé gratuite](https://pitchapi.dev/get-api-key), la mettre dans `PITCHAPI_KEY`
(`.env`), lancer `docker compose up -d ml`, puis la même commande. Ensuite, `python scripts/train_galaxy.py --database` recalcule
la Player Galaxy.

La saison 2024-25 est gardée : la fiche d'un joueur compare ses saisons entre elles. L'estimation de valeur reste calculée sur
2024-25, la saison des valeurs marchandes.

À refaire dans cet ordre après un nouvel import des trois fichiers de la préparation, qui remet les clubs de 2024-25.

## Préparation et import des joueurs (Role A + Role C)

Le notebook `ml/notebooks/01_preparation.ipynb` produit les trois exports canoniques dans
`ml/data/processed/` (ignorés par Git ; les jeux de données versionnés sont décrits dans
[ml/data/README.md](ml/data/README.md)) :

- `players.csv` — colonnes alignées au schéma `players`; `fbref_id` reste vide car FBref ne fournit
  pas d'identifiant officiel.
- `clubs.csv` — les clubs Transfermarkt référencés par les joueurs, avec compétition et pays.
- `player_fbref_matches.csv` — lien unique joueur ↔ ligne source FBref, hash SHA-256 du CSV source,
  index de ligne, statut de rapprochement et statistiques.

Les statistiques des rapprochements `nominal` et `autre_club` restent dans l'audit, mais sont
masquées dans `players.csv` tant que ces identités n'ont pas été vérifiées. `player_fbref_matches`
est la table canonique. La table historique `player_audit` (migration `V20261220_1700`) est conservée
pour compatibilité avec les bases existantes, mais le chargeur ne l'utilise plus.

L'importeur Java lit les trois fichiers, les valide ensemble, puis effectue les upserts clubs →
joueurs → liens FBref dans une transaction. Générer d'abord les exports avec les commandes du
[guide de préparation](ml/docs/preparation-and-loading.md), puis depuis `backend/` :

```bash
cd backend && ./gradlew bootJar
JAR=build/libs/scouthub-backend-0.1.0-SNAPSHOT.jar
EXPORTS=../ml/data/processed

# 1. Validation complète sans écriture (dry-run)
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_PLAYERS_FILE="$EXPORTS/players.csv" \
PLAYERS_IMPORT_CLUBS_FILE="$EXPORTS/clubs.csv" \
PLAYERS_IMPORT_FBREF_MATCHES_FILE="$EXPORTS/player_fbref_matches.csv" \
PLAYERS_IMPORT_DRY_RUN=true \
java -jar "$JAR" --spring.main.web-application-type=none

# 2. Import idempotent en base (Flyway applique d'abord les migrations)
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_PLAYERS_FILE="$EXPORTS/players.csv" \
PLAYERS_IMPORT_CLUBS_FILE="$EXPORTS/clubs.csv" \
PLAYERS_IMPORT_FBREF_MATCHES_FILE="$EXPORTS/player_fbref_matches.csv" \
java -jar "$JAR" --spring.main.web-application-type=none
```

Le log doit afficher `1 797 joueurs, 96 clubs, 1 797 liens FBref` pour l'export actuel. Les détails
de régénération sont dans [ml/docs/preparation-and-loading.md](ml/docs/preparation-and-loading.md).
Sans les trois variables `PLAYERS_IMPORT_*_FILE`, l'importeur ne fait rien ; une configuration
partielle est explicitement rejetée.

## Fair Value (ML)

`GET /players` et `GET /players/{id}` enrichissent chaque joueur avec `fairValue` et `signal`
lorsque le service ML répond. Le backend appelle une fois par page ou par fiche
`POST {ML_SERVICE_URL}/value/predict` ; le contrat interne (features, réponse, tolérances) est
dans [docs/api/ml-service.yaml](docs/api/ml-service.yaml). Le signal est calculé côté backend à
partir de `fairValue` et `marketValue`. Le modèle se trompe souvent d'un tiers : son estimation est lue
comme une fourchette, de `fairValue / FAIR_VALUE_MARGIN` à `fairValue * FAIR_VALUE_MARGIN` (`2` par
défaut). `UNDERVALUED` si la valeur de marché est en dessous, `OVERVALUED` au-dessus, `FAIR` dedans. Si le service ML
est indisponible, renvoie une erreur ou si `ML_VALUE_ENABLED=false`, les champs `fairValue` et
`signal` sont simplement omis et les endpoints joueurs restent en 200. Timeouts :
`ML_CONNECT_TIMEOUT_MS` (défaut `500`) et `ML_READ_TIMEOUT_MS` (défaut `2000`). Ces valeurs ne
sont pas stockées en base.

## Scout Copilot (RAG)

Les rapports se créent avec `POST /api/reports` (le corps est découpé en chunks, embeddés par
Ollama puis stockés dans pgvector), se listent avec `GET /api/reports` (pagination, filtre
`playerId`) et se lisent avec `GET /api/reports/{id}`. `POST /api/copilot/ask` ne transmet au
modèle de chat que les chunks dont la similarité cosinus atteint `RAG_MIN_SCORE` (défaut `0.6`) ;
en dessous, le Copilot répond qu'aucun extrait n'est pertinent et n'appelle pas le modèle.
`RAG_TOP_K` (défaut `5`) borne le nombre de chunks candidats. Si le modèle omet les
marqueurs `[n]`, une ligne déterministe `Sources : [1] titre ; …` est ajoutée à la réponse.

Le modèle de chat est interchangeable : `COPILOT_PROVIDER=ollama` (défaut, `OLLAMA_CHAT_MODEL`)
ou `groq` avec `GROQ_API_KEY` et `GROQ_MODEL` (défaut `llama-3.3-70b-versatile`). Les embeddings
restent toujours sur Ollama (`nomic-embed-text`, 768 dimensions pour pgvector).

## Services

| Service    | URL locale             | Description               |
|------------|------------------------|---------------------------|
| Backend    | http://localhost:8080/api | API REST (toutes les routes sous /api) |
| Swagger UI | http://localhost:8080/api/swagger-ui.html | Docs interactives |
| ML         | http://localhost:8000  | FastAPI + modèles         |
| Web        | http://localhost:5173  | App React                 |
| Ollama     | http://localhost:11434 | LLM local (profil ai)     |
| Prometheus | http://localhost:9090  | Métriques (profil monitoring) — backend: /api/actuator/prometheus, ml: /metrics |
| Grafana    | http://localhost:3000  | Dashboards (profil monitoring) |

## Branches

- `main` — production stable
- `role/backend` — Role A
- `role/web-mobile` — Role B
- `role/ml` — Role C
- `feat/<nom>` — features individuelles

## Équipe

| Rôle | Responsabilité |
|------|---------------|
| A — Backend | Spring Boot API, auth, PostgreSQL + pgvector, Ollama RAG, CI/CD |
| B — Web + Mobile | React (Galaxy, Fair Value, Copilot UI), Flutter (rapports, watchlist) |
| C — Data + ML | Données Transfermarkt/FBref, régression ridge, UMAP et HDBSCAN, FastAPI |

## Conventions

- **Migrations Flyway** : `V1__init.sql` contient les tables partagées. Ensuite, chaque migration est nommée avec un horodatage
  (`V20261121_1800__datasets.sql`) pour que deux branches ne prennent jamais le même numéro de version.
- **Vérification des migrations** : `git fetch origin main` puis `bash verify.sh origin/main` vérifie les noms, doublons,
  l'immutabilité des migrations fusionnées et le numéro des nouvelles migrations avant la dernière version de `main`.
- **Erreurs API** : toutes les erreurs sont renvoyées au format RFC 7807 (`application/problem+json`) par `common/ApiExceptionHandler`.
- **Tests** : `cd backend && ./gradlew build` · `cd ml && pip install -r requirements-dev.txt && pytest`.
