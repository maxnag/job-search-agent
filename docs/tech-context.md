# Tech Context

Versions in the lockfile, installed under pnpm's one-week release delay (`minimumReleaseAge`): `package.json` holds
ranges, the lockfile holds the versions below. Peer compatibility was checked by an actual install.

| What | Choice | Installed | Where |
|---|---|---|---|
| Runtime | Node.js | 24.15.0 (`.nvmrc`) | host |
| Package manager | pnpm workspaces | 12.18 | host |
| Language | TypeScript, ESM (`module: nodenext`) | 6.0.3 — 7.x is not supported by `typescript-eslint` yet | host |
| Backend | NestJS (`core`, `common`, `platform-express`, `config`) | 12.6.0, config 12.1.1 | host |
| Queues | `@nestjs/bullmq` + `bullmq` | 12.0.2 + 6.7.8 | host |
| Queue UI | Bull Board (`api`, `express`, `nestjs`) | 9.14.0 | host |
| Redis client | `ioredis` (installed explicitly) | 6.1.0 | host |
| ORM | Drizzle (`drizzle-orm` + `pg`, `drizzle-kit`) | 0.45.4, pg 8.23.1, kit 0.31.11 | host |
| Schemas | Zod | 4.6.7 | host |
| Resume parsing | `unpdf` (PDF text layer) | 2.2.1 | host |
| LLM | Anthropic SDK / Ollama client | 1.12.0 / 0.6.4 | API / host (Mac) |
| Browser | Playwright (Chromium), cheerio | 1.65.1, 1.2.0 | host |
| HTTP of the crawler | `undici` — an `Agent` whose `lookup` refuses a private address (ADR-020) | 7.30.2 | host |
| Mail | `imapflow` (IMAP; the only write is marking and moving a handled e-mail), `mailparser` (MIME) | 2.12.2, 3.15.0 | host |
| Telegram | grammY | 1.48.0 | API |
| Command output | `cli-table3` (tables), `util.styleText` of Node (colours) | 0.6.5 | host |
| Command line | `util.parseArgs` of Node as a lexer; `parseCLI` builds the parsing, help and "Did you mean" from one `ICLISpec` | — | host |
| Agent tools | `@modelcontextprotocol/sdk`, stdio | 1.32.2 | host |
| Web UI | Next.js (App Router), React | 16.4.6, 19.3.1 | host |
| Web components | Mantine (`core`, `hooks`), Tabler icons | 9.8.2, 3.52.0 | host |
| Web dates | `@mantine/dates` + `dayjs` (date picker) | 9.8.2, 1.11.23 | host |
| Web charts | `@mantine/charts` + `recharts` (the home page) | 9.8.2, 3.11.3 | host |
| Web table | `mantine-datatable` (pagination, sorting) | 9.8.4 | host |
| Web languages | `next-intl` (language in the address) | 4.15.3 | host |
| Logs | `nestjs-pino`, `pino-http`, `pino`, `pino-opentelemetry-transport`, `pino-pretty` (the web: `pino`, the transport and `pino-pretty`) | 5.3.2, 11.0.0, 10.4.0, 5.0.0, 13.2.0 | host |
| Metrics | OpenTelemetry (`sdk-metrics`, `exporter-metrics-otlp-proto`, `instrumentation-runtime-node`, `instrumentation-host-metrics`), `systeminformation` (memory of the Mac) | 3.1.2, 0.302.0, 0.39.1, 0.9.1, 5.33.34 | host |
| Tests | Vitest + `unplugin-swc` (`@swc/core`) | 5.1.1, 2.0.0 (1.16.22) | host |
| Browser extension | Chrome Manifest V3, `@types/chrome` | 0.3.10 | host |
| Web tests | Testing Library (`react`, `dom`, `user-event`) + `jsdom`, the Vitest project `web` | 16.3.3, 10.4.2, 14.6.13 + 31.0.1 | host |
| Lint / format | ESLint, `typescript-eslint`, Prettier | 10.15.0, 8.73.0, 3.10.1 | host |
| Git hooks | husky: pre-commit → gitleaks, then lint-staged, commit-msg → commitlint, post-checkout / post-merge / post-rewrite → `pnpm install` when the manifests changed | 9.1.7 | host |
| Secret scan | gitleaks: the staged files in pre-commit (blocks the commit when gitleaks is missing), the whole history in CI; `.gitleaksignore` lists reviewed false positives by fingerprint | 8.30.1 | host, CI |
| Database | PostgreSQL + pgvector | `pgvector/pgvector:0.8.7-pg18` | Docker |
| Redis | official image, `docker/redis/redis.conf`: AOF and snapshots, 512 MB, `noeviction` (ADR-039) | `redis:8.12.2` | Docker |
| Log store / UI | Loki / Grafana | `grafana/loki:3.7.11` / `grafana/grafana:13.4.0` | Docker |
| Metrics store | Prometheus with its OTLP receiver, 30 days or 1 GB (ADR-040) | `prom/prometheus:v3.17.0` | Docker |
| Metrics of Docker | OpenTelemetry Collector (contrib): Postgres, Redis, the containers of the project, the Docker machine (ADR-040) | `otel/opentelemetry-collector-contrib:0.167.0` | Docker |

