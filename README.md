# ServiceIQ

ServiceIQ is a service usage and operations dashboard for a lead who has ten minutes each morning to review demand and reliability. It uses 30 days of observed traffic across eight services and highlights where errors are concentrated, where error rates worsened, and where the source data has gaps.

## Run locally

Use Node.js 24 LTS or Node.js 22.13+ and npm.

Place the assignment's supplied dataset at `data/service-usage.json` before starting from a fresh clone.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173. Vite proxies API requests to Express on port 3001. The project requires no database, credentials, or environment setup.

For a separately hosted API, copy `client/.env.example` to `client/.env` and set `VITE_API_BASE_URL` to the API origin (for example, `https://your-service.onrender.com`, without `/api`). Restart Vite or rebuild the client after changing it. Set `FRONTEND_ORIGIN` on the API service to the exact frontend origin, without a trailing slash, to allow cross-origin browser requests. Vite embeds `VITE_*` values in the client build.

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm start
```

After building, open http://127.0.0.1:3001 to use the production build. Express serves both the built client and the API. The dataset path is resolved from the server module in development and after compiling.

## Dashboard

- Filter by service or inclusive date range. Reset restores all services and the full dataset period.
- Review observed requests, weighted request error rate, and reported errors. Toggle the daily trend between requests and error rate.
- Compare services by error count, rate, median daily p95, and observed days. Case-insensitive search applies to the table.
- Review material week-over-week error-rate changes and scope-specific data quality issues. Partial days have a dashed marker, and days without observations have gaps.
- Loading, API failure and retry, empty selections, unavailable metrics, and no search matches have dedicated states.

## API

| Endpoint | Response |
|---|---|
| `GET /api/health` | `{ "status": "ok" }` once the dataset is loaded. |
| `GET /api/dashboard` | `meta` with available services and dates, `filters`, `kpis`, chronological `dailyTrend`, `services` sorted by reported errors, `quality`, and `insights`. |

`/api/dashboard` accepts optional `service`, `startDate`, and `endDate` parameters. Service IDs come from `meta.services`. Dates use `YYYY-MM-DD` and are inclusive. The response covers the intersection of the selected period and the dataset period. Unsupported, repeated, or invalid parameters return HTTP 400 with `{ error: { code, message } }`. A valid selection with no records returns HTTP 200 with unavailable metrics represented as `null`. Error rates are fractions in the API. Quality counters describe the full dataset, and the issue list reflects the selected scope when a date or service is known.

```text
GET /api/dashboard?service=search&startDate=2026-10-24&endDate=2026-10-30
```

## KPI definitions

| KPI | Formula | Operational use |
|---|---|---|
| Observed requests | Sum of valid request counts. | Assess demand alongside observed service-day coverage. |
| Request error rate | Sum of reported errors divided by sum of requests across usable observations. A zero denominator yields an unavailable rate. | Compare error prevalence across traffic volumes. |
| Reported errors | Sum of valid error counts. An observed total of zero is a valid result. | Prioritize services contributing the most errors. |

The full period contains **44,133,921 observed requests**, **167,073 reported errors**, and a **0.38%** weighted error rate across **238 of 240** expected service-days. The table's median daily p95 is the median of available daily p95 values for the service. A pooled request-level percentile requires raw latency samples.

## Data Quality & Engineering Decisions

The original `data/service-usage.json` is a 241-row array covering October 1–30, 2026. Each row contains `date` (ISO date), `service` and `region` (strings), `requests` and `errors` (integer counts), `p95_ms` (integer milliseconds or null), and `cost_usd` (numeric USD). Each service appears in one region in this snapshot.

| Source finding | Handling |
|---|---|
| Exact duplicate for `payments-api` on Oct 12 | Keep one copy and record the exclusion. |
| Conflicting `Payments-API` and `payments-api` observations on Oct 19 | Normalize casing. Exclude both conflicting rows because the source lacks evidence to choose one. |
| Missing `web-gateway` observation on Oct 19 | Record the gap. The fleet has six of eight observations that day, including the effect of the payments conflict. |
| Null p95 for `media-resize` on Oct 5 and `auth-api` on Oct 15 | Keep their valid traffic and errors. Exclude null latency from the median and report latency coverage. |
| `search` cost of −$130.28 on Oct 9 | Keep the row and flag the cost. Billing context is needed to determine whether it is a credit. |
| Sustained late-month deterioration for `search` | Keep the observations. The seven-day weighted error rate rises from 0.84% to 2.70%. |

Runtime validation checks the schema, calendar dates, and metric ranges. The loader preserves numeric zero, and absent observations contribute neither counts nor denominator. Coverage assumes one expected service observation per day. The dashboard distinguishes partial observed totals from fully covered days. The metadata and records are loaded once at startup because the dataset is static.

## Automatic insights

Compare the last seven calendar days in the selected dataset period with the preceding seven. Each service needs all seven daily observations and at least 1,000 requests in both windows. Highlight a rise of at least 0.5 percentage points in the weighted error rate with at least 100 estimated additional errors. Additional errors are the current observed errors minus current requests multiplied by the preceding error rate, rounded to the nearest integer. Rank highlighted services by this estimate. These thresholds are review heuristics. The estimate compares rates at the current traffic volume and does not establish causality.

## Architecture and tests

```text
client/         React, Vite, Tailwind, React Query, Recharts, Lucide
server/src/     Express routes, runtime validation, aggregation, insight logic
server/tests/   Vitest processing, KPI, filtering, and insight fixtures
shared/         TypeScript dashboard response contracts
data/           Original source JSON
docs/           Approved implementation plan
```

The root npm workspace uses Concurrently for development and ESLint for source checks. Vitest uses small synthetic fixtures for duplicates, conflicts, nulls, invalid rows, weighted rates, date boundaries, empty results, zero denominators, and insight eligibility.

## Limits and next steps

All four planned stretch features are included. Usage figures describe the supplied period and its coverage. The dataset lacks uptime, incident causes, and request-level latency. A future iteration could add source validation at ingestion, reconciliation with billing and service ownership records, and refresh support for new observations.

The supplied file contains operational counts, service identifiers, regions, and cost figures. Its fields contain no apparent credentials or personal identifiers. Confirm publication rights with the dataset owner before making the repository public.
