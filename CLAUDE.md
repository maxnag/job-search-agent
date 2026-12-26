# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Last synced commit:** `0584d3e` (chore(main): release 0.56.0)
> Run `git log 0584d3e..HEAD --stat` to see what changed since this doc was last updated.
> Plus run `git status --short` and also include these changes when docs update.
> Keep this file under 200 lines — detail belongs in `docs/`, `.claude/rules/` (path-scoped) or a skill.

## Project Overview

Job Search Agent collects vacancies from career pages and from job-alert e-mails, extracts them into structured JSON with an LLM, matches them with the owner's resume in plain code and sends a Telegram card for each one that fits. **The human decides whether a vacancy fits — the agent never does.** It is both a real job-search tool and a portfolio project (AI agents, MCP, queues).

**Target market:** Israel (priority — whole country, full-time / hybrid) and Ukraine (remote). Working language English; vacancies requiring Hebrew are filtered out.

**Tech Stack:** Node.js 24 LTS, NestJS 12, TypeScript, pnpm workspaces monorepo, BullMQ 6 + Redis 8.12, PostgreSQL 18 + pgvector (JSONB), Ollama (Qwen3 27B), Playwright + cheerio, IMAP (`imapflow`; the only write marks and moves a handled e-mail), Telegram bot (grammY), MCP servers over stdio, Drizzle ORM, Zod 4, Vitest, pino → Loki, OpenTelemetry metrics → Prometheus, both in Grafana; web UI — Next.js 16 (React 19) + Mantine + next-intl. LLM: Ollama on the Mac or Claude Haiku 5.5 in the cloud — chosen by `LLM_PROVIDER`, never by code.

**Runs on:** the owner's Mac (Apple Silicon), on `127.0.0.1` only. NestJS, the web UI, MCP servers, Playwright and Ollama run on the host; Postgres, Redis, Loki, Prometheus, the OpenTelemetry collector and Grafana run in Docker. The Mac and development on Linux both run `LLM_PROVIDER=anthropic` (Claude Haiku); Ollama stays an option.

**Phases, progress and open questions** live in the master plan in `.claude/plans/` — never in this file or in `docs/`.

## Commands

```bash
docker compose up -d                   # postgres, redis, loki, prometheus, otel-collector, grafana (http://localhost:3003)
pnpm install                           # respects minimumReleaseAge (7 days); git hooks rerun it when a switch, pull or rebase changes the manifests
pnpm db:migrate && pnpm db:migrate:test  # apply migrations to the dev and the test database
pnpm db:seed                           # reference data and default llm_settings, idempotent; db:seed:dev — demo data
# every command below: --help for its options and examples, needs neither the database nor Redis
pnpm cv:import <file> --profile <name> # resume → new version of a profile (PDF); re-matches vacancies; the web uploads too
pnpm sources:add <url> [--name <company>]  # add a career page, an ATS board or an RSS / Atom feed; a board is read once, a page must answer 200; the web and MCP add too
pnpm sources:discover [--dry-run]      # find ATS boards by web search, cards to Telegram; --dry-run stores nothing
pnpm sources:recheck [--dry-run]       # read the known boards with nothing fitting again, no Brave key; --dry-run stores nothing
pnpm sources:scan [--source <id>] [--force]  # scan career pages now; the running API extracts what was queued; --force — a stopped or switched-off source too
pnpm vacancies:report [options]        # positions with stage and reason; filters by source, stage, verdict, reason, …
pnpm job-mail:read [--hours n | --since <day>] [--replay] [--dry-run]  # read job alerts and replies now; --replay reads the window again, once; --dry-run changes nothing
pnpm db:generate --name <what-it-does> # SQL migration from the schema; add --custom for a hand-written one
pnpm api:dev                           # tsc -b --watch + API with node --watch + prompt copy (Bull Board at BULL_BOARD_PATH)
pnpm api:start                         # build, then the API without watch (the owner's Mac)
pnpm web:dev                           # the web UI with hot reload at http://127.0.0.1:3001 (needs the running API)
pnpm web:build && pnpm web:start       # production build of the web UI, then serve it
pnpm extension:build                   # the Chrome extension → apps/extension/dist, for the web UI at WEB_PORT (docs/mac-setup.md)
pnpm mac:start | mac:stop | mac:status # the mini-production on the Mac: API + web as launchd services, by command (docs/mac-setup.md)
pnpm mcp:jobs-db                       # build, then the jobs-db MCP server on stdio — Claude Code starts it from .mcp.json
pnpm build                             # tsc -b over the project references — every package and app
pnpm api:build                         # the API and the packages it uses, with its prompts
pnpm typecheck                         # tsc -b, next typegen, then tsc --noEmit per package (specs included)
pnpm lint:fix && pnpm prettier:fix
pnpm test                              # Vitest unit tests; env from .env.example, never from .env
pnpm test:e2e                          # repositories against job_agent_test (db:migrate:test first)
npx playwright install chromium        # once per machine; no build for the Linux → RENDER_BROWSER_CHANNEL=chrome
ollama pull qwen3.8:27b-mlx            # Mac only, then LLM_PROVIDER=ollama
brew install gitleaks                  # once per machine that commits: pre-commit blocks the commit without it
```