## Notes

- **LLM provider is a setting:** `LLM_PROVIDER=anthropic` (Claude Haiku 5.5, `claude-haiku-5-5`) on the Mac and in
  development on Linux; `LLM_PROVIDER=ollama` with Qwen3 27B (`qwen3.8:27b-mlx`) on the Mac is the local option. Model, `max_tokens` and
  provider parameters of each step are rows of the `llm_settings` table (ADR-012 amendment). Thinking is a required
  parameter of every step on both providers: `thinking` for Anthropic, `think` for Ollama (`false` or `low` / `medium` /
  `high`); Ollama's optional `keep_alive` sets how long the model stays loaded (the server default, 5 minutes, when absent)
- **LLM budget:** local is $0; Haiku 5.5 costs $0.10 / $0.50 per 1M input / output tokens, and $0.50 / $2.50 when the
  request is over 100,000 tokens. The prices are rows of `llm_prices` (`pnpm db:seed` adds the missing ones and keeps
  the tuned ones), the spend is in `llm_calls` (ADR-041)
- **NestJS 12:** the core is ESM; `@nestjs/config` validates env with a Standard Schema (Zod) asynchronously
- **BullMQ 6:** legacy repeatable jobs are gone — schedules via `upsertJobScheduler`; worker connections use
  `maxRetriesPerRequest: null`. BullMQ 6 has a Postgres backend, but it is new — Redis stays
- **Build:** `tsc -b` over project references (`tsconfig.build.json` per package); no Nest CLI. Vitest uses SWC only
  because esbuild emits no decorator metadata, which Nest DI needs
- **MCP servers:** entry points of the built API (`apps/api/dist/mcp/<name>.server.js`), started by the client over
  stdio — Claude Code from `.mcp.json`, Claude Desktop from `claude_desktop_config.json`
  (`docs/claude-desktop-config.example.json`); they read `.env` through `--env-file` and log to stderr only (ADR-023).
  Try one by hand: `npx @modelcontextprotocol/inspector node --env-file=.env apps/api/dist/mcp/jobs-db.server.js`
- **Web UI:** `apps/web` is built by Next (Turbopack), not by `tsc -b`; `pnpm web:dev` builds `@job-agent/shared`
  and `@job-agent/metrics` first. Its TypeScript resolves modules as a bundler (`@/` alias, no `.js` extension); `pnpm typecheck` runs
  `next typegen` before `tsc --noEmit`, so the route types exist. It reads `.env` through `--env-file-if-exists` and
  never exposes a variable to the browser (ADR-025)
- **Browser extension:** `apps/extension` is built by `tsc -b` without a bundler — a script of the panel imports only
  types of a package. `pnpm extension:build` writes `dist/` with the version and the address of the web
  (`http://127.0.0.1:<WEB_PORT>`) in the manifest: its only host permission and the only address its policy lets it
  call, so a changed `WEB_PORT` needs a new build. The `key` of the manifest is a public key that fixes the id of the
  extension; the web checks that id (`EXTENSION_ORIGIN`)
- **CI:** the pull request workflow has one required check `checks`, which collects `changes`, `build` (install,
  audit, typecheck, lint, format, tests; skipped for docs-only changes), `pr-title` (Conventional Commits) and
  `secrets` (gitleaks over the history); a change of the title reruns the workflow
