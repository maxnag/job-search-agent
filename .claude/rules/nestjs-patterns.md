---
paths:
  - "apps/api/**"
  - "packages/**/*.ts"
---

# NestJS — what this project adds

## Modules

- [ ] Modules live under `apps/api/src/modules/`
- [ ] Besides the shared folders, a module may have `agents/` (its LLM agents), `prompts/` (static prompt `.md`
      files) and `readers/` (the listing readers of `search`)
- [ ] Types shared by the app and the MCP servers live in `packages/shared`, never imported across apps

## Scanning sources (`modules/search`)

- [ ] A new fetch mode of a source is a new `IListingReader` in `search/readers/`, registered in
      `ListingReaderRegistry` — never a branch on `source_fetch_mode` in `SourceScanOrchestrator`; `fetch` asks the site
      (its refusals stop the source), `read` lets the LLM read, `closesUnseen` says whether the listing is whole

## HTTP API (`*-api` modules)

- [ ] A query or body schema takes snake_case and gives the service camelCase through `.transform()`
- [ ] A service builds the answer field by field into an interface of `packages/shared` (snake_case); a repository
      never returns such an interface — it returns its own camelCase row
- [ ] JSON built in SQL (`jsonb_build_object`) has snake_case keys; the repository maps them

## Queues (`consumers/`)

- [ ] Data and the result of a job are snake_case: the service that queues the job writes them, the consumer maps the
      data to camelCase arguments and the summary to a job result (`*-job-result.interface.ts`, a `to*JobResult`
      helper)
- [ ] A summary a command prints stays camelCase; a method that both a command and a consumer call takes its own
      camelCase request (`IScanSourceRequest`), never the job data

## Commands (`apps/api/src/cli/`)

- [ ] A command describes itself in one `SPEC: ICLISpec` constant — arguments, options, examples, notes — and reads the
      command line with `readCLI(SPEC)`; never `parseArgs` directly. A new option goes into the spec only: the help,
      the checks and the "Did you mean" suggestion follow from it
- [ ] The root module (`CLIModule`, `ScanCLIModule`) is imported **after** `readCLI`, with `await import()` — `@Module`
      runs `createConfigModule()` at import, and the env validation would kill `--help` on a machine without `.env`
- [ ] An option whose values are an enum takes `choices: Object.values(<Enum>)`; a number — `integer: true`