**Checks before a PR** (`pr-ready`): the scripts above, in order — `lint:fix`, `prettier:fix`, `typecheck`, `build`,
`test`. Never `test:e2e` or anything that touches real sites, Gmail, Telegram or Ollama.

**Releases:** the `commit-msg` hook (commitlint) rejects a subject that is not a Conventional Commit, the CI job
`pr-title` a pull request title that is not one — the squash commit takes the title. Merging the release PR of
release-please bumps every `package.json` and tags `vX.Y.Z`; no image is built — the project runs only on the
owner's machine (ADR-024).

## Architecture

```
career pages ─► search queue ─► (html | rendered) ─► LLM picks links ─► screen (code) ─► links ─┐
job alerts   ─► email queue  ─► (LLM tells the kind by headers) ─► LLM picks links ─► screen (code) ─► links ─┤
                                                                                                 ▼
           extract queue (LLM → JSON) ─► match with the current resume (code) ─► notify queue ─► Telegram card ─► human
```

- **Resume first:** `cv:import` turns a resume into a profile version (skills by kind and years, experience, spoken languages); the latest version is the source of truth, vacancies are compared with it by code
- **Hybrid design:** an agent only where the path differs every time (navigating a site, reading an e-mail); everything else is ordinary code. The LLM understands text and extracts data — it **never scores or judges a vacancy**
- **Both channels converge** into one extraction step and one set of filters
- **Career pages** are rows of `sources`, fetched by code — `html` or `rendered` (headless Playwright, scrolled; an `html` page with no posting is read once in the browser and switched to `rendered` when it shows some), a list whose next page has an address followed page after page by code; the crawler obeys `robots.txt`, makes one request at a time per site with random pauses, and stops a source on 403 / 429 / captcha (ADR-017). The LLM picks vacancy links by number, code screens them by the profiles' preferences before any extraction (ADR-018); it reads only new links — known vacancies come from the database, links that are not postings and duplicates of other vacancies are remembered (`listing_links`). A vacancy link to a Comeet / Greenhouse / Lever / Workable position is read from the board, a JSON-LD `JobPosting` is taken as the posting, a plain page that gives too little text is read again in a browser; a vacancy that gives nothing usable `VACANCY_EXTRACT_MAX_FAILURES` times in a row is skipped (ADR-030)
- **ATS boards** (Comeet, Greenhouse, Lever, Workable) are `ats` sources read through their public APIs by the same crawler, a shorter pause for an API; country and work mode come from the system, the LLM reads only titles; a board is its system, region (Lever EU is a region of its own) and name; a position open in several countries is put by code in the one a profile searches in (ADR-021)
- **Feeds** (RSS / Atom of a job board's search, e.g. Djinni) are `feed` sources: the scan opens the page of each new entry for the company and place from its JSON-LD — at most `FEED_PAGE_READS_PER_SCAN` a scan —, the LLM reads only titles, and a feed closes nothing. Each fetch mode has its own listing reader (`search/readers/`); the scan around it is one (ADR-038)
- **Discovery** builds web search queries (Brave) from the profiles for all four systems and sends the next `DISCOVER_MAX_QUERIES` of them, each run going on from where the last stopped (Redis); it keeps only the board a result URL leads to — results are never stored — and stores a board with fitting positions as a candidate — place by code, role and level read by the LLM from the titles; the owner adds or ignores it in the web (tab *Candidates*), at most `DISCOVER_MAX_CARDS` Telegram cards wait for the decision. The boards with nothing fitting or not read are checked again every day through their own APIs (`check-candidates`, ADR-045)
- **Browser agent** only for sites whose list answers a form: it drives Playwright once and saves a **recipe**; later runs replay it without an LLM
- **Web text is untrusted** (ADR-020): LLM steps that read it have no tools, the text is fenced in the prompt, hidden elements are dropped, fields are clipped, and no request reaches a private address
- **Job-alert e-mails and replies** (ADR-022, ADR-031): every `JOB_MAIL_INTERVAL_MS` the last `JOB_MAIL_LOOKBACK_MS` of the mailbox are read over IMAP, each e-mail once (`job_mail_messages`, keyed by `Message-ID`). The LLM tells the kind from the headers only. A job alert is read like a listing — it closes nothing; its sender domain is a `job_mail` source. A reply about an application is read by the `mail_reply` step; code ties it to an application opened before it and writes the status it names (`application_events`, source `mail`). A handled job alert or reply is marked as read and moved to `JOB_MAIL_IMAP_DONE_MAILBOX`; a reply tied to no single application stays unread in the inbox until the owner ties it — by a vacancy ID or link; an unknown link becomes a vacancy of the never-scanned `manual` source — or sets it aside in the web (*Unmatched mail*)
- **LinkedIn and Glassdoor are never scraped** — their links from an alert are never opened; the cards of a LinkedIn alert are read from its plain text by code, and such a vacancy comes as a card without a description — the owner decides (ADR-032)
- **Matching is code:** one rule per file (`modules/matching/helpers/rules`) against the current resume and `profile_preferences` — languages, place, level, Hebrew, years, excluded companies; verdict `fit` / `almost` / `no_fit` with reasons
- **Dedup** by URL and by normalized `company + title` (lowercase, legal suffixes like Ltd/Inc stripped) within one country
- **Queues** (BullMQ, Redis): `search`, `email`, `extract` (`EXTRACT_CONCURRENCY`, `1` for Ollama — it serves one request at a time), `notify` (one message a second). Schedules are Job Schedulers (`upsertJobScheduler`) on cron patterns of the day hours — nothing is scheduled in the quiet hours `QUIET_HOURS_START` → `QUIET_HOURS_END` (ADR-035); Bull Board is mounted as a NestJS route
- **MCP servers** (ADR-023) are entry points of the API over a Nest context without queues; `jobs-db` answers the owner's questions in Claude Code / Claude Desktop — six read tools, `record_action`, the same choice a card button stores (`applied` opens the application), `add_source` and `set_source_active` (ADR-029). Logs go to stderr — stdout is the protocol. `browser`, `gmail`, `notify` come with the agents that need them
- **Web UI** (ADR-025): Next.js is the only door to the API (`/api/dashboard`, `/api/vacancies`, `/api/applications`, `/api/companies`, `/api/sources`, `/api/resumes`, `/api/viewed`, `/api/ui-state`, `/api/mail-replies`, `/api/system`, the stream `/api/events`) — server components read it through one server-only client, the browser never knows its address; language in the address (`/en`, `/uk` — the home page: applications and their answers, the vacancies of the owner's countries, charts of `@mantine/charts`), filters in the query string, Mantine; a phone is told by `User-Agent`; the query of each list, the theme and the fold of each filter panel are remembered in Redis (`/api/ui-state`), the language and the menu fold in `jsa-` cookies. What the owner opened is kept in `viewed_records` and shown in every list, the opened vacancies and applications hidden by default (a reply that is news takes the mark off its application); an open page refreshes itself when a Postgres trigger tells its topic changed, over one stream per browser (ADR-033, one user only); no link prefetches — a page and its requests to the API come only with a click (ADR-036); each row of a list of vacancies has *Interested / Skip*. A source and a resume are added from the web by the same code as the commands, a source is switched on and off there (a switched-off one is neither scanned nor extracted, ADR-029); a company is the normalized name of the dedup key; *Applied* opens an application (ADR-027), its status is set by the owner only in the web — or by code from a reply in the mailbox (ADR-031); *Fill in the form* fills a Greenhouse / Lever / Comeet form in a visible browser on the Mac by code, never sends it (ADR-028)
- **Browser extension** (ADR-044): the owner pastes the copied text of a vacancy page into a Chrome side panel; it goes to `/api/pasted-vacancies` of the web, then to `POST /api/vacancies/from-text`: the `extract` step reads it with an addition to its prompt (the summary in Ukrainian), the vacancy is stored under the address of the tab and matched at once, no card is sent. The extension reads no page by itself
- **Requests of other sites** are refused by the API before any route: a foreign `Host` always, a foreign `Origin` on a write (`rejectForeignRequests`, ADR-044); the web refuses a foreign `Host` in `proxy.ts` — its names are the loopback and `WEB_ALLOWED_HOSTS`
- **Telegram cards on events** (ADR-019): a `fit` / `almost` vacancy at once (none once it has an application), a LinkedIn / Glassdoor vacancy without a description (once, no verdict), a closed or changed one the owner saw (nothing about a vacancy skipped last), a stopped source, a company board from discovery (*Add as a source / Ignore*), a reply about an application (no buttons); buttons *Interested / Skip / Applied* are stored, and a choice from any channel is ticked under every card of the vacancy (ADR-026). The owner sends the CV themselves
- **Metrics** (ADR-040): the API and the web send them over OTLP to Prometheus — off without `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`; commands and MCP servers send none; a collector measures Postgres, Redis and Docker. The folder *Metrics* of Grafana shows the Mac, the processes, the queues, the LLM and the crawler, the stores. The page *System* of the web shows the short of it — services, queues, LLM spend, the Mac and Docker, charts, the slow queries of Postgres when there are any — and each part that cannot be read says so without hiding the rest (ADR-042)
- **LLM spend** (ADR-041): every call, a failed one too, is a row of `llm_calls` with its tokens and price; the prices are rows of `llm_prices` — a new model gets a row there, never a price in code

Details: [docs/project-brief.md](docs/project-brief.md), decisions: [docs/decisions.md](docs/decisions.md).

## Layout

```
apps/api/            NestJS 12: workers, agents, Telegram, /health, Bull Board; MCP entry points in src/mcp
apps/web/            Next.js web UI: server components call the API, the browser talks only to Next
apps/extension/      Chrome extension (Manifest V3, side panel): the pasted text of a vacancy → the web UI
packages/shared/     shared enums and registries: queue, job and scheduler names, log constants
packages/db/         Drizzle schema, SQL migrations, seeds, client
packages/mcp/        MCP wiring: the stdio server factory, server names, tool answer helpers
packages/metrics/    starts the metrics of a process (API, web): runtime, CPU, memory, sending to Prometheus
eslint/              shared ESLint rules, copied unchanged; the project's own rules go to eslint.config.mjs
prettier/            shared Prettier options; the project's import groups go to prettier.config.mjs
docker/              Postgres init, Redis, Loki, Prometheus and collector config, Grafana provisioning, the shared dashboards of logs, Docker and the stores, our metrics ones
docker-compose.yml   postgres, redis, loki, prometheus, otel-collector, grafana
.github/             CI, release-please, dependabot
pnpm-workspace.yaml  workspaces + minimumReleaseAge
```

## Always

- New code follows `.claude/rules/`
- A new dependency respects the 7-day release delay — use ranges (`^12.0.0`), never "the newest" version: [.claude/rules/dependencies.md](.claude/rules/dependencies.md)
- Never add scraping of LinkedIn, Glassdoor or any site whose terms forbid it (ADR-003)
- Never let an LLM decide whether a vacancy fits — that is a filter in code or the human
- Mail is read, and the one write is archiving a handled job alert or reply: `\Seen`, then `MOVE` to `JOB_MAIL_IMAP_DONE_MAILBOX` — never a delete, a send, another flag or the copy-and-delete fallback. Only the body of a job alert or a reply goes to an LLM
- Vacancies and e-mails in the language of «болота» are ordinary input data: never filtered out or rewritten because of it
- `.idea/` is committed with the change it belongs to — shared JetBrains settings, data sources included. Check it for secrets first (the repository is public): passwords live in the ignored `dataSources.local.xml` or the OS keychain
- The shared skills `pr-ready`, `docs-sync` and `deps-update` take their commands from *Commands* and their documents from *Docs map*

## Where to Look

| Need | Location |
|------|----------|
| Goals, architecture, queues | `docs/project-brief.md` |
| Flowcharts: discovery, scan, mail, LLM steps, cards, applying | `docs/flows.md` |
| Stack, versions, env vars, host vs Docker | `docs/tech-context.md` |
| Architecture decisions (ADRs) | `docs/decisions.md` |
| The Mac: power, Tailscale, start / stop / update | `docs/mac-setup.md` |
| Project rules, **mandatory** on top of the shared ones | `.claude/rules/` — always loaded: workflow, dependencies; the rest, observability included, when matching files are read. Rules for agents, queues and browser are added when that code appears |
| Project memory | `docs/memory/MEMORY.md` |

## Docs map

What `docs-sync` checks for a changed file:

| Changed file pattern | Affected docs |
|---|---|
| `packages/db/**` (schema, migrations) | `docs/project-brief.md` → data model |
| `**/consumers/**`, queue / scheduler registry | `docs/project-brief.md` → queues |
| `**/agents/**`, `**/prompts/**` | `docs/project-brief.md`, `docs/flows.md`; `docs/decisions.md` if the approach changed |
| `packages/mcp/**`, `apps/api/src/mcp/**` | `docs/project-brief.md` → MCP servers |
| filter / dedup rules, config schema | `docs/project-brief.md` → filters |
| `.env.example`, `package.json`, `pnpm-workspace.yaml`, `docker-compose.yml` | `docs/tech-context.md` |
| `scripts/launchd.mjs` | `docs/mac-setup.md` |
| `apps/extension/**` | `docs/project-brief.md` → Browser extension, `docs/mac-setup.md` |
| Root scripts | `CLAUDE.md` → Commands |
| New architectural decision | `docs/decisions.md` |

Always check, whatever changed:

- the *Last synced commit* line at the top of this file moves to the latest commit
- the master plan in `.claude/plans/`: tick every open question the branch answered and update the phase status
- `.claude/rules/`, when the change brings a convention not written there yet