- **CI runner and caches:** `prepare` picks the runner of `build` by the Actions variable `CI_RUNNER_TYPE`
  (`github-hosted` by default; `self-hosted` → labels `self-hosted`, `linux`, `job-search-agent`), or by the input of a
  manual run. A self-hosted runner brings Node 24 and pnpm and keeps the pnpm store, the Playwright browser and the
  ESLint cache (`ESLINT_CACHE_LOCATION`) on its disk — no Actions cache. On GitHub-hosted, pull requests only read the
  Actions cache (`cache-mode: read`): a cache saved by a pull request is visible to it alone. `cache-warm.yml` saves
  one entry per key on a push to `main` — the pnpm store by `pnpm-lock.yaml`, the browser by the Playwright version,
  ESLint by the lockfile and its config — and does nothing when every key exists
- **Build scripts:** pnpm runs install scripts only for the packages listed in `allowBuilds` (`pnpm-workspace.yaml`)
- **Removed from scope:** RAG, embeddings, Qdrant, MySQL, `@nestjs/schedule`. RAG may return later for cover letters
  (pgvector + OpenAI `text-embedding-3-large`, `dimensions` 1536)

## Host vs Docker

| On the host (Mac; Linux for now) | In Docker (`docker compose up -d`) |
|---|---|
| NestJS, the Next.js web UI, MCP servers, Playwright (`npx playwright install chromium` — the unit tests of the form fillers need it too; on a Linux Playwright has no build for — the system Chrome through `RENDER_BROWSER_CHANNEL=chrome`), the visible browser of the forms (Mac), Ollama (Mac) | PostgreSQL + pgvector, Redis, Loki, Prometheus, OpenTelemetry Collector, Grafana |

Ollama runs on the host because Docker on macOS has no access to Metal; NestJS reaches it at `OLLAMA_URL`.
Every container port is bound to `127.0.0.1` only; Loki, Prometheus and Grafana run without authentication for that
reason.

A container is named `jsa-<service>-<version of its image>` (`jsa-redis-8.12`); the commands of `docker compose` take the
name of the service (`redis`). Grafana may take 512 MB. It runs each data source with a backend as a process of its own, so
the ones the project has no use for are off (`GF_PLUGINS_DISABLE_PLUGINS`); a new data source of Grafana is taken out of that
list first.

The Grafana dashboards of the folder *Logs* (`docker/grafana/dashboards/`) are copies of the shared `logging-setup`
templates (ADR-037), never edited here:

- *Logs: overview* (the home page): errors, warnings and lines, lines per process, warnings and errors per class, then
  the lines themselves
- *Logs: HTTP requests*: requests, `5xx` and `4xx`, p95 of the duration, and a table per route template
- *Logs: queued jobs*: jobs completed, failed after their last attempt and retried, per job over time; a table per
  job with its lines, completions and p95 of the duration; every line of the jobs, then the failures and retries

Project, environment, process, level, class, request id and text filter every dashboard; a click on a count filters
the dashboard by it. The `request_id` of a line opens with *Follow this chain* — a derived field of the Loki data source
(`docker/grafana/provisioning/datasources/loki.yaml`, read when Grafana starts) — and shows the chain from the web
through the API to its last job. Loki makes labels of `service_namespace`, `service_name` and
`deployment_environment_name` only (`docker/loki/config.yaml`).

The collector (`docker/otel-collector/`: `config.yaml`, then `postgresql.yaml` and `redis.yaml` merged over it) publishes no port and runs as root: it reads the Docker socket,
which is root on the Docker machine. It names what it measures `service_name="docker"`,
the stores `postgresql` and `redis`. It reads Postgres as `metrics`, an account that may only log in. Its environment follows the mode:
compose gives `local`, `pnpm mac:start` recreates it with `production` and `pnpm mac:stop` gives `local` back. It lists the
containers once at its start and then follows the events of Docker: a container started in the same second is not measured
until `docker compose restart otel-collector`.

The folder *Metrics* (`docker/grafana/dashboards-metrics/`) holds the dashboards (ADR-040). *Docker machine and containers*,
*PostgreSQL* and *Redis* are copies of the shared templates, as the dashboards of the logs are, the others belong to this project:

- *Metrics: system*: CPU, memory, disk and network of the Mac; CPU, memory, heap, event loop and garbage collection of
  the API and the web; how long ago each process sent its last values
- *Metrics: LLM and collecting*: spend, calls, tokens and duration per step and model, requests over 100,000 tokens
  (Haiku 5.5 charges five times more for them); pages of the crawler by outcome, e-mails by kind, Telegram messages. The
  spend is an estimate from the counters of the API — the exact one, the commands included, is in `llm_calls`
