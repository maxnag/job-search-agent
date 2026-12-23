# Job Search Agent

Collects vacancies from company career pages, ATS boards (Greenhouse, Lever, Comeet, Workable) and job-alert e-mails,
matches them with your resume in code and sends a Telegram card for each one that fits. You decide and you apply —
the agent never does. How it works, step by step: [docs/flows.md](docs/flows.md).

## Run

Needs Node.js 24, pnpm and Docker. Once:

```bash
pnpm install
cp .env.example .env              # works as is for a local run — add only the keys below
docker compose up -d              # Postgres, Redis, Loki, Prometheus, the collector, Grafana
pnpm db:migrate && pnpm db:seed
npx playwright install chromium
```

Start:

```bash
pnpm mac:start                    # on the Mac: API and web UI as background services (mac:stop, mac:status)
```

or, on any machine, in two terminals:

```bash
pnpm api:start                    # builds, then the API, queues and the Telegram bot
pnpm web:start                    # builds, then the web UI
```

Open http://127.0.0.1:3001, upload your resume on the Resumes page and add a career page on the Sources page.
The Mac in detail — power, phone access, updates: [docs/mac-setup.md](docs/mac-setup.md). Changing the code:
`pnpm api:dev` and `pnpm web:dev` reload on every save.

A vacancy found by hand: `pnpm extension:build`, load `apps/extension/dist` in Chrome, paste the copied page into its side
panel — [docs/mac-setup.md](docs/mac-setup.md#browser-extension).

## Keys (.env)

`.env.example` runs locally as it is; fill in only what you need — each variable there has a comment.
The first row is required, the rest switch a feature on.

| Key | Where | Without it |
|---|---|---|
| `LLM_PROVIDER` + `ANTHROPIC_API_KEY` | `anthropic` and a key from console.anthropic.com, or `ollama` | nothing is read |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | @BotFather, your chat id | no cards |
| `BRAVE_SEARCH_API_KEY` | api-dashboard.search.brave.com | no board discovery |
| `JOB_MAIL_IMAP_USER`, `JOB_MAIL_IMAP_PASSWORD` | Gmail address + app password | no e-mails read |
| `APPLY_BROWSER_ENABLED=true`, `APPLY_BROWSER_CHANNEL=chrome` | on the Mac | no "Fill in the form" |

Every other setting: [docs/tech-context.md](docs/tech-context.md).
