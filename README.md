# ScoutHub

> Le marché des transferts, lu comme une bourse.

Plateforme intelligente de scouting : application web, application mobile Flutter,
API Spring Boot, service ML (FastAPI + XGBoost + UMAP), Copilot RAG (Ollama + pgvector).
Équipe de 3 · 17 nov → 15 déc 2026.

## Structure

```
scouthub/
├── backend/   Role A — Spring Boot API (Java 21, Gradle)
├── web/       Role B — React + TypeScript + Vite + deck.gl
├── mobile/    Role B — Flutter
├── ml/        Role C — Python, FastAPI, XGBoost, UMAP, pgvector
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

## Mock API (Sprint 0 — Role B sans backend)

```bash
npx @stoplight/prism-cli mock docs/api/openapi.yaml
# → mock server sur http://localhost:4010
```

## Import des joueurs (Role A)

L'API `GET /players` lit la table `players` (et `GET /players/{id}` le détail). Les exports attendus
de Saad (`ml/notebooks/01_preparation.ipynb`, non versionnés — le notebook doit encore les écrire
dans `ml/data/processed/`) sont :

- `players_clean.csv` — colonnes `player_id,name,birth_date,age,position,...,dribbles_p90,fbref_id`
- `players_audit.csv` — colonnes `player_id,match_status,match_score,Player FBref,Squad FBref,is_goalkeeper`

L'import est idempotent : il upsert les clubs puis les joueurs par identifiant Transfermarkt et
remplit `player_audit` (la colonne `age` est ignorée, l'API la recalcule depuis `birth_date`).
`fbref_id` reste vide (FBref n'a pas d'identifiant externe).

```bash
cd backend && ./gradlew bootJar
JAR=build/libs/scouthub-backend-0.1.0-SNAPSHOT.jar

# 1. Validation sans écriture (dry-run)
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_FILE=../ml/data/processed/players_clean.csv \
PLAYERS_IMPORT_AUDIT_FILE=../ml/data/processed/players_audit.csv \
PLAYERS_IMPORT_DRY_RUN=true \
java -jar "$JAR" --spring.main.web-application-type=none

# 2. Import réel
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_FILE=../ml/data/processed/players_clean.csv \
PLAYERS_IMPORT_AUDIT_FILE=../ml/data/processed/players_audit.csv \
java -jar "$JAR" --spring.main.web-application-type=none
```

Le log doit afficher `1 797 joueurs, 96 clubs, 1 797 lignes d'audit` à partir de l'export complet.
Sans fichier configuré, le runner ne fait rien ; l'import est aussi possible en laissant le
backend tourner (le runner s'exécute une fois au démarrage).

## Scout Copilot (RAG)

Les rapports se créent avec `POST /api/reports` (le corps est découpé en chunks, embeddés par
Ollama puis stockés dans pgvector), se listent avec `GET /api/reports` (pagination, filtre
`playerId`) et se lisent avec `GET /api/reports/{id}`. `POST /api/copilot/ask` ne transmet au
modèle de chat que les chunks dont la similarité cosinus atteint `RAG_MIN_SCORE` (défaut `0.6`) ;
en dessous, le Copilot répond qu'aucun extrait n'est pertinent et n'appelle pas le modèle.
`RAG_TOP_K` (défaut `5`) borne le nombre de chunks candidats. Si le modèle omet les
marqueurs `[n]`, une ligne déterministe `Sources : [1] titre ; …` est ajoutée à la réponse.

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
| C — Data + ML | Données Transfermarkt/FBref, XGBoost + SHAP, UMAP, FastAPI |

## Conventions

- **Migrations Flyway** : `V1__init.sql` contient les tables partagées. Ensuite, chaque migration est nommée avec un horodatage
  (`V20261121_1800__datasets.sql`) pour que deux branches ne prennent jamais le même numéro de version.
- **Erreurs API** : toutes les erreurs sont renvoyées au format RFC 7807 (`application/problem+json`) par `common/ApiExceptionHandler`.
- **Tests** : `cd backend && ./gradlew build` · `cd ml && pip install -r requirements-dev.txt && pytest`.