- *Metrics: Docker machine and containers*: CPU, memory, disk and load of the Docker machine with its limits; CPU, memory
  against the limit and restarts of each container of this project
- *Metrics: PostgreSQL*: connections, transactions, cache hits, deadlocks and temporary files; size, sequential scans and dead
  rows of the tables
- *Metrics: Redis*: memory against `maxmemory`, keys, commands, clients, changes not in a snapshot. The files of both stores lie
  on the disk of the Mac (*Metrics: system*)
- *Metrics: queues*: jobs ready to run, running, delayed and failed per queue, the wait of the oldest ready job, ended
  attempts by outcome, p50 and p95 of the duration per job

The menus *Logs* and *Metrics* lead from one folder to the other and keep the period, the project, the environment and
the process. A gap in a chart of the queues means Redis did not answer.

The page *System* of the web (`/en/system`) shows the state at a glance and links to these dashboards; a phone gets no
links — Grafana listens on the loopback. Its list of slow queries, over 100 ms on average (`SLOW_QUERY_MEAN_MS`),
comes from `pg_stat_statements`, counted since the last reset: `select pg_stat_statements_reset()` starts it anew. With no
slow query the page has no such section.

Nothing of the project runs in an image of its own (ADR-024). Postgres creates the `job_agent_test` database on the first start of an empty volume
(`docker/postgres/init`); an existing volume needs `CREATE DATABASE job_agent_test` by hand.
The account `metrics` of the collector is created there too; on an existing volume, or after its password changes, recreate
`postgres` and `otel-collector` and run the script by hand:

```bash
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/02-create-metrics-account.sql'
```

## Environment variables

Secrets live in `.env` (gitignored); every key is listed in `.env.example`. The API validates them on start
(`apps/api/src/config/env.schema.ts`) and does not start without a required key, naming it.

