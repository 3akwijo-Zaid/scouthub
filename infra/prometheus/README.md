# Monitoring (Prometheus)

Start it with the rest of the stack: `docker compose --profile monitoring up -d`, then open
http://localhost:9090 (Grafana dashboards: http://localhost:3000).

## What is scraped

| Job | Endpoint | Metrics |
|---|---|---|
| `scouthub-backend` | `backend:8080/api/actuator/prometheus` | JVM, HTTP (with latency histograms), HikariCP, business metrics below |
| `scouthub-ml` | `ml:8000/metrics` | FastAPI requests and latency |

## Business metrics (backend)

| Metric | Meaning |
|---|---|
| `scouthub_datasets_imports_total{result}` | CSV imports, `success` or `rejected` |
| `scouthub_datasets_import_rows` | rows per imported dataset (count, sum, max) |
| `scouthub_datasets_quality_total{grade}` | imported datasets per quality grade (A to D) |
| `scouthub_twins_searches_total{mode,outcome}` | statistical twin searches: `player` or `scouted`; `ok`, `unavailable`, `invalid`, `error` |
| `scouthub_twins_search_seconds` | twin search duration |

Example queries: imports per hour `increase(scouthub_datasets_imports_total[1h])`,
p95 of the API `histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))`.

## Alerting rules

`rules/scouthub.rules.yml`, listed at http://localhost:9090/alerts (no Alertmanager in the stack):

| Alert | Fires when |
|---|---|
| `ScoutHubBackendDown` | backend not scraped for 1 min |
| `ScoutHubMlDown` | ML service not scraped for 2 min |
| `ScoutHubBackendErrorRate` | more than 5 % of API calls fail (5xx) for 5 min, with real traffic |
| `ScoutHubBackendSlow` | API p95 above 1 s for 10 min |
| `ScoutHubBackendHeapHigh` | JVM heap above 90 % for 10 min |
| `ScoutHubAlertsNotDelivered` | watchlist alerts waiting to be sent to Redis for 15 min |
| `ScoutHubAlertScanFailing` | a watchlist scan failed in the last 30 min |
| `ScoutHubDatasetImportsRejected` | more than 5 CSV imports refused in an hour |

The rules have unit tests (`rules/scouthub.rules.test.yml`), run by the **Monitoring config**
workflow. Locally: `docker run --rm -v "$PWD/infra/prometheus/rules:/rules" -w /rules --entrypoint promtool prom/prometheus:v2.52.0 test rules scouthub.rules.test.yml`.