| Key | Purpose |
|---|---|
| `NODE_ENV` | `development` \| `test` \| `production`; in production `/health` checks and names only Postgres and Redis, without the LLM provider, and a failed job keeps only the message of an error with a code |
| `APP_HOST` | address the API listens on; `127.0.0.1` — nothing outside the machine reaches it |
| `APP_PORT` | HTTP port of the API |
| `APP_VERSION` | version reported by `/health`, in the logs and in the tooltip of the API badge of the web; the version of `apps/api/package.json` when not set |
| `TZ` | time zone of the app process and of every container (`Asia/Jerusalem` / `Europe/Kyiv`); Postgres also gets it as `timezone`, so dates in the database show in local time, and Grafana as its default time zone |
| `LOG_LEVEL` | `trace` … `fatal`, default `info` — the API, the MCP servers, the commands (what reaches Loki) and the web |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP endpoint of Loki (`http://localhost:3100/otlp`; its port follows `LOKI_PORT`) — the API, the MCP servers, the commands and the web ship there, each under its own `service_name`; empty — the terminal only |
| `OTEL_RESOURCE_ATTRIBUTES` | the project and the environment of every line: `service.namespace=job-agent,deployment.environment.name=local` — development and the commands; the services of `pnpm mac:start` get `production` from `scripts/launchd.mjs` |
| `OTEL_NODE_RESOURCE_DETECTORS` | `env` — only the attributes above; without it every line carries the host, the OS and the process |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` | the OTLP receiver of Prometheus, the whole path (`http://localhost:9091/api/v1/otlp/v1/metrics`; its port follows `PROMETHEUS_PORT`) — the API and the web send their metrics there; empty — nothing is measured |
| `METRICS_EXPORT_INTERVAL_MS` | interval between two sendings of the metrics, 15 seconds by default; the Prometheus data source of Grafana (`timeInterval`) names the same one |
| `PROMETHEUS_TIMEOUT_MS` | how long the page *System* waits for Prometheus — the server of `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, asked by the API |
| `LOKI_PORT`, `PROMETHEUS_PORT`, `GRAFANA_PORT` | host ports of Loki, Prometheus and Grafana; the page *System* links to Grafana by its port |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Postgres container |
| `POSTGRES_METRICS_PASSWORD` | password of the account `metrics` the collector reads Postgres with, letters and digits; without it every `docker compose` command stops |
| `DATABASE_URL`, `DATABASE_URL_TEST` | dev and test databases |
| `DATABASE_CONNECTION_TIMEOUT_MS` | wait for a pooled connection |
| `REDIS_HOST`, `REDIS_PORT` | Redis of BullMQ and the app — the app keeps the remembered state of the web UI there (`jsa:ui-state`) |
| `BULL_BOARD_PATH` | route of Bull Board |
| `LLM_PROVIDER` | `anthropic` \| `ollama` |
| `LLM_TIMEOUT_MS` | timeout of one LLM request |
| `ANTHROPIC_API_KEY` | required when `LLM_PROVIDER=anthropic` |
| `OLLAMA_URL` | required when `LLM_PROVIDER=ollama` |
| `EXTRACT_CONCURRENCY` | `1` for Ollama, more for the cloud |
| `HEALTH_CHECK_TIMEOUT_MS` | limit of each `/health` check |
| `UI_EVENTS_COALESCE_MS`, `UI_EVENTS_HEARTBEAT_MS` | live pages of the web: window in which changes of one topic are told once at its start and once at its end; pause between heartbeats of the stream (ADR-033) |
| `STORAGE_DIR` | resume files (`profiles/<profile_id>/resumes/<sha256>.<ext>`), a relative path is read from the repository root (the API and the commands share it) |
| `RESUME_UPLOAD_MAX_BYTES` | largest resume the web may upload (10 MB); the web refuses a larger file before sending it |
| `JOB_ATTEMPTS`, `JOB_BACKOFF_MS` | attempts of a failed job and the first pause of its exponential backoff |
| `QUEUE_ADD_TIMEOUT_MS` | how long an action of the owner in the web or Telegram waits for its job to be queued; past it the action is answered and the job is added once Redis is back (ADR-039) |
| `SHUTDOWN_JOB_WAIT_MS` | how long a stopping API waits for its running jobs — one deadline for every worker — before it closes them; a job left running is taken up by the stalled check of the next start |
| `HTTP_USER_AGENT`, `HTTP_TIMEOUT_MS` | User-Agent of a regular browser for every crawler request; timeout of an `html` request |
| `CRAWL_DELAY_MIN_MS`, `CRAWL_DELAY_MAX_MS` | random pause after each request to a site; the minimum must not exceed the maximum |
| `CRAWL_API_DELAY_MIN_MS`, `CRAWL_API_DELAY_MAX_MS` | the shorter pause before a request to a public job-board API (Greenhouse, Lever, Workable); the minimum must not exceed the maximum |
| `ROBOTS_CACHE_TTL_MS` | how long a site's `robots.txt` is trusted before it is read again |
| `RENDER_BROWSER_CHANNEL` | empty — Playwright's own browser; `chrome` \| `chrome-beta` \| `msedge` — one installed in the system |
| `RENDER_MAX_SCROLLS`, `RENDER_TIMEOUT_MS`, `RENDER_SCROLL_WAIT_MS` | limits of a `rendered` page: scrolls, whole page, wait for new links after a scroll |
| `APPLY_BROWSER_ENABLED` | `true` only on the machine with a screen — the button *Fill in the form* opens a visible browser there (ADR-028); `false` — no button, the API answers `409` |
| `APPLY_BROWSER_CHANNEL` | browser of the forms: empty — Playwright's own; `chrome` on the Mac — the system Chrome |
| `APPLY_BROWSER_PROFILE_DIR` | persistent profile of that browser — cookies, a solved captcha; a relative path is read from the repository root (`storage/apply-browser`) |
| `APPLY_FILL_TIMEOUT_MS` | wait for a form to appear before `APPLY_FORM_NOT_FOUND`; stays below `WEB_API_SLOW_TIMEOUT_MS`, the web waits for the whole fill |
| `QUIET_HOURS_START`, `QUIET_HOURS_END` | quiet hours, local time of the machine (21 → 7): no scheduler creates a job, queued work finishes, the first run of the day comes at the end; equal hours — no quiet (ADR-035) |
| `SEARCH_INTERVAL_MS`, `SEARCH_JITTER_MS` | how often sources are scanned — whole hours dividing a day — and the random shift of each, in milliseconds |
| `LISTING_MAX_PAGES` | most pages of a paginated listing read per scan, each after the crawl pause; a list left unread past it is incomplete |
| `LISTING_MAX_LINKS` | most links of a listing — all its pages together — sent to the LLM; once the links fill it no next page is loaded, and the listing is incomplete |
| `LISTING_LINK_FORGET_MS` | a link of a career page the LLM did not take for a posting is left out of the LLM while its text stays the same, for at most this long; so is the page of a feed entry that described no posting with a company, and a duplicate of another vacancy is taken from its stored reading |
| `FEED_PAGE_READS_PER_SCAN` | most vacancy pages of new feed entries a scan opens for the company and the place, one at a time with the crawl pause; the rest wait for the next scan (ADR-038) |
| `VACANCY_RECHECK_MS` | an extracted vacancy still listed, or not seen on an incomplete listing, is read again at most this often |
| `VACANCY_TEXT_MAX_CHARS` | most characters of a vacancy page sent to the LLM |
| `VACANCY_MIN_TEXT_CHARS` | a vacancy page read as plain HTML that gives less text and has no JSON-LD posting is read again in a browser |
| `VACANCY_EXTRACT_MAX_FAILURES` | reads in a row that give nothing usable — no text, or an LLM answer that fails the schema — before the vacancy is skipped |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | the owner's bot (`<bot id>:<secret>` from @BotFather) and the chat of the cards; both or neither — without them nothing is sent |
| `NOTIFY_SWEEP_MS` | how often cards not sent yet are picked up — whole minutes dividing an hour, in milliseconds |
| `BRAVE_SEARCH_API_KEY` | key of the Brave Search API for the discovery; empty — no discovery, the API runs without it |
| `DISCOVER_MAX_QUERIES`, `DISCOVER_CRON` | how many searches of the list one discovery run sends, the next run going on from there; its schedule (cron, server time). Brave gives 1000 free requests a month |
| `CANDIDATE_CHECK_CRON` | schedule of the check of the known boards with no fitting position or not read (cron, server time); needs no Brave key |
| `DISCOVER_BOARD_TIMEOUT_MS` | limit of reading one board during the discovery and the check |
| `DISCOVER_MAX_CARDS` | most board cards waiting for the owner's decision at once; the rest come from later runs |
| `JOB_MAIL_PROVIDER` | adapter of the mailbox: `imap` |
| `JOB_MAIL_IMAP_HOST`, `JOB_MAIL_IMAP_PORT`, `JOB_MAIL_IMAP_MAILBOX` | IMAP server over TLS and the folder read (`imap.gmail.com`, `993`, `INBOX`) |
| `JOB_MAIL_IMAP_DONE_MAILBOX` | folder a handled job alert or reply is moved to, after it is marked as read — the path of a Gmail label as Gmail shows it (`JobSearch/Done`), created by hand; empty — only marked. A dry run says whether the server has it |
| `JOB_MAIL_IMAP_USER`, `JOB_MAIL_IMAP_PASSWORD` | the mailbox and its app password (Gmail: 2-Step Verification on, then an app password); either empty — no mail reading, the API runs without it |
| `JOB_MAIL_LOOKBACK_MS`, `JOB_MAIL_MAX_MESSAGES` | window of one reading and most e-mails it looks at |
| `JOB_MAIL_INTERVAL_MS` | how often the mailbox is read — whole minutes dividing an hour, in milliseconds |
| `JOB_MAIL_TRIAGE_BATCH_SIZE` | most e-mail headers in one LLM request |
| `JOB_MAIL_TIMEOUT_MS` | connection, greeting and socket timeout of IMAP |
| `MAIL_REPLY_MATCH_WINDOW_MS` | when several applications of the company fit a reply and its position does not pick one, the one opened within this long of the reply is taken (14 days) |
| `WEB_HOST`, `WEB_PORT` | address and port of the web UI (`127.0.0.1`, `3001`) |
| `WEB_API_URL` | the API as the web server sees it — `http://<APP_HOST>:<APP_PORT>`; never sent to the browser |
| `WEB_API_TIMEOUT_MS` | limit of one request of the web server to the API |
| `WEB_API_SLOW_TIMEOUT_MS` | limit of the slow requests: adding a source (a board is read), uploading a resume (the LLM reads it), deciding a candidate |
| `WEB_ALLOWED_HOSTS` | names besides `127.0.0.1`, `localhost` and `[::1]` the web UI answers to, comma-separated, no scheme or port — the name of the machine in Tailscale; any other `Host` gets 403 (ADR-044) |
| `WEB_ALLOWED_DEV_ORIGINS` | addresses besides `127.0.0.1` / `localhost` the dev server is opened by, comma-separated — the IP of the machine with `WEB_HOST=0.0.0.0` |
| `MCP_MAX_ROWS` | most rows a list tool of an MCP server returns, whatever the client asks (default 50) |
