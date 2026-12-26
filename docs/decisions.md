# Architecture Decision Records (ADR)

Format: **Status**, **Context**, **Decision**, **Consequences** (+/−). A decision changed later gets an
amendment or a new ADR that supersedes it — never a silent edit.

---

## ADR-001: Hybrid — agents only where the path varies

**Status:** Accepted

**Context:** navigating an unknown career page or reading a free-form e-mail differs every time; fetching,
dedup, filtering and notifying do not.

**Decision:** LLM agents only for site navigation and e-mail triage; everything else is ordinary code.

**Consequences:**
- (+) Predictable, cheap, testable core
- (+) Fewer LLM calls — matters with a single local Ollama
- (−) Two styles of code to maintain

---

## ADR-002: The LLM never judges a vacancy

**Status:** Accepted

**Context:** a model's "fit score" is unreproducible and hides why a vacancy was dropped.

**Decision:** the LLM only extracts structured data. Fit is decided by filters in code (rules in config) and,
finally, by the human through the digest buttons.

**Consequences:**
- (+) Every dropped vacancy has a named rule
- (+) Button presses become data to tune the rules
- (−) Rules must be written and kept up to date by hand

**Amendment (2026-11-23):** the rules come from the owner's resume, not only from config. The LLM extracts the
resume and every vacancy into the same fields (skills by the shared dictionary, experience, spoken languages); code
compares a vacancy with the current resume of a profile and names the reason of every mismatch. The LLM still never
decides fit.

---

## ADR-003: No scraping of LinkedIn and Glassdoor

**Status:** Accepted

**Context:** both forbid scraping in their terms and ban accounts for it.

**Decision:** their vacancies come only from Job Alert e-mails; data is taken from the e-mail itself.

**Consequences:**
- (+) No account risk
- (−) Less detail per vacancy than the page would give

---

## ADR-004: Browser recipes — the LLM navigates a site once

**Status:** Accepted

**Context:** driving Playwright with an LLM on every run is slow and non-deterministic.

**Decision:** the agent navigates once and saves a recipe (actions or a final URL); later runs replay it
without an LLM. The agent is re-engaged only when the recipe breaks. ATS boards use their public APIs.

**Consequences:**
- (+) Daily runs are fast and free
- (−) A recipe can break silently when a site changes — it must be detected and reported

**Amendment (2026-11-23):** most career pages need no agent. A source is fetched by plain code in one of two modes
set by the owner: `html` — one request, the list is in the HTML; `rendered` — headless Playwright opens the page,
waits for the network and scrolls while the number of links grows. Filters written in the source URL cover the usual
search forms. The agent and its recipe stay for sites whose list comes only as the answer to a form (ADR-017).

**Amendment (2026-11-24):** an ATS board is no longer a branch of the agent. A board on Comeet, Greenhouse or Lever is
a source of its own (`ats`), read by code through the system's public API (ADR-021); the agent never detects or
drives it.

---

## ADR-005: Redis for BullMQ, Ollama on the host

**Status:** Accepted

**Context:** BullMQ 6 offers a Postgres backend, but it is new. Docker on macOS has no Metal access.

**Decision:** BullMQ on Redis 8.10 in Docker; Ollama runs natively on the Mac.

**Consequences:**
- (+) Proven queue backend; GPU-accelerated local LLM
- (−) One more container; Ollama is outside `docker compose`

---

## ADR-006: pnpm workspaces with a 7-day release delay

**Status:** Accepted

**Context:** supply-chain attacks usually ship in fresh releases and are pulled within days.

**Decision:** pnpm monorepo with `minimumReleaseAge: 10080`; the same one-week rule for Docker image tags.

**Consequences:**
- (+) Freshly compromised versions never install
- (−) Fixes arrive a week later; urgent ones need `minimumReleaseAgeExclude`

---

## ADR-007: ESM across the monorepo

**Status:** Accepted

**Context:** the NestJS 12 core, the MCP SDK and the Ollama client are ESM-first.

**Decision:** `"type": "module"` everywhere, `module` / `moduleResolution: nodenext`; relative imports carry `.js`.

**Consequences:**
- (+) No dual-package hazards, top-level `await` in entry points
- (−) Every relative import needs an extension; CommonJS-only tools need care

---

## ADR-008: Drizzle ORM

**Status:** Accepted

**Context:** the schema needs JSONB with types and pgvector (`vector`, HNSW, `cosineDistance`) for a possible RAG;
raw SQL must stay first-class.

**Decision:** `drizzle-orm` with the `pg` driver and `drizzle-kit` for SQL migrations; no generated client.

**Consequences:**
- (+) Typed queries, plain SQL migrations under review, raw SQL through the `sql` template
- (−) No `down` migrations (see ADR-014); triggers and extensions are hand-written custom migrations

---

## ADR-009: Vitest with SWC, `tsc` for the build

**Status:** Accepted

**Context:** Jest needs extra work for ESM; esbuild emits no decorator metadata, which Nest DI needs.

**Decision:** Vitest with `unplugin-swc` for tests only; `tsc -b` with project references builds and type-checks.

**Consequences:**
- (+) One compiler for the build, which checks types as it builds; ESM tests out of the box
- (−) Tests compile with SWC, which checks no types — `pnpm typecheck` covers the specs

---

## ADR-010: Zod 4 for every schema

**Status:** Accepted

**Context:** env, DTOs and LLM answers all need runtime validation and a TypeScript type.

**Decision:** Zod 4 — one schema gives the type, the validation, the JSON Schema sent to the LLM
(`z.toJSONSchema`, the Anthropic `zodOutputFormat`) and the env validation of `@nestjs/config` (Standard Schema).

**Consequences:**
- (+) No drift between a type and its validation
- (−) Provider JSON Schema support is a subset — a schema may need adjusting per provider

---

## ADR-011: grammY for Telegram

**Status:** Accepted

**Context:** the digest needs inline buttons and callback queries, typed.

**Decision:** grammY.

**Consequences:**
- (+) TypeScript-first, maintained, small
- (−) Its own middleware model next to Nest's

---

## ADR-012: The LLM provider is a setting

**Status:** Accepted

**Context:** development runs on Linux without Ollama; production is the Mac with Ollama. Code must not care.

**Decision:** a port (`LLMClient`) with Anthropic and Ollama adapters, chosen by `LLM_PROVIDER`; a model per step
(`LLM_MODEL_MAIL`, `LLM_MODEL_EXTRACT`, `LLM_MODEL_NAVIGATION`). Supersedes the "Haiku only as a fallback" note.

**Consequences:**
- (+) Moving to the Mac changes `.env`, not code; a step can use a stronger model alone
- (−) Two adapters to keep in step; structured-output features differ between providers

**Amendment (2026-11-23):** `.env` holds only the provider (`LLM_PROVIDER`, its key or URL, the timeout). The model
and the request parameters of each step live in the `llm_settings` table (provider + step), tuned by hand; the
`LLM_MODEL_*` keys are gone. The parameters are one JSONB under the provider's own names — Anthropic
`{ max_tokens, thinking, effort }` (no temperature), Ollama `{ num_predict, temperature, num_ctx, … }` — checked by
the provider's Zod schema; there is no separate column for any of them. The seed only inserts missing rows, so a
tuned row survives `pnpm db:seed`. It gives both providers a row per step: Haiku 5.5 for Anthropic, one local model
(`qwen3.8:27b-mlx`) for every Ollama step.

---

## ADR-013: Releases by release-please, the image is the artifact

**Status:** Accepted

**Context:** bumping versions in every commit conflicts between branches and on `--amend`.

**Decision:** Conventional Commits (commitlint hook); release-please keeps a release PR with one version for the
monorepo and `CHANGELOG.md`; its merge tags `vX.Y.Z` and builds the `apps/api` image to GHCR after a Trivy scan. The image part is superseded
by ADR-024.

**Consequences:**
- (+) A version is bumped once, in the release PR; history drives the changelog
- (−) PR titles must be conventional — the squash merge uses them

---

## ADR-014: Migrations go forward only

**Status:** Accepted

**Context:** `drizzle-kit` has no `down`; a hand-written rollback is rarely tested.

**Decision:** an applied migration never changes; a mistake is fixed by a new migration; `pg_dump` before a risky
one. Migrations run only by an explicit command, never on application start.

**Consequences:**
- (+) One linear, reviewed history; no untested rollback code
- (−) Undoing a change takes a new migration

---

## ADR-015: Logs to Loki over OTLP, viewed in Grafana

**Status:** Accepted

**Context:** queue jobs and agents run unattended; their logs must be searchable after the fact.

**Decision:** pino (`nestjs-pino`) writes JSON; with `OTEL_EXPORTER_OTLP_ENDPOINT` set it also pushes to a local
Loki over OTLP. Loki labels are only resource attributes; every other field is structured metadata. Grafana with a
provisioned dashboard runs next to Loki in Docker.

**Consequences:**
- (+) Search by any field (request id, vacancy id) without a label explosion; the same code ships to Grafana Cloud
- (−) Two more containers; Loki and Grafana are unauthenticated and must stay on `127.0.0.1`

---

## ADR-016: A profile is the latest version of a resume

**Status:** Accepted

**Context:** the search starts from the owner's resume; there may be several profiles (developer, cook …), and a
resume changes over time.

**Decision:** `pnpm cv:import <file> --profile <name>` parses the file by its extension (PDF now, other formats are
new parsers), the LLM extracts it into one schema, and the result is a new resume version of the profile. The LLM
only lists names and dates: the skills named in each job and the skills claimed in the summary or skills section.
Years are counted by code from the job periods (a year without a month runs January to December, overlaps count
once); a skill named only in a job's stack is kept with its years but is not claimed; the dictionary's `implies`
adds periods (TypeScript → JavaScript). The latest
imported version is the only source of truth — there are no manual corrections on top: a mistake is fixed in the
resume and imported again. The same file again changes nothing; a file seen before becomes current again. The file
is kept under `STORAGE_DIR`, never in git.

**Consequences:**
- (+) One source of truth, reproducible from a file; matches can point at the resume version they used
- (+) A new resume format is one parser class
- (+) Years are reproducible: the same file gives the same numbers
- (−) Extraction quality depends on the prompt and the model; a job without a stack line adds no years to any skill

**Amendment (2026-11-23):** the scan is reviewed by the owner before any search. Every skill of a version has a
switch `resume_skill_is_hidden`: the owner hides what the resume names but is not theirs (a language only in a
project's stack). A hidden skill takes no part in matching. The switches follow the current version: a new or
restored version gets the hidden set of the version that was current, by skill key. The resume stays the source of
the skills; the switch only decides which of them count.

**Amendment (2026-11-28) — the web and a wrong file:**
- A resume is uploaded from the web as well as by `cv:import`; both run one import (`importContent`), and the latest
  upload is the current version. The web takes a PDF only; whatever precedes `%PDF-` in the first 1024 bytes is cut
  off, as PDF readers do
- **The LLM tells first whether the document is a resume** (`is_resume`: the jobs of one person with their years, the
  skills, what was done in each job). A manual, an article or a vacancy fails with `RESUME_NOT_RECOGNIZED` before
  anything is stored — the current version and the verdicts stay as they were. Deciding the kind of a document is not
  judging a vacancy (ADR-002)
- **A job date is `YYYY` or `YYYY-MM`, checked by the schema.** An unread date used to drop the job from the years or
  stretch it to today without a word; now the import fails with `LLM_OUTPUT_SCHEMA_INVALID` and changes nothing
- The same file uploaded again writes its file back if the disk lost it (a database moved to another machine), so the
  version can be opened again. A relative `STORAGE_DIR` is read from the repository root — the API runs in `apps/api`,
  the commands in the root, and both see one folder

**Amendment (2026-11-29) — contacts:** a version keeps the contacts of the resume in `resume_data.contacts`: the
e-mail, the phone, LinkedIn, GitHub and the other links are found by code in the text, the name and the city are read
by the LLM. A version read before contacts were kept gets them on the next upload of the same file — the stored text
is read again and only the contacts of the answer are kept; a failure leaves the version without them

---

## ADR-017: Career pages are the input, crawled politely

**Status:** Accepted

**Context:** the owner keeps a list of company career pages, often with the filters already in the URL. Sites tolerate
a reader, not a bot that hammers them; ADR-003 already rules out fighting a site that does not want to be read.

**Decision:** a source is a row of `sources` added by hand: a URL and a fetch mode (`html` or `rendered`, ADR-004
amendment). Every request goes through one crawler:
- `robots.txt` of the host is read before any page and obeyed (RFC 9309: the `*` group, longest match, `Allow` wins a
  tie); a host whose `robots.txt` does not answer gets no request at all until it does
- one request at a time per host, a random pause between `CRAWL_DELAY_MIN_MS` and `CRAWL_DELAY_MAX_MS` after each,
  the User-Agent of a regular browser, a timeout on every request
- 403, 429 or a challenge page (Cloudflare, DataDome, PerimeterX) stops the source (`source_status = blocked`), a
  forbidden path stops it as `blocked_by_robots`; the owner is told and switches it back by hand
- no proxy rotation, no captcha solving, no retry against a refusal
- sources are scanned every `SEARCH_INTERVAL_MS`, each shifted by a random part of `SEARCH_JITTER_MS`

**Consequences:**
- (+) A site sees a slow, regular visitor; the owner learns at once when a site says no
- (+) One place holds every politeness rule for both fetch modes and for vacancy pages too
- (−) A site behind a challenge stays unread — its vacancies must come from e-mail alerts

**Amendment (2026-11-24):** a listing split into pages is read page after page, by code: the next page is the one
`rel="next"` or a "Next" link names, else a numbered link exactly one page ahead (an offset — any step ahead), else
the number after the current one in a row of page numbers, else a "Load more" link to the same page with another
query — never a page further ahead, which would skip one. Every page goes through the same crawler — `robots.txt`,
the address guard, the pause — in the mode of the source, at most `LISTING_MAX_PAGES` pages, and a page already read ends the list. A refusal of a later page is a gap, not a stop:
a path `robots.txt` forbids, a failed or missing page, a refused address leave the pages read written and the
listing incomplete (ADR-019 amendment) — the first page was allowed and read. 403, 429 or a challenge on any page
still stops the source

**Amendment (2026-11-29) — the fetch mode is chosen by code:** a page added from the web or `sources:add` starts as
`html`. A scan of an `html` source that finds no posting — no link, or none the LLM takes for a posting — reads the same
page once more in the headless browser; postings there switch the source to `rendered` for good (one `log` line,
`Source fetch mode switched`), none keep it `html` and it is tried again at its next empty scan. A failure of that
reading keeps the plain HTML result. Code never switches a source back — `rendered` sees all that `html` sees

---

## ADR-018: Screen by title before extraction

**Status:** Accepted

**Context:** most links of a career page are vacancies the owner does not want (sales, QA, another country). Reading
each of their pages with the LLM costs time and money for nothing.

**Decision:** two LLM steps with code between them. `listing`: cheerio reduces the page to numbered links with the
text around each; the LLM returns the links that are single vacancies — by **number**, never by URL — with title,
place, role family and level from the title. Code then screens each position against the preferences of every
profile (`profile_preferences`: role families, lowest level, places by country with work modes and excluded cities,
excluded companies); a position no profile wants is stored as `skipped` with the reason. Only the rest go to
`extract`, which reads the vacancy page into the fields of the profile. A page whose text hash did not change is not
read by the LLM again. `pnpm vacancies:report` shows every position with its stage and reason, so the owner can check
that the screening drops nothing they need.

**Consequences:**
- (+) The LLM reads only pages that may fit; a skipped position keeps a named reason (ADR-002)
- (+) The LLM cannot invent or redirect a URL — it can only pick a link the page has
- (−) A title that hides its role ("Hero #3") is classified by guess; the report is the safeguard

**Amendment (2026-11-29):** a scan gives the `listing` step only what it has not read. A vacancy of the same source
the LLM read before (`vacancy_listing_read_at`, matched by URL — on a board under the same title) takes its reading
from the database; a match by the dedup key of another source never does. A link of a career page the LLM did not
take for a posting is stored in `listing_links` with the hash of its text and the text around it, and is left out
while the hash is the same, for at most `LISTING_LINK_FORGET_MS`; a link gone from a whole listing is forgotten. An
answer that names no posting at all may be a failure of the model, so its new links are not stored. A board position
the LLM did not return is no longer dropped: the board lists only postings, so it stays a vacancy without a role
family and a level, and its page is extracted. A position dropped by code before the LLM keeps no reading, so a
change of the preferences sends it to the LLM. Screening by code still runs on every scan.
- (+) An unchanged listing costs no LLM call — on the Mac the GPU stays idle through a scan wave
- (+) A vacancy the LLM missed is missed for at most `LISTING_LINK_FORGET_MS`, a board position never
- (−) A "General application" of a board now goes to extraction; a lone new link of a page that is not a posting goes
  to the LLM on every scan

**Amendment (2026-12-15):** most `listing` calls repeated readings the memory did not keep. A position that does not
become a vacancy of its source by its own URL — the same company + title in the country as another vacancy, a second
position of one title on the same listing, or the URL of a vacancy of another source — is a duplicate: it is stored in
`listing_links` with its hash and the reading of the LLM (`listing_link_reading`), and the next scans take it from
there while the hash is the same, for at most `LISTING_LINK_FORGET_MS`; the scan then matches it with the same
vacancy as before. An answer that names no posting is stored like any other when the source has no open vacancy —
nothing can be closed by mistake, and the page is read whole again after `LISTING_LINK_FORGET_MS`; with open
vacancies it stays a possible failure of the model, and its new links are not stored. The links of the browser reading
of a plain HTML page with no posting are stored too. At the extraction, the page of a vacancy never extracted that says
the position is closed keeps its hash (`vacancy_text_hash`): while the listing still shows the position and the page
stays the same, the vacancy is closed again without the LLM. An extracted vacancy keeps the hash of its extraction, so
a page that reopens is never taken for unchanged.
- (+) A listing whose positions are all known, duplicates included, costs no LLM call; so does a career page with no
  vacancies, until a new link appears
- (−) A duplicate the LLM misread keeps its reading for up to `LISTING_LINK_FORGET_MS`, like a link it did not take for
  a posting

---

## ADR-019: Notifications on events, not a digest

**Status:** Accepted

**Context:** a scheduled digest delays a good vacancy by hours and repeats what the owner has already seen.

**Decision:** a card goes to Telegram as soon as something happens: a vacancy matched as `fit` or `almost` against the
current resume, a vacancy the owner was told about closed or changed, a source stopped. `no_fit` is never sent.
A card is sent once per vacancy and profile — a new resume version inherits the time the card was sent. Cards that
could not go out (no bot configured yet, Telegram down) are picked up every `NOTIFY_SWEEP_MS`. The bot runs by
long polling inside the API — no webhook, no public address — and answers only its own chat; a button press is
stored in `vacancy_actions` with its history.

**Consequences:**
- (+) A good vacancy reaches the owner within one scan
- (+) No duplicates across scans and resume versions
- (−) A busy scan may send several messages in a row; the notify queue sends at most one per second

**Amendment (2026-12-08):** a vacancy whose latest choice is *Skip*, from any channel, gets no card at all — not
matched (a new resume version included), not without a description, not closed, not changed. Its data change as
usual; only the bot keeps quiet, and the cards waiting in the queue are checked again when they are sent. A later
*Interested* or *Applied* lifts it. A reply about its application still comes (ADR-031)

**Amendment (2026-11-24):** a vacancy gone from its listing is closed only when the scan saw the whole listing. A
scan reports its gaps — pagination left unread (`rel="next"`, a "Next" link in English, Hebrew or Ukrainian, a
numbered page or offset ahead, a row of page numbers or of numbered buttons, a "Load more" button or link — past
`LISTING_MAX_PAGES`, on a page not read, or with no address to follow, ADR-017 amendment), the `LISTING_MAX_LINKS` cut, a `rendered` page whose links still grew when
the scrolling stopped. A listing with a gap closes nothing: an extracted vacancy not on it is read again on its own page
once it is due (`VACANCY_RECHECK_MS`), and the page decides — gone or saying the position is closed. The signs are
found by code, not by the LLM, and are wide on purpose: a false gap only delays a closing, a missed one sends the owner
a false "closed" card. An ATS board answers with the whole list and has no gaps

---

## ADR-020: Text from the web is untrusted

**Status:** Accepted

**Context:** a vacancy page is written by someone else. Its text may try to steer the LLM (prompt injection), and its
links may point the crawler at the owner's machine or network (SSRF).

**Decision:**
- the LLM steps that read web text have **no tools**: one call, the answer constrained by a JSON schema and checked by
  Zod; fit is decided by code (ADR-002). The worst an injection can do is fill a field wrongly, as a lying posting
  would
- the page text goes into the prompt fenced as `<posting>…</posting>`, the links as `<links>…</links>`; any such tag
  inside the text is removed, and each prompt says the fenced text is data, never an instruction
- hidden elements (`hidden`, `aria-hidden="true"`, inline `display:none` / `visibility:hidden`) are replaced with a
  space before the text reaches the LLM
- fields are clipped by code after validation (title 200, company 120, city 80, summary 1000 characters, at most 50
  skills of a kind) — not refused by the schema, so one planted field cannot fail the scan of a whole page
- every request, every redirect hop (`html` follows redirects by hand) and every request of a rendered page is
  refused when its host resolves to a loopback, private, link-local, carrier-grade NAT, multicast or reserved
  address (`PRIVATE_ADDRESS`, not retried); such a vacancy is skipped with the reason
- Telegram cards escape every field and disable link previews

**Consequences:**
- (+) An injection cannot act, leak or decide; it can only mislead one vacancy, which the owner still reviews
- (+) A link on a page cannot reach Bull Board, Redis, Postgres or a cloud metadata endpoint
- (−) Text hidden by a CSS class is not recognized; a host that changes its DNS answer between the check and the
  request (DNS rebinding) and a redirect inside the browser are not caught before the request is made
- (−) Agents with tools (the browser and mail agents) need more: a domain allowlist in the tool code, a step and
  budget limit, and their output treated as data checked by code

**Amendment (2026-11-29) — the connection goes to the checked address:** every `html` request, board API call and
`robots.txt` read connects through one `undici` agent whose `lookup` resolves the host once, refuses it when any of its
addresses is private (`PRIVATE_ADDRESS`) and hands the connection that very address — a host can no longer answer the
check with a public address and the connection with a private one (DNS rebinding). The check before each request and
each redirect hop stays, for a clear error. Chromium resolves names itself: a `rendered` page keeps the check of each
of its requests, and rebinding between that check and the browser's own lookup remains possible there

---

## ADR-021: ATS boards through their APIs, companies found by web search

**Status:** Accepted

**Context:** many companies, Israeli start-ups most of all, publish their vacancies on an applicant tracking system
(Comeet, Greenhouse, Lever) instead of their own site. Each system has a public job-board API — the positions of one
company, with country and work mode as fields — but none can search across companies. The owner cannot list every
such company by hand.

**Decision:**
- **A board is a source** with `source_fetch_mode = 'ats'`; `source_url` is the canonical link of the board, and the
  system and board are read from it — no new columns in `sources`. One client per system lists the positions and
  reads one posting; its answer is checked by a Zod schema per position, and a board whose answer does not match
  fails with `ATS_RESPONSE_INVALID`
- **The requests go through the crawler** (ADR-017): `robots.txt`, the address guard, one request at a time per host
  and a stop on 403 / 429 apply unchanged. A public API made for programs gets a shorter pause
  (`CRAWL_API_DELAY_MIN_MS` … `CRAWL_API_DELAY_MAX_MS`); Comeet has no API without a company token, so its hosted page
  is read with the pause of a site and the positions come from the JSON the page embeds
- **The `listing` step stays** but reads only titles: role and level come from the LLM, country, city and work mode
  from the system where it gives them. Positions in a country no profile searches are dropped by code before the LLM.
  An extracted vacancy keeps the position id of the system (`vacancy_external_id`); its text comes from the posting
  API, and a posting that is gone closes the vacancy
- **The country is part of the dedup key:** one title of one company in two countries is two vacancies
  (`vacancy_dedup_key` + `vacancy_dedup_country`; an unknown country joins the row of any country)
- **Companies are found by code, decided by the owner.** `sources:add <link>` adds any board or career page by hand.
  Discovery builds web search queries from the profiles (`site:<board domain> <country> "<role>"`, at most
  `DISCOVER_MAX_QUERIES`, on `DISCOVER_CRON`), reduces each result URL to a board and keeps nothing else of the
  results. A board not yet known is listed through its API and stored in `source_candidates` with what the system
  answered: company, positions, how many pass the screening by company and place, a few examples. A board with a
  passing position becomes a Telegram card with *Add as a source* / *Ignore*; at most `DISCOVER_MAX_CARDS` cards wait
  for a decision. *Ignore* is final; a board with nothing passing is checked again after `DISCOVER_RECHECK_MS`
- **No LLM in discovery,** and no key — no discovery: without `BRAVE_SEARCH_API_KEY` the schedule is removed with one
  warning and the API runs as before

**Consequences:**
- (+) A board is read in one request without page noise; country and work mode are facts, not guesses
- (+) The terms of the web search are kept: its results are never stored or logged — the database holds only what the
  tracking system answered
- (+) A new company reaches the owner as one card, and becomes a source only by the owner's press
- (−) A company the search engine has not indexed, or one on another system (Workday, Ashby …), still needs
  `sources:add` or a career page source
- (−) The candidate count may be large; cards come in batches as the owner decides the open ones

**Amendment (2026-11-28) — candidates are decided in the web:** the tab *Candidates* of the web shows every board the
discovery found, the proposed ones first, with *Add* / *Ignore* — the same decision as the buttons of a card. So the
cards no longer carry the backlog: a run sends cards only for the boards it found or checked again and proposed, at
most `DISCOVER_MAX_CARDS` waiting; older proposed boards without a card wait in the web. *Add* creates the `ats`
source and queues its first scan. The card of a board decided in the web keeps its buttons unticked — the message id
of a candidate card is not stored

**Amendment (2026-11-29) — discovery reads the roles:** "No LLM in discovery" is replaced. The titles of the positions
that pass by company and place go to the same `listing` step a scan uses; the LLM reads role and level, the rules of the
profiles decide (ADR-002). A board where no wanted role is left is `empty`. When the LLM fails, the board is counted by
company and place only, with a warning — a board is never lost to an LLM error

**Amendment (2026-12-05) — regions of a system:** a board is its system, its **region** and its name. Lever keeps the
boards of its EU customers apart: `jobs.eu.lever.co` and `api.eu.lever.co` answer for other data than `jobs.lever.co`
and `api.lever.co`, one site name in the two regions is two boards. Greenhouse serves the boards kept in the EU on
`*.eu.greenhouse.io` and every board on `*.us.greenhouse.io`, but its one public API and its main hosts serve the
boards of both — those hosts are mirrors of the main region. Comeet has one region. The hosts of each system name the
region they serve (`ATSRegionEnum`), `parseATSBoard` reads the region from the host in one place, and the links of a
board and of its application form, the API and `boardIdentity` follow the region; a candidate keeps it in
`source_candidate_ats_region`. Discovery narrows the search to the domain of the system (`site:greenhouse.io`,
`site:lever.co`) so that boards of every region are found by the same number of queries; a result that is no board is
dropped by `parseATSBoard`. A description link of a job alert that is not a position of a known board is read as a
page with a warning instead of failing the extraction

**Amendment (2026-12-22) — Workable:** a board `apply.workable.com/<board>` is an `ats` source, read through the
documented public API `www.workable.com/api/accounts/<board>`. Its page shows the first vacancies of all countries and
hides the rest behind a button, and its filter does not change the address, so the page cannot be read whole.
- **A position may have several places** (`places` of `IATSPosition`): the API repeats a job for each of its places, the
  rows are joined by `shortcode`. `placePosition` puts the position in the first place the place rule of some profile
  accepts, else in the first of all; a scan, the count of a new source and the discovery call the same helper. Taking
  the first country would drop a job open in a searched country listed later
- **The work mode is known only for a remote job:** `telecommuting: false` is an office or a hybrid one, the text decides
- **The text of a job comes from the whole list with descriptions** — the API has no request for one job. A job missing
  from it is gone and closes the vacancy, unless some rows failed the schema
- **Discovery does not search for Workable boards:** a fourth system makes more queries than the default
  `DISCOVER_MAX_QUERIES`, and the limit cuts the last country. `searchSite` of the system turns the search on
- **Its application form is not filled in:** the page of the position is opened as is (ADR-028)
- Rejected: the internal API the page itself calls — not documented, and its country filter is done by our code

**Amendment (2026-12-26) — the discovery goes through its searches in turn:** every run sent the same queries and read
the same first 20 results, so about nine boards of ten were known already, and the free requests of the month ran out.
- **Workable boards are searched for** (`site:apply.workable.com`), which replaces the point above: nearly every board a
  trial search returned was new, against none to two per query on the other systems
- **The searches are one list** — system × country × role, pages 1 and 2 — and a run sends the next
  `DISCOVER_MAX_QUERIES` of it. The place is a field in Redis; it moves once the boards found are read, so a run that
  stops halfway repeats its searches and loses nothing. One failed search waits for the next round
- **A system that refuses the crawler** is left alone for the rest of the run; its boards are stored as `unread` and read
  by the daily check (ADR-045)
- Rejected after a trial: searching only fresh pages (`freshness`) — nearly empty, and the date of the search engine is
  days later than that of the posting; reading deeper — page 5 repeats page 2, page 10 is empty

## ADR-022: Job-alert e-mails over IMAP, the kind told from the headers

**Status:** Accepted

**Context:** LinkedIn, Glassdoor and the job boards that may not be crawled reach the owner only as job-alert e-mails,
and many companies send their own alerts. The mailbox is personal: most e-mails are not about work, and a recruiter's
letter is private. The owner reads mail in Gmail today, but may move to another provider.

**Decision:**
- **A port with one adapter per provider:** `IJobMailProvider` opens a mailbox, `IJobMailbox` lists the headers of a
  window and fetches one message; `JOB_MAIL_PROVIDER` picks the adapter. The first one is IMAP with a Gmail app
  password (`JOB_MAIL_IMAP_*`) — no OAuth client and no Google project
- **Read-only is enforced by code:** the folder is opened with `EXAMINE`, a message is fetched with `BODY.PEEK`, and
  the adapter has no command that stores flags, moves, deletes or sends. An e-mail stays unread if it was unread
- **A window, never the history:** each run looks at the last `JOB_MAIL_LOOKBACK_MS` (at most
  `JOB_MAIL_MAX_MESSAGES` e-mails), every `JOB_MAIL_INTERVAL_MS` on the `email` queue. Every e-mail looked at is
  a row of `job_mail_messages`, keyed by its `Message-ID` header — the same key whatever the provider — so no e-mail
  is classified or read twice
- **The kind is told by the LLM from the headers only** — sender name, sender domain and subject, fenced as data
  (ADR-020): `job_alert`, `recruiter` or `other`; an e-mail the answer leaves out counts as a job alert. A list of
  senders would miss every new mailing. **Only a job alert has its body fetched;** the body of any other e-mail is never
  read, so a private letter never reaches a cloud LLM
- **A job alert is read like a listing:** its links are unwrapped from redirects, cleaned of tracking and service
  links; the `listing` step picks the vacancies by number and code screens them by the profiles (ADR-018). An alert is
  never the whole list, so it **closes nothing**. The sender domain becomes a source (`source_fetch_mode = 'job_mail'`,
  `mailto:@<domain>`) that the scanner never fetches; switching it off ignores its next alerts
- **LinkedIn and Glassdoor links are never opened** (ADR-003): a link rule per site keeps the canonical vacancy link
  and marks it not to be fetched. Its description is looked up on the company's ATS board (Comeet, Greenhouse, Lever)
  by a Brave query `site:<board> "<company>"`; the same title of the same company in the same country is that vacancy,
  and its posting is read through the board API (`vacancy_text_url`). Not found — the vacancy stays `listed` without a
  card, and the search is repeated after `JOB_MAIL_TEXT_RECHECK_DAYS`, at most `JOB_MAIL_TEXT_MAX_SEARCHES` times
- **A refused password stops the reading:** the schedule is removed until the API restarts and one Telegram notice
  says so; a lost connection is retried like any transient failure

**Consequences:**
- (+) Any mailing works without configuration, and the owner's private mail stays out of the cloud
- (+) Another provider is one adapter; the rest of the pipeline is the one of the career pages
- (+) A LinkedIn vacancy becomes a full card only from the company's own posting — nothing is scraped
- (−) A vacancy of a company without a public ATS board, seen only on LinkedIn, never gets a card
- (−) An app password grants the whole mailbox to whoever holds it; it lives only in `.env` on the owner's machine

**Amendment (2026-12-05):** a reply about an application is read too, and a handled e-mail is archived (ADR-031). The
body of a `recruiter` e-mail is fetched and sent to the LLM; the folder is opened by `SELECT` for a reading and by
`EXAMINE` for a dry run. The one change the adapter makes is `archive`: the `\Seen` flag on a handled job alert or reply,
then `MOVE` to `JOB_MAIL_IMAP_DONE_MAILBOX`. Nothing is deleted, sent or flagged otherwise; `other` stays as it was

**Amendment (2026-12-05) — LinkedIn and Glassdoor:** the description of such a vacancy is no longer looked up on the
company's ATS board; the vacancy comes as a card without a description (ADR-032). The cards of a LinkedIn alert are read
from its plain text by code, and the sender of an alert is never taken as the company of its positions

## ADR-023: MCP servers are entry points of the API; reads plus one write

**Status:** Accepted

**Context:** the owner wants to ask about their own search in plain words — "where did I apply this week", "why is this
vacancy no_fit" — from Claude Code or Claude Desktop, and the future agents need tools. The answers already live in
the database behind the API's repositories; the report command (`vacancies:report`) has the same filter. A package
cannot import the application, so servers inside `packages/mcp` would duplicate every query.

**Decision:**
- **An MCP server is an entry point of `apps/api`** (`apps/api/src/mcp/<name>.server.ts`): a Nest application context
  of `MCPModule` — config, logger, database and the tools module — without HTTP, queues or Redis. `packages/mcp` keeps
  only the wiring: `startStdioServer` (stdio transport, close on the end of stdin or a stop signal) and the answer
  helpers `toolResult` / `toolError`
- **A server ships with the agent that needs it:** `jobs-db` now; `browser` with the browser agent, `gmail` and
  `notify` with the reading of recruiters' replies. No empty server is kept
- **`jobs-db` reads, and writes one thing:** six read tools (`find_vacancies`, `get_vacancy`, `list_applications`,
  `pipeline_summary`, `list_sources`, `list_source_candidates`) and `record_action` — the owner's choice
  (`applied` / `interested` / `skipped`) stored exactly as a card button stores it, without a Telegram message
  (`vacancy_action_message_id` is nullable). A repeat of the latest choice about a vacancy, from any channel, is not
  stored again. Nothing else can be changed or deleted through MCP
- **A tool is one class** with its private input and output Zod schemas; the SDK validates the input and checks the
  output. The answer is `structuredContent` plus a one-line summary and the same JSON as text. A list is capped at
  `MCP_MAX_ROWS` whatever the client asks, with the total
- **Errors carry a code, never a cause:** a refusal the client can act on (`VACANCY_NOT_FOUND`) is answered with its
  code; any other failure is logged to stderr with its cause and answered `TOOL_FAILED`. The SDK would put an
  exception's text into the answer, so every call goes through one runner that catches it
- **stdout belongs to the protocol:** the logger of a server writes to stderr (and Loki), Nest starts with only
  `error` / `fatal`, a build before the start writes to stderr too
- **Web text stays data** (ADR-020): every tool that returns titles, companies or extracted fields says so in its
  description; the client model must not follow instructions found in them. Nothing from the mailbox but what is
  already a vacancy, and no secret or `llm_settings` row, is ever returned
- **The same database role** as the API; the write is limited by code

**Amendment (2026-11-29):** `record_action` with `applied` opens the application of the vacancy (ADR-027);
`list_applications` carries its status, channel and day of the status — read-only, statuses change only in the web

**Amendment (2026-12-03):** two more writes, `add_source` and `set_source_active` (ADR-029)

**Consequences:**
- (+) One filter for the command and the tool; the queries are the API's own, covered by its e2e tests
- (+) The owner's questions need no SQL and no new UI; a choice made in a conversation counts like a button
- (−) A server starts a Nest context (about a second) and needs the built API (`pnpm api:build`)
- (−) The client sees everything the tools return — the vacancies, verdicts and profile names go to the cloud model

---

## ADR-024: No image — the project runs only on the owner's machine

**Status:** Accepted (supersedes the image part of ADR-013)

**Context:** the API, the MCP servers, Playwright and Ollama run on the host of the owner's Mac; Docker holds only
Postgres, Redis, Loki and Grafana. There is no production and no deploy. The `apps/api` image was built on every
release and on every PR that touched the dependencies, scanned by Trivy and pushed to GHCR — and never run.

**Decision:** no `Dockerfile`; CI checks the code only, a release is the version bump, `CHANGELOG.md` and the tag.
Dependencies stay checked by `pnpm audit` in CI; the one-week delay still applies to the images of
`docker-compose.yml`.

**Consequences:**
- (+) Shorter CI and release runs; no image to keep secure that nobody uses
- (+) No build sets `APP_VERSION`: the API reports the version of `apps/api/package.json`, which the release bumps;
  `APP_VERSION` overrides it
- (−) A deploy, if it ever comes, starts with a new image and a new ADR

---

## ADR-025: Web UI — Next.js as the only door to the API, on localhost

**Status:** Accepted

**Context:** the owner wants to see the vacancies, companies and sources, filter the vacancies, open a description by
its link and make the same choice a card button makes — from a browser, later from a phone or a tablet over
Tailscale. Telegram shows one vacancy at a time; `vacancies:report` and the MCP server answer questions but show no
list to work through. There is no production: the UI lives on the owner's machine, next to the API.

**Decision:**
- **`apps/web` is a Next.js app (App Router, React)**, chosen over Nuxt so the owner learns React
- **The browser talks only to Next:** server components and server actions call the NestJS API through one
  server-only client (`fetch`, a timeout, Zod on every answer); the address of the API never reaches the browser,
  and the API keeps no CORS
- **Mantine** is the UI kit — a full set of components with a light and a dark scheme; icons from Tabler
- **The language is the first segment of the address** (`/en/…`, `/uk/…`, next-intl); without one, the browser's
  language or the cookie of the last choice decides. English and Ukrainian, a switcher in the header
- **Filters live in the query string**, so a list can be shared or bookmarked as a link
- **Localhost only:** the API and the web listen on `127.0.0.1` (`APP_HOST`, `WEB_HOST`); no token, no login, no
  image. Remote access is `tailscale serve` on the Mac, never a public port. Requests to the API by hand go through
  a Postman workspace kept by the Postman MCP server, not an OpenAPI document

**Consequences:**
- (+) One place reads the API; the browser holds no secret and no address
- (+) The vacancy list, its filters and the actions share the API's queries with the MCP server and the commands
- (−) A second app to run (`pnpm web:dev`) and a React toolchain next to the Nest one
- (−) Next renders on every request — the API must be running for any page with data

**Amended with the vacancy list:**
- The REST endpoints of the UI live under `/api/…` (`/api/vacancies`: the page of a filter, the values of the
  filters, the card, the owner's choice); `/health` and Bull Board stay where they were. A query or a body is
  validated by a Zod schema in a pipe — `400` with the code `REQUEST_INVALID`
- The defaults of the list (Israel and Ukraine, senior and above, `fit` / `almost`, not skipped, not opened, the last three
  days)
  belong to the web: an address without a filter means the default, an emptied filter is written as an empty value
  (`country=`) and means "any". The API knows no defaults of the page
- The search field of the list (`q`) finds the text in the title or the company; a text of digits also finds the
  vacancy with that id, the id a Telegram message puts before the title
- A phone is told by the server from its `User-Agent`, not by the width: the layout of a phone does not change when it
  is turned. An iPad in Safari calls itself a Mac and gets the wide layout
- What the owner chose for the view — the language, the theme, the fold of the filters per kind of device, the fold of
  the menu of a computer — lives in cookies the server reads, so the page comes as it was left, without a flash (the
  theme and the fold of the filters moved to Redis, see the amendment of 2026-12-05). Every
  cookie of the web carries the `jsa-` prefix: the projects on `localhost` share the cookies of the host, whatever the
  port
- The web may listen on the network (`WEB_HOST=0.0.0.0`, the IP of the machine in `WEB_ALLOWED_HOSTS`, for the dev
  server in `WEB_ALLOWED_DEV_ORIGINS` too) to be opened
  from a phone in the same network. The API stays on `127.0.0.1`. There is still no login and the buttons write —
  anyone in that network can use them, so it is for a trusted network only; outside it, `tailscale serve`

**Amended with the companies, the sources and the resumes (2026-11-28):**
- `/api/companies` — the vacancies grouped by company. The key of a company is its normalized name, the part of the
  dedup key before the separator (`Acme Ltd.` and `ACME` are `acme`): no new column, the same rule as the dedup. A
  vacancy counts as `fit` when it fits the current resume of some profile, as `almost` when it almost fits some and
  fits none. A company page is the list of vacancies with its key; its only default is the countries of the search,
  *Clear filters* shows every vacancy of the company
- `/api/sources` — the sources with their counts and the discovery candidates (ADR-021 amendment); a career page is
  added by the same registration as `sources:add` (ADR-029), and its first scan is queued at once
- `/api/resumes` — the versions, a new upload (ADR-016 amendment) and the PDF of a version, streamed through a route of
  the web, so the browser still never talks to the API
- **One way to add from the web:** a button opens a window with a form (`FormModal`). The form is checked by one Zod
  schema in the browser and again in the Server Action, an error shows under its field; the form is sent by hand so
  it keeps what was typed. While it is sending the window cannot be closed and the tab asks before leaving
- Adding a source and uploading a resume wait for the API — a board is read, the LLM reads a resume — under their own
  limit, `WEB_API_SLOW_TIMEOUT_MS`; there is no queue for them, as they are rare
- A list default the owner shares across the web — the countries, Israel and Ukraine — is one constant
  (`DEFAULT_COUNTRIES`): the lists of vacancies and companies start with it, the counts of the sources use it
- A loading boundary (`loading.tsx`) wraps only a list. A page that may answer 404 — a vacancy, a company, an unknown
  address — has none above it, so it sends nothing before its data and `notFound()` answers a real 404

**Amended with the mini-production on the Mac (2026-11-28):**
- The API and the web UI run as two launchd services started and stopped **by the owner's command**
  (`pnpm mac:start` / `mac:stop`), never at login: the plist files are written outside `~/Library/LaunchAgents`. A
  running service outlives its terminal and launchd brings it back after a crash. pm2 was not taken — one more
  dependency with a daemon of its own
- The services get `NODE_ENV=production`, the loopback for `APP_HOST` / `WEB_HOST` and no dev origins from the script,
  over `.env` (`--env-file` never replaces a variable the process has) — `.env` stays the one of development
- The phone reaches the web through `tailscale serve` (HTTPS, tailnet only) to `127.0.0.1:<WEB_PORT>`; nothing listens
  on a network interface. `tailscale serve` keeps the host of the request, so Server Actions pass the origin check of
  Next with no `allowedOrigins`
- Setup and the order of an update: `docs/mac-setup.md`

**Amended with the applications (2026-11-29):**
- `/api/applications` — the list (search by company or title, status, channel with «not told», country, period), the
  card with its history, a new status (`POST …/events`), the channel (`PATCH`). The list starts with the applications
  under way in `DEFAULT_COUNTRIES`, the latest change first
- The filters of every list fold behind one button (`FilterPanel`) and share the cookie of the fold, per kind of device
- A day is picked with `@mantine/dates` (`dayjs`), the first day of the week Monday, the language of the address

**Amended with the opened records (2026-12-03):**
- `viewed_records` keeps what the owner opened in the web — a vacancy, an application, a company, a source, a source
  candidate, a resume — one row per record, with the time of the first opening. A database and not the browser: what
  was opened on one device shows as opened on every other; `:visited` would not, and it forgets a card whose address
  carries other filters. The key is text, as a company has no id
- `POST /api/viewed` only writes the mark; every list and card reads it in its own query (`is_viewed`). A page of ours
  marks its record once the browser shows it, a link that leads outside marks on the press; a record already marked
  sends nothing
- The list of `/vacancies` hides the opened vacancies unless asked (`viewed=true` in its address). The default belongs
  to the web, `GET /api/vacancies` hides them only for `viewed=false`. A company page and the link behind the count of
  a source show them
- Every list with an id is sorted by the API (`sort`, `order`), the order kept in the address; companies have no id

**Amended with the replies seen at a glance (2026-12-08):**
- The list of `/applications` hides the opened applications unless asked, as `/vacancies` does: `viewed=false` is the
  default of the web, `GET /api/applications` hides them only for `viewed=false`. The switch *Show viewed* stands
  beside the button of the filters, so it shows with the filters folded
- A reply that is news takes the mark *opened* off its application (ADR-031): the owner opens every application
  once, and the list without the opened ones shows exactly those with a new reply
- The list of applications names a row by the id of its vacancy — the id the owner meets in the list of vacancies, in
  Telegram and in `jobs-db` — sorts by it, and its search takes that id as well as a part of the company or the title

**Amended with the switch of a source (2026-12-03):**
- `PATCH /api/sources/:id` changes the owner's switch alone, with no confirmation — the same press undoes it. Both
  tables of the section have a column *Actions* right after the id: the switch of a source, *Add* / *Ignore* of a
  candidate. The sources start with the newest (`id`, `desc`)

**Amended with the remembered lists (2026-12-05):**
- The web remembers the owner's last choices in one Redis hash (`jsa:ui-state`) through `/api/ui-state`: the query
  of the home page and of each list of the menu (`/`, `/vacancies`, `/applications`, `/companies`, `/sources`,
  `/resumes` — the path without the language), the color scheme, and the fold of the filters per kind of device. Redis and not a cookie: the choices
  follow the owner to every device and browser; losing them costs nothing, so the store of the queues is enough. A
  Redis that does not answer gives the defaults, and a choice not remembered only stays in the tab
- A query is remembered when the owner changes it on its list — before the address changes, a reset too (an empty
  query); a link with a query (a section of another list, the way back from a record) never changes it. A list
  opened without a query renders with the remembered one at once and puts it into the address through the history
  of the browser — no redirect, so one request; the list of a company page is not remembered
- The cookies keep only what belongs to the browser: the language (read by the proxy before any page) and the fold
  of the menu of a computer. The layout reads the color scheme from the API before the frame, so the page does not
  flash; with the API down it is `auto`

**Amended with the home page (2026-12-15):**
- The bare language (`/en`, `/uk`) is the home page — a summary of the last 24 hours, 3, 7 or 30 days, the period in
  the address (`days`) and remembered as a list's query; the name in the header and the first entry of the menu open
  it. `GET /api/dashboard?days=&country=` answers it in one request, every block counted by its own aggregate query
  in parallel — a few milliseconds on the owner's data, so no cache: a cached summary would also lag behind the live
  refresh of the page
- A period is N × 24 hours up to now, the period of the list of vacancies, so a count matches the list; the period
  before it has as many hours. The events of an application carry a day and no time: they count by the local days the
  period touches. A short period draws its activity hour by hour, a long one day by day
- **Applications first:** sent, answered, refused, interviewed, offered — each against the period before; the silent
  ones; every application by its current status, apart from the period. `responded` is the automatic receipt of the
  CV, not an answer: an answer is an interview, an offer or a refusal, from a reply or set by the owner — an event the
  code writes when a vacancy closes is none. An application is silent when it has no answer 14 days after it was sent
- **Vacancies of the owner's countries:** the web sends `DEFAULT_COUNTRIES` (no country, Israel, Ukraine), the API
  filters by the same condition as the lists. A vacancy counts in the period it was found, closed or not, so a past
  period never shrinks; the screening by code is told by the reason it wrote, not by the stage, which closing replaces
- The funnel follows the vacancies of the period: screened out, no verdict, not fitting, fitting; the owner's choice —
  or *closed* when a fitting one closed before it; the application, only a receipt, an answer, an interview, an offer.
  An application flows from whatever verdict its vacancy has
- The charts are `@mantine/charts` (Recharts under it), drawn by client components from data a server component read;
  their styles load with the home page, after the core styles
- What waits for the owner is a list of counts linked to their lists: fitting vacancies not opened (the default list
  of vacancies), replies tied to no application, stopped sources, silent applications

**Amended with the vacancies of no country (2026-12-11):**
- A vacancy whose country neither the listing nor the extraction knows has none, and matching may still find it
  `fit` — its Telegram card is sent. A filter of countries alone would hide it, so the country filter has one more
  value, `none` (`NO_COUNTRY` of `@job-agent/shared`): the vacancies with no country, alone or with the codes. The
  web and the API take it as a country of the query; the repositories turn it into `is null` through one condition
- The default countries are `none`, Israel and Ukraine: a vacancy the owner got a card about shows in every list
  with its defaults. *No country* is the first entry of each country select

**Amended with the fold of each filter panel (2026-12-23):**
- Each filter panel remembers its own fold per kind of device: the list of vacancies, the list of applications, the
  page of a company — one fold for every company. The field of the hash is `filters_open:<panel>:<device>`, the panel
  a value of `UIFilterPanelEnum`; `PUT /api/ui-state/filters-open` takes `panel`, `device` and `opened`. One fold for
  every list was rejected: folding the filters of one list folded them where the owner had not touched them
- The panels are an enum of their own, not `UIStatePageEnum`: the page of a company remembers a fold but no query, and
  one page may hold two groups of filters

---

## ADR-026: A choice is ticked under every Telegram message of its vacancy

**Status:** Accepted

**Context:** the owner chooses *Interested / Skip / Applied* in three places — a button under a Telegram card, the
web UI and the `record_action` tool of the MCP server. A press in Telegram ticked only the message it came from; a
choice made elsewhere left every card of the vacancy showing the old one. A vacancy can have more than one message
with the buttons: its card and the notice of a change. The id of a sent message was not kept anywhere.

**Decision:**
- `vacancy_messages` keeps the Telegram id of every message sent with the buttons of a vacancy (the card, the notice
  of a change), and of the message a button was pressed under — so the cards sent before the table get in on their
  first press. A message the chat no longer has is forgotten
- `vacancy_actions.vacancy_action_synced_at` marks a choice shown under every message of its vacancy; a choice from
  any channel is stored unsynced
- The API (a press in Telegram, a choice in the web UI) queues `vacancy-action-sync` on the `notify` queue, one per
  vacancy: the latest choice is ticked under each message (`editMessageReplyMarkup`) and every choice up to it is
  marked synced. The MCP server has no Redis — its choices are picked up by the sweep of `NOTIFY_PENDING`, which also
  retries a sync Telegram refused
- Telegram sets no time limit on editing the buttons of the bot's own message in a private chat (48 hours apply to
  business messages only), so an old card is ticked as well

**Consequences:**
- (+) The same choice everywhere: Telegram, the web UI and the MCP answers agree
- (+) A failure of Telegram loses nothing — the choice stays unsynced until a sweep shows it
- (−) A choice made through the MCP server reaches Telegram only with the next sweep (`NOTIFY_SWEEP_MS`)
- (−) One more table to keep in step with the messages the bot sends

**Amendment (2026-12-07):** a message about a vacancy is built with what the owner already did about it. A message
with buttons sent after a choice comes with that choice ticked; the closed notice, which has no buttons, writes out the
latest choice and the application — its day and its status now

---

## ADR-027: An application opens with Applied from any channel; its status is the owner's, in the web

**Status:** Accepted

**Context:** *Applied* was one more choice in `vacancy_actions`: nothing told what came after it — a reply, an
interview, a refusal — nor how the application went or with which resume. The owner applies by hand on many sites
and needs the contacts of the resume at hand while doing it.

**Decision:**
- **`applications`: one per vacancy**, opened by *Applied* from any channel — a card button, the web UI, the
  `record_action` tool — with the status `applied` and its first event. A repeat, or *Applied* after *Skip*, leaves
  an open application as it is. The choices made before the table were carried over once by the migration
- **The history is `application_events`** (status, day, note); the current status is the latest by day, then by
  order of entry — a status entered later for an earlier day does not replace the current one. A day, never a
  moment: the owner knows the day of a call, not its hour. Statuses (`responded`, `interview`, `offer`, `rejected`,
  `withdrawn`) are set **only in the web**, never by Telegram or MCP
- **The channel is optional:** `form` (a form on the company site or its ATS board), `linkedin`, `platform` (an
  account on a job site), `email`. The web window of *Applied* chooses the channel code expects from the host of the
  page to apply on — LinkedIn, a known job site, else a form — and the owner confirms it, changes it or says «do not
  remember». The suggestion is a default for a field, not a judgement of the vacancy (ADR-002)
- **The resume of an application** is the current resume of the profile the owner named, else the best fitting one
  (`fit` before `almost`, the latest uploaded); none when no profile fits. Deleting a resume version keeps the
  application
- **The panel *Apply* of a vacancy** shows the page to apply on (the copy on the company board when the page is never
  opened), the contacts of each fitting resume with a copy button, and its PDF. Nothing is sent for the owner; a form
  of Greenhouse, Lever or Comeet can be filled in by a button of the panel (ADR-028)

**Consequences:**
- (+) One place for the state of every application; MCP answers it too (`list_applications` carries the status)
- (+) The owner applies with everything at hand; the form is sent by hand even when the agent filled it in
- (−) A status the owner forgets to enter is not known; the recruiters' e-mails are not read for it

**Amendment (2026-12-05):** a status is also written by code from a reply in the mailbox (ADR-031). An event keeps
its source (`web` or `mail`) and, from the mail, the e-mail it was read from

**Amendment (2026-12-07):** the closing of a vacancy with an application is an event of its history too, written once
by code (source `vacancy_closed`) on the day it closed. It carries the status the application had and never becomes
its status — a status entered later for an earlier day still does; the web shows it as *Vacancy closed*. The
vacancies closed before were marked once by the migration

## ADR-028: Filling in ATS forms — a visible browser, code without an LLM, a stop before Submit

**Status:** Accepted

**Context:** Most fitting vacancies are applied to through a form of Greenhouse, Lever or Comeet — on the board itself
or in a frame of the company's career page. The fields are the same every time (name, e-mail, phone, city, links,
resume), and typing them over and over is the slow part of applying. Sending an application in the owner's name, or
deciding which questions to answer, is not the agent's job (ADR-002).

**Decision:**
- **A button *Fill in the form* in the panel *Apply*** for a vacancy whose form the agent knows: a posting on a
  Greenhouse, Lever or Comeet board (an `ats` source, or a copy of an e-mail vacancy on a board), or a career page of
  an `html` / `rendered` source — the page is opened as is and a Comeet or Greenhouse frame in it is found. Not on a
  phone: the window opens on the screen of the machine of the API. A vacancy from an e-mail with no copy on a board
  has no button — its links are LinkedIn, Glassdoor or job sites (ADR-003)
- **Code fills, never an LLM:** one filler per board with its selectors by `id`, `name` or label. The name, e-mail,
  phone, the country (told by the phone code) and the city where the form suggests places, LinkedIn, GitHub, and the
  PDF of the current resume of the chosen profile under its own file name. A field that is not found is skipped and
  reported; the company's own questions, a cover letter, salary and work permit stay empty. **A personal website is
  never filled** — the other links of a resume are often projects from its experience, not the owner's site
- **A visible browser with its own persistent profile** (`APPLY_BROWSER_PROFILE_DIR`): cookies and a solved captcha
  stay between applications, apart from the crawler. One window, a tab per form, one form at a time; a window the
  owner closed is opened again by the next press. No stealth: the automation is not hidden, a captcha is not solved
  or bypassed
- **It stops before Submit:** the API answers what was filled and what was not found, the owner checks the form,
  answers the rest, sends it and presses *Applied*. Nothing is written to the database
- **On by machine:** `APPLY_BROWSER_ENABLED` is `true` only on the owner's Mac; off, the card has no button and the API
  answers `409 APPLY_BROWSER_DISABLED`. A form that does not appear in `APPLY_FILL_TIMEOUT_MS` answers
  `APPLY_FORM_NOT_FOUND` and its tab stays open. A log line carries the field names only, never a value or a path

**Consequences:**
- (+) An application on a board takes a check and a press instead of retyping the resume
- (+) The owner still sees and sends every application; a changed form only leaves its fields unfilled
- (−) The selectors follow the markup of the boards — a redesign needs a change of a filler
- (−) Only on the machine with a screen; from the phone the owner copies the contacts as before

---

## ADR-029: A source is added by one registration from the web, the command and MCP; MCP switches it on and off

**Status:** Accepted (extends ADR-023)

**Context:** the owner gives links to add in a conversation, while ADR-023 allows `jobs-db` one write. A registration
that makes no request for a plain page stores a link that does not exist. A description of a tool does not make a
model call it, so every check has to live in code.

**Decision:**
- **`SourceRegistrationService.add()` is the only way** a link becomes a source, for the web form, `sources:add` and the
  MCP tool `add_source`. Candidates of the discovery and senders of job alerts are stored apart: their board is
  already read, or they have no page
- **A page is added only when it answers 200**, redirects followed. It is requested once by the polite crawler in the
  mode `html` (no browser), so `robots.txt`, the pauses and the ban on private addresses hold (ADR-017, ADR-020). A
  known link is found in the database first and not requested
- **Warnings never refuse:** a new source that looks like the company of another one (`similar`), or an address that
  looks like one vacancy (`looks_like_posting`), is added and said in the answer. Both are guesses
- **Refusals carry a code:** `SOURCE_URL_INVALID`, `SOURCE_BOARD_UNREADABLE`, `SOURCE_PAGE_UNREADABLE`
- **`set_source_active`** changes the owner's switch alone, never the status the crawler sets; nothing is deleted
- **A switched-off source is not worked on.** The switch is read from the database before every job and again before
  the LLM of a scan and of an extraction; a request already sent to the LLM is not stopped. A skipped vacancy stays
  `listed`. A job of `extract` carries the source that listed the vacancy, so a vacancy two sources list is extracted
  while one of them is on. `--force` passes the switch from the scan to the extraction. The headers of e-mails are
  still classified for every sender — a recruiter may write from the same domain
- **Switched on again:** a page or a board queues its `listed` vacancies at its next scan; a sender of job alerts has
  no scan, so the web queues them at once — MCP, without queues, does not
- **No queues in MCP:** the registration is a module without Redis (`SourceRegistrationModule`). The first scan of a
  source added through MCP waits for the schedule; the web queues it at once

**Consequences:**
- (+) The same link gets the same answer wherever it is added
- (+) A wrong address is refused at once instead of failing at every scan
- (−) A site that is down, or lets no crawler in, cannot be added
- (−) Adding a page takes seconds: the pause between `robots.txt` and the page
- (−) An answer of 200 does not say the page has vacancies; that shows at the scan

## ADR-030: A vacancy link is read where its text is; a page that gives nothing is skipped

**Status:** Accepted (extends ADR-017, ADR-021)

**Context:** a career page often links its vacancies to a Comeet, Greenhouse, Lever, Ashby or HiBob page. Read as plain
HTML in the mode of the source, such a page is an empty shell or a template of the board's script; the LLM got
nothing, answered an empty title (`LLM_OUTPUT_SCHEMA_INVALID`) or "closed" for a live position, and the vacancy failed
again at every scan. The same text is reachable without guessing: Comeet embeds the position, Greenhouse and Lever have
an API, Ashby puts a JSON-LD `JobPosting` in the HTML, HiBob draws the page in a browser.

**Decision:**
- **A link to a position of a supported board** (`parseATSPosting`: Comeet, Greenhouse, Lever, Workable) is read
  through that board's client, whatever source listed it. A position that is gone closes the vacancy
- **A page with a JSON-LD `JobPosting`** gives its title, company, place, employment type and description, built like
  a board posting. `jobLocationType` is left out: boards mark a hybrid position `TELECOMMUTE`
- **A page read as plain HTML that gives less than `VACANCY_MIN_TEXT_CHARS` of text** is read again in a browser. The
  source keeps its mode: the listing reads fine, only that link needs a browser
- **An empty text never reaches the LLM** (`VACANCY_TEXT_EMPTY`)
- **A vacancy that gives nothing usable `VACANCY_EXTRACT_MAX_FAILURES` times in a row is skipped.** Nothing usable is
  an empty text or an answer that fails the schema; network errors, `429`, timeouts and a truncated answer are not
  counted. Below the limit the job fails as before; at the limit the vacancy is `skipped`, the job ends without an
  error, and the reason names the failed fields and codes of the schema, never their values. A successful read resets
  the count (`vacancy_extract_failures`)
- **A browser waits for new links through a locator**, never by running a string in the page: a Content Security
  Policy without `'unsafe-eval'` forbids that, and the page would fail at every read

**Consequences:**
- (+) The postings behind career pages are read like the ones of `ats` sources; no vacancy fails at every scan
- (+) No new dependency and no client per board for Ashby or HiBob
- (−) A page of a single-page board without JSON-LD costs a browser load at every read
- (−) A board that sometimes draws its page late gives an empty read; three of them in a row skip a vacancy that was
  extracted before

## ADR-031: Replies to applications are read from the mailbox; a handled e-mail is archived

**Status:** Accepted

**Context:** companies answer an application by e-mail — a confirmation, a refusal, an invitation. ADR-022 recorded
such an e-mail as `recruiter` and never read it; the owner entered the status by hand (ADR-027), and a forgotten one
was lost. The handled e-mails stayed unread in the inbox, and the owner could not tell them from new ones.

**Decision:**
- **The body of a `recruiter` e-mail is read** — the text part, else the HTML turned into text, clipped — fenced as
  data (ADR-020) by the step `mail_reply` of `LLM_PROVIDER`, without tools. It returns the company and the position as
  written, the kind (`received`, `rejected`, `interview`, `assignment`, `offer`, `other`), the day of a call or a
  deadline, and one sentence of what was said. The model reports the e-mail; it never judges the vacancy (ADR-002).
  Nothing of the e-mail is stored but the kind and that sentence
- **Code finds the application** among those opened before the e-mail or within a day after it — a confirmation comes
  the moment a form is sent, *Applied* is pressed later; an e-mail of an earlier search ties to nothing. An application
  fits by the company the e-mail or its sender names, by the Comeet notifications of its board
  (`<company>.comeet-notifications.com`), or by the domain of the company. The domain of a job board, a tracking
  system, a mail service or a job alert sender never ties a reply. Several fitting ones are told apart by the
  position; when that leaves not exactly one, none is chosen
- **The status is written as the e-mail says** — `received` → `responded`, `interview` and `assignment` →
  `interview`, `offer`, `rejected`; `other` writes none. No order of statuses is enforced: what the e-mail does not
  tell (a phone call, its result) the owner enters in the web. One event at most per e-mail
- **The owner is told** by a Telegram notice without buttons: the application, the status written, what was said —
  or that no application was found, with the ones that fitted. A reading of the mailbox again
  (`job-mail:read --replay --since <day>`) sends one summary instead
- **A handled job alert or reply is archived:** marked `\Seen`, then moved by `MOVE` to `JOB_MAIL_IMAP_DONE_MAILBOX`
  (the path of a Gmail label). Without the folder it is only marked; a server without `MOVE` only marks it — the copy
  and delete fallback is never used. A failed e-mail stays unread where it was; any other e-mail is never touched

**Amended with the replies seen at a glance (2026-12-08):** a reply that writes an event takes the mark *opened* off
its application in the same transaction, so the list of applications shows it among the ones not opened (ADR-025).
`received` does not — a confirmation that the application arrived tells the owner nothing new; nor does an event the
owner writes in the web, nor a reply read again (`--replay`), whose event is not written twice.

**Amended with the replies left for the owner (2026-12-09):** a reply code ties to no single application was archived
with the others, and the company, the position and the sentence went only into one Telegram message — the owner could
neither find it nor fix a wrong tie. Now:
- A reply tied to no single application is `unmatched`: not archived, it stays unread in the inbox, and what the LLM
  read (kind, company, position, sentence, day) is stored. The web lists it under *Applications → Unmatched mail* with
  the applications that fit, a field for any vacancy ID, *Not about an application* and a link to it in Gmail; the
  menu counts the ones waiting. A tie writes the event as code would; a vacancy without an application is refused
  (`409 VACANCY_NOT_APPLIED`) — the owner presses *Applied* first. The next reading archives a decided reply, found by
  its `Message-ID`; one without a `Message-ID` stays in the inbox
- A reply about a new position (`other`), or one naming neither a company nor a position, is `dismissed` and archived
  at once — there is nothing to tie
- A tie by the owner teaches the company of the sender domain (the domain the company registered, never a shared
  one) in `job_mail_sender_companies`; the next reply from it ties by itself
- Several fitting applications are told apart by the position, then by the ones opened within
  `MAIL_REPLY_MATCH_WINDOW_MS` of the reply — the position wins, a window never overrides a named one
- Every reading tries the `unmatched` replies again by what is stored, without the LLM: an application may have been
  opened since. A reply the owner tied, set aside or untied is never tied by code again
- *Untie* on a status read from a reply deletes that event, the application takes the latest status left, the reply
  waits again, and the sender domain forgets the company. A `--replay` never reads a reply the owner decides again

Rejected: setting aside every reply code could not tie (the owner loses the ones about a real application); asking the
LLM to pick the application (ADR-002 — the model reports, code decides).

**Amended with the domains of earlier replies (2026-12-15):** a second reply of a company whose vacancy came from a
job alert was read as `other` — its headers named no application, and the links of the vacancy (`linkedin.com`) gave
code no company domain to correct the kind by. Now code takes an `other` e-mail for a reply also when a reply tied to
an application of the window came from the same registered domain, or when the owner taught that domain the company
of the application (`job_mail_sender_companies`); a shared domain never counts. Rejected: a prompt example alone
(the kind stays the model's guess, and a change needs an evaluation run).

**Amended with a tie by the link of the vacancy (2026-12-15):** a reply about a position the owner applied to outside
the agent had nothing to tie to — the vacancy was never added. Now the one field of a tie takes a vacancy ID or the
link of the vacancy, told apart by its shape, and `POST /api/mail-replies/:id/bind` takes `{ vacancy_id }` or
`{ url }`:
- A link of a known vacancy ties to it; a new one is added under one source `manual:` of mode `manual` — never
  scanned, never stopped by a refusing site (the vacancy is skipped) —, named by the position and the company of the
  reply, its page queued for extraction with `force`
- Its application opens with the moment of the reply, so the status the reply names is the latest of its history
- A match card or a card without a description is not sent for a vacancy that has an application

Rejected: an `html` source of the link (it would be scanned as a listing, close the vacancy unseen, and switching it
off would stop the extraction); `sources:add` with the link of a vacancy (it reads any link as a listing); a second
endpoint for the link.

**Consequences:**
- (+) The history of an application fills itself from the replies; the inbox keeps only what the owner has to read
- (+) A reply the code cannot tie waits in the inbox and in the web, with the applications it may be about
- (−) The body of a reply reaches a cloud LLM when `LLM_PROVIDER` is `anthropic`
- (−) The mailbox is written: an e-mail the triage misreads as a job alert or a reply is moved out of the inbox

## ADR-032: A vacancy whose page is never read comes as a card without a description

**Status:** Accepted

**Context:** a LinkedIn or Glassdoor vacancy is never opened (ADR-003). ADR-022 looked its description up on the
company's ATS board — a Brave query per board site, the boards read, the same title in the same country taken — and
until it was found the vacancy waited `listed` without a card, searched again after a week, at most three times. A
check of the 43 LinkedIn vacancies waiting so found the company on none of Comeet, Greenhouse or Lever for 33, a board
that did not answer for 4, a board without the position for 2; looser matching of names and titles would have found 3
more. About one description in ten, at 3–4 paid queries per vacancy and search, and the owner never heard of the rest.
The alert itself names the title, the company and the place: the LLM read them from a link whose text ran them
together, and kept the company in the title now and then, or took the sender for the company.

**Decision:**
- **The cards of a LinkedIn alert are read by code** from its plain text: blocks between lines of dashes, the title,
  the company and the place on the first lines, `View job: <url>` below; a greeting above the first card and the
  sentences after it are dropped. The LLM still gives the country, city, work
  mode, role family and level from them, but the title and the company stay as the alert writes them. A block off the
  format sends the whole e-mail the way of its HTML body, with a warning; the sender is never the company of a position
- **A vacancy whose page is never read gets a card, once:** `listed` with its reason, it is handed to the `notify`
  queue (`vacancy-unread`) and sent when it has no message yet and still no description — title, company, place, the
  link, the buttons *Interested / Skip / Applied*. It has no verdict: there is nothing to match against the resume. The
  screening by place, role, level and excluded companies has already run on the listing
- **No web search for a description:** the Brave client serves only discovery (ADR-021). A vacancy whose company board
  is a source joins the vacancy of that board through dedup, when its title and company are as the alert writes them

**Consequences:**
- (+) The owner sees every LinkedIn vacancy that passed the screening, at no search cost
- (+) Titles and companies of LinkedIn alerts are exact, so dedup with career pages works
- (−) Such a card carries no skills, years or Hebrew requirement: the owner opens the link to judge it
- (−) A change of the LinkedIn plain-text format falls back to the LLM reading the HTML until the code is fixed

Rejected: a better lookup on ATS boards (company names without suffixes, titles compared as word sets, boards sorted
by name) — it would have found 3 more descriptions of 43 at the same cost per search.

## ADR-033: Live pages — a "topic changed" signal from Postgres triggers over one stream per browser

**Status:** Accepted

**Context:** a page of the web is rendered on the server from the API once, when it is opened. The web's own actions
refresh what they changed, but the workers (`extract`, `email`, `search`), the commands (`sources:add`, `cv:import`)
and the MCP server write without the browser knowing: a vacancy extracted after a source was added, or a reply read
from the mailbox, showed only after a reload. A browser opens at most six HTTP/1.1 connections to a site for all its
tabs, so a stream per tab blocks ordinary requests once six tabs are open. The application has one user.

**Decision:**
- **Postgres tells what changed:** an `AFTER INSERT OR UPDATE OR DELETE … FOR EACH STATEMENT` trigger on each table a
  page shows calls `notify_ui_change(<topic>)`, which sends `pg_notify('ui_changes', {"scope":"owner","topic":…})`.
  Every writer is caught — workers, commands, MCP, raw SQL — without a line in their code. A statement is one
  notification however many rows it writes; Postgres delivers them at the commit and drops repeats within one
  transaction. Topics: `vacancies` (`vacancies`, `vacancy_matches`, `vacancy_actions`), `applications`
  (`applications`, `application_events`), `sources`, `candidates` (`source_candidates`), `resumes` (`profiles`,
  `resumes`), `viewed` (`viewed_records`)
- **Only the topic travels, never the data:** the page reads its data again from the API as on any render
- **The API listens on one connection of its own** outside the pool (`PgNotifyUIChangeSource` behind the abstract
  `UIChangeSource`); a lost connection is opened again after 5 s and then every topic is told as changed. A burst of
  one topic is coalesced to its first and last change within `UI_EVENTS_COALESCE_MS`; `GET /api/events` sends them
  as server-sent events (`change` with the topic, `heartbeat` every `UI_EVENTS_HEARTBEAT_MS`) to the events of
  its scope
- **Next passes the stream on** at its own `/api/events` (ADR-025: the browser never knows the API), uncompressed and
  uncached, for as long as the browser holds it; an API that gives no stream is answered 502
- **One stream per browser:** every tab asks for the Web Lock `jsa-live-updates`; the tab that holds it opens the
  `EventSource` and passes each message to the other tabs over `BroadcastChannel('jsa-live-updates')`. When it closes,
  the next tab takes the lock and the stream. A refused stream is opened again after 5 s
- **A tab refreshes itself** (`router.refresh()`) when the topic is one its section shows — at once, then at most once
  a second; a hidden tab once it is shown again. The filters live in the address and client state is kept. After a
  lost stream comes back, every tab refreshes once: what changed meanwhile is unknown, and no history is replayed
- **A lost stream means the API is not reachable:** the badge of the API in the header turns *not reachable* at once,
  the list stays as it was
- **The event carries a scope** (`owner` today) and the source is an abstract class, so a scope per user and a broker
  can come in without changing the browser part

**Consequences:**
- (+) Every page shows what any process wrote, within about a second, with no polling
- (+) Ten tabs hold one connection to the site
- (−) One write of several tables refreshes a page once per topic, and each refresh renders the whole route and reads
  its lists again
- (−) A notification takes a global lock at the commit of every writing transaction

**Only for one user.** With many users this design must not be reused as it is: each change would re-render every
page of every user who has it open, and a trigger cannot know whom a row concerns. Before a second user: the
addressee is decided by code (who the change is for), changes go through an outbox to a broker (Redis Streams, NATS)
with the ids of the rows, and the browser shows "N new" or reads only the changed list instead of refreshing the route.

Rejected: WebSocket / socket.io — a route handler of Next cannot upgrade a connection, so the API would have to be
opened to the browser, and the channel is one-way anyway; polling — requests for nothing and a delay; a publish call
in the code of every writer — a command, MCP or raw SQL that forgets it leaves a page stale.

---

**Amended with the page of a record (2026-12-09):**
- The page of a record (`/vacancies/<id>`, `/applications/<id>`, `/companies/<key>`) does not refresh for `viewed`:
  it shows no mark of its own, and the mark it sends would render it a second time. The tab remembers that the marks
  changed; a list the browser brings back from its cache with *Back* or *Forward* refreshes once. A link renders a list
  anew anyway
- The Server Action of the mark renders nothing itself — the refresh of every open page is the stream's
- (−) The page of a company shows a vacancy opened in another tab as unopened until the page is opened again

## ADR-034: A log line names its process and its class; one request id follows a chain

**Status:** Accepted

**Context:** every line in Loki carried `service_name=api`: the MCP server wrote under the API's name, and the
commands wrote to the terminal only, so a failure of `jobs-db` or of `cv:import` looked like the API's or was not in
Loki at all. Finding who failed needs the process, the class and the chain of steps that led there — an HTTP request
of the web, a scheduled run, a Telegram button, an MCP call or a command, through every queue job it started.

**Decision:**
- **`service_name` is the process**, one per program: `api` (HTTP and the queue workers), `mcp-<server>` (each MCP
  server, from its own name), `cli` (the `pnpm` commands), `web`. The names live in `LogServiceNameEnum`
  (`@job-agent/shared`)
- **The class is the field `context`**, never a label: the label set stays small (`service_name`,
  `service_namespace`, environment), and the class, a queue, a job, a request id or a vacancy id are fields
- **Every process writes to Loki** when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. A command keeps its terminal: readable
  lines on stderr at the level the command chose, its result on stdout; Loki gets every line of `LOG_LEVEL`
- **One `request_id` follows a chain** from where it starts to its last step — across HTTP from the web, the data of
  every queue job, a retry and a child job — and an error the web shows names it, so it can be searched in Grafana

**Consequences:**
- (+) A failure is found by process and class in one query
- (+) A command run on the Mac leaves its lines in Loki, not only in a closed terminal
- (−) A command prints its lines through `pino-pretty`, so it runs from a full install, dev dependencies included

Rejected: `service_name` per NestJS class — a label value per class grows the index, and the class is already in
`context`; OpenTelemetry tracing (`trace_id`) as the correlation key — spans and a collector for one user on one
machine, where an id carried in the job data is enough.

---

## ADR-035: Quiet hours — the schedulers rest at night

**Status:** Accepted

**Context:** the owner sleeps from 21 to 7. Scans, mail reading and the sweep of pending cards ran around the clock
on intervals (`every`): the LLM, the network and the Mac worked for nobody, and a scan due at 3 a.m. found what a scan
at 7 would find as well.

**Decision:**
- **Every interval scheduler is a cron pattern of the day hours.** From `QUIET_HOURS_END` to the hour before
  `QUIET_HOURS_START` (local time of the Mac, the time zone given explicitly): the mailbox and the sweep every N
  minutes, the scans every N hours counted from `QUIET_HOURS_END` — the first run of the day comes right at its end.
  Equal hours mean no quiet hours
- **An interval divides its cycle** — minutes 60, hours 24 — so the runs fall on the same times every day; any other
  value stops the start of the API with the allowed values named
- **Work already queued finishes**, and its cards go out at once — a card is not held until the morning
- **`DISCOVER_CRON` is the owner's**: kept as set, only warned about at start when its hours fall into the quiet
  hours. The commands and the buttons of the web ignore the quiet hours

**Consequences:**
- (+) No LLM calls or requests to sites while nobody reads the result
- (+) The schedule of a day is the same every day and can be read in Bull Board
- (−) An interval of 45 minutes or 5 hours is no longer possible

Rejected: a check of the hour inside each scheduled job — the jobs would still be created every night, and the first
run of the morning would wait for the next tick of the interval; holding the cards until the morning — the owner
prefers them at once.

## ADR-036: No link prefetches — a page and its requests come only with a click

**Status:** Accepted

**Context:** `next/link` prefetches the page of every link that shows on screen. A card has no loading boundary (it
answers a real 404), so its prefetch is the whole page with its requests to the API: a list of 25 rows asked the API
for about twenty cards it would never open. A page also asked the API twice for one record — once for the title of
the tab, once for the page.

**Decision:**
- **`Link` of `src/i18n/navigation.tsx` is the only link** — the link of next-intl with `prefetch={false}`, which a
  caller cannot change. A click asks Next for the page once; the frame of the layout stays
- **A pending navigation shows** a thin strip at the top of the window (`LinkPendingHint`, `useLinkStatus`) after
  100 ms, in a portal — the interface is built for a slow network and an old device
- **ESLint forbids** `Link` of `next/link` and anything of `next-intl/navigation` outside `navigation.tsx`
- **A read a page and its `generateMetadata` share** is wrapped in React `cache()` — one call to the API per render

**Consequences:**
- (+) No request to the API before a click, and one set of requests per click
- (−) A card shows after the answer of the server, with no skeleton before it

Rejected: prefetch on hover or focus — the pointer passing over a list asks for pages nobody opens; a plain `<a>` —
a full reload renders the layout again (state of the web, count of the replies, state of the API) and reopens the
stream of live pages.

---

## ADR-037: Logs follow the shared logging standard

**Status:** Accepted

**Context:** the logging of the project grew before the shared `logging-setup` standard existed and differed from it.
A request line kept the path and nested `req` / `res` objects, fields were camelCase, an error lay under `err`, a job line had no attempt,
the code set the project and the environment itself, Loki could index any resource attribute, and the one dashboard of
the project had the project written into its queries. A dashboard of the standard read none of these lines.

**Decision:**
- **The lines are the standard's**: flat snake_case fields; a request line has the route template
  (`http_route`), the method, the status and the duration; an error has `exception_type`, `exception_stacktrace`
  and `error_code`; a job line has `job_attempt`, and a job that succeeds ends with `Job completed` and its
  `duration_ms`; a request id is a UUID or is replaced. The code is copied from the
  templates into `@job-agent/shared` (`logging/`), `modules/logging` and `apps/web/src/server`; a process flushes its
  last lines on shutdown
- **The delivery is the standard's**: the code names the process only; the project and the environment come from
  `OTEL_RESOURCE_ATTRIBUTES` (`job-agent`; the environment is a property of how a process starts — `local` from `.env`
  for development and the commands, `production` set by `scripts/launchd.mjs` for the services of the mini-production),
  and `OTEL_NODE_RESOURCE_DETECTORS=env`
- **The store and the dashboards are the standard's**: the Loki and Grafana configuration and the dashboards
  `logs-overview`, `logs-http` and `logs-jobs` are copied unchanged; a panel only this project needs goes into a
  dashboard of its own
- **No Sentry, no audit, no Grafana Cloud**: one user on one machine, no accounts or purchases, no staging or
  production apart from the Mac (ADR-024)

**Consequences:**
- (+) The shared dashboards read every line: requests by route, failed jobs and retries, errors by type
- (+) A change of the standard reaches the project by copying files, never by rewriting them
- (−) Lines written before the change keep the old fields and the environment `production`; they age out of Loki
- (−) The project departs from the standard in one point: the web sends no browser errors to Sentry

Rejected: keeping the project's own logging and dashboard — every shared improvement would be rewritten by hand;
Sentry for the web — a cloud service for one person on one machine, where the errors of the server are in Loki.

---

## ADR-038: RSS and Atom feeds as sources; one listing reader per fetch mode

**Status:** Accepted

**Context:** job boards publish their searches as feeds — Djinni gives an RSS of a saved search, its filters in the
URL. Added as a page, a feed yields nothing: its links are the text of `<link>`, not anchors. Its entries name no
company, which the dedup key needs, but the page of each vacancy carries a JSON-LD `JobPosting` with the company and
the place. A feed shows only its latest entries. The terms of use and the privacy policy of Djinni forbid neither
reading the feed nor the vacancy pages, and its `robots.txt` closes neither (ADR-003). Every new kind of source also
grew the scan: one branch per mode in `scan()`, the reading of career pages and of the listing memory inside the
orchestrator.

**Decision:**
- **A source of mode `feed`**: the registration takes a link that answers an RSS 2.0 or Atom document with entries as
  a feed; code reads each entry's link, title and date and keeps the links on the host of the feed
- **The company and the place come from the page, by code**: the scan opens the page of each new entry and takes the
  company, the country and the first city from its JSON-LD `JobPosting`; the LLM reads only the titles (role family,
  level), as for a board. The work mode is left to the extraction — boards mark a hybrid position `TELECOMMUTE` too
- **Politely and in portions**: one page at a time with the crawl pause, at most `FEED_PAGE_READS_PER_SCAN` a scan;
  known entries come from the database; a page with no posting or no company (an anonymous vacancy) is remembered in
  `listing_links` like a link that is not a posting; a refusal of the site on any page stops the source
- **A feed closes nothing**: a vacancy gone from the window is not gone from the board
- **One reader per fetch mode** (`IListingReader` in `search/readers/`, picked by `ListingReaderRegistry`): `fetch`
  asks the site — a refusal stops the source —, `read` lets the LLM read, `closesUnseen` says whether the listing is
  whole. The orchestrator keeps only the order of the steps; the listing memory is `ListingMemoryService`

**Consequences:**
- (+) Any board with a feed of searches is a source without code of its own; the owner's filters stay in its URL
- (+) A new kind of source is a new reader, the scan does not change
- (−) The page of a new vacancy is read twice — for the company at the scan, for the text at the extraction
- (−) An anonymous vacancy never becomes a vacancy; two entries that match by company and title, or one that matches a
  vacancy of another source, keep their page read at every scan
- (−) A vacancy of a feed is closed only when its own page answers an error at a recheck

Rejected: the text of the entry instead of the page — no company, and the owner asked for the vacancy pages to be
read; the LLM for the company — code reads it from the JSON-LD; the source name as the company — the dedup would merge
different companies' vacancies of one title; the Djinni MCP connector — it belongs to the owner's Claude account, the
API cannot call it; a branch per mode in the orchestrator — it grew with every source.

---

## ADR-039: Redis is a store: nothing evicted, a memory ceiling, no Sentinel

**Status:** Accepted

**Context:** Redis holds the BullMQ queues with their schedules, the state of the web UI and the flags of paid APIs out
of funds — no cache and no sessions. Part of it exists nowhere else: one-time notices and the extraction of vacancies
from e-mails. Without a memory ceiling a runaway queue takes the memory of the whole Docker machine. BullMQ holds a job
it cannot add until Redis is back, so a press of the owner, already stored in Postgres, waited with it.

**Decision:**
- **The settings are written down** in `docker/redis/redis.conf`: AOF synced every second, snapshots next to it,
  `maxmemory 512mb` with `noeviction` — at the ceiling new writes are refused, queued jobs stay
- **An action of the owner waits at most `QUEUE_ADD_TIMEOUT_MS`** (`QueueAddLimitService`): then it is answered with a
  warning in the log, and the API adds the job once Redis is back. Workers keep waiting without a limit: they write to
  Postgres first, and a job refused at once would lose its notice
- **A cache, when one is needed, is a Redis of its own**: the eviction policy is one for the whole server, the numbered
  databases share it

**Consequences:**
- (+) A crash loses about the last second of writes; a full memory never loses a queued job
- (+) The web and the bot answer while Redis is down
- (−) An API restarted while Redis is down forgets the jobs it held: the sweep brings back a choice, the schedule scans
  a new source; the vacancies of a source without a listing wait until it is switched off and on, a vacancy added by a
  link of a reply until it is queued again
- (−) With AOF on, Redis does not read a lone `dump.rdb`: restoring a snapshot has its own order of steps
  ([mac-setup.md](mac-setup.md))

Rejected: Sentinel — it promotes a replica on another machine and needs three independent ones, here one Mac takes every
copy down with it; `appendfsync always` — a disk sync per command for the sake of one second;
`enableOfflineQueue: false` on the queues — the workers add jobs through the same ones; a password — the port listens
on `127.0.0.1` only.

---

## ADR-040: Metrics go to Prometheus over OTLP, sent by the processes themselves

**Status:** Accepted

**Context:** the logs tell what happened, not how the system feels: the memory of a process, the delay of its event loop,
the depth of a queue and the wait of its oldest job are in no line. The API and the web run on the host and listen on
`127.0.0.1`, the stores run in Docker.

**Decision:**
- **Prometheus keeps, Grafana shows**: one more container, 30 days or 1 GB, next to Loki; the dashboards are in a
  folder of their own, the menus between logs and metrics keep the period and the filters
- **A process sends its metrics** to the OTLP receiver of Prometheus, as it sends its lines to Loki. The address is a
  variable of its own, `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`: without it nothing starts, the exporter would otherwise
  take the address of Loki
- **Only the API and the web send**: a command or an MCP server lives for seconds, its counters would start from zero
  under the same labels on every run. The machine is measured by the API alone
- **One package starts the metrics**, `@job-agent/metrics`: `@job-agent/shared` is imported by the code of the browser,
  and the SDK must not get there
- **A value that cannot be read is `NaN`**, a gap in the chart: the SDK repeats the last value, and a queue nobody can
  read would look healthy
- **`created-timestamp-zero-ingestion` is on in Prometheus**: most jobs are rare, and the first one after a start would
  not be seen as growth

**Consequences:**
- (+) A leak, a stuck queue or a full disk is seen before something fails; no port of the API is opened for it
- (+) Prometheus down costs its charts only: one warning, and one line when the sending works again
- (−) One more container and one more variable; the feature of Prometheus is experimental
- (−) While the API is stopped, the machine and the queues are not measured

Rejected: a `/metrics` endpoint read by Prometheus — a container would have to reach the loopback of the host;
snapshots in Postgres drawn by the web — storage, aggregation and cleaning of our own, and nothing to see when the API is
down; `bullmq-otel` for the jobs — it writes tracing data into every job, the events of the workers are enough;
`os.freemem()` for the memory — macOS fills the free memory with the file cache, and it looks full at all times; traces
— one user on one machine follows a chain by its `request_id`.

**Amendment (2026-12-20): a collector measures what runs in Docker.** Postgres, Redis, the containers and the Docker
machine send nothing themselves. One OpenTelemetry collector reads them all instead of an exporter for each. It mounts
the Docker socket and runs as root, which is root on the Docker machine; none of its ports is published. Only the
containers of this project are kept. The Mac and the Docker machine are shown apart: the API, the web and the files of
the databases live on the Mac, the limits of Docker Desktop hold for the containers.

**Amendment (2026-12-20): the collector follows the shared template.** Its config, the one of Prometheus and the dashboard
*Docker machine and containers* are copies, with the receivers of Postgres and Redis added. Everything it measures is
`service_name="docker"` with an environment, as the menus between logs and metrics pass one on. The containers are the same
for the mini-production and for development, so the environment is the mode that runs: `pnpm mac:start` and
`pnpm mac:stop` set it. The names of its metrics are those of the Mac too, so a query about the Mac names
`service_name="api"`.

**Amendment (2026-12-20): the stores follow the shared template too.** Postgres and Redis are parts of the collector and
dashboards of their own, copies of the template, under `service_name="postgresql"` and `"redis"`. The collector is root on
the Docker machine, so it holds no password of the owner of the database: it reads Postgres as `metrics`, an account without
any right. The index of a table is a label — otherwise all indexes of one table write into one series.

Rejected for the environment: a variable in `.env` — that file is the one of development and would be edited at every switch; `NODE_ENV` —
compose reads it from `.env`, not from the services; `production` written in compose — wrong while developing.

---

## ADR-041: Every LLM call is a row with its tokens and price; the prices are data

**Status:** Accepted

**Context:** the tokens of a call were a `debug` line of one adapter, gone with the logs after a week, and the spend was
known only from the console of the provider. Haiku 5.5 charges five times more for a request over 100,000 tokens, which
nothing showed. The model of a step is a row of `llm_settings`, changed without a release.

**Decision:**
- **A row of `llm_calls` per call**, in every process: provider, model, step, outcome, tokens, price, duration and the
  request id of its chain — never the text. A cut or invalid answer keeps its tokens, they are paid for
- **The prices are rows of `llm_prices`**, like the models of `llm_settings`: per provider, model and size of the request,
  `*` for any model of a provider. The formula knows no provider; the first tier the request fits into prices the whole
  call
- **The price is fixed at the call**: a later change of the prices leaves the history as it was paid
- **A model without a price** is recorded without a cost and named in one warning; its tokens are kept
- **The account never breaks a call**: a row that cannot be priced or stored is a warning

**Consequences:**
- (+) The spend per step, model and day is a query; a new model is a row in two tables, without a release
- (−) The prices are kept by hand: the API of the provider does not tell them
- (−) Two or three short queries more per call, next to seconds of the model

Rejected: prices in code — changing a model in the database would silently lose its cost; the counters of Prometheus as
the account — they are estimates, live 30 days and miss the commands; the tokens in the logs — Loki keeps them 7 days.

---

## ADR-042: The page "System": every part read on its own, polled by time

**Status:** Accepted

**Context:** whether the agent runs, whether a queue is stuck and what the LLM costs was spread over Grafana, Bull Board
and the database. Grafana answers only on the Mac itself, the web UI is open on the phone too. The page is needed most
when something is broken.

**Decision:**
- **One page with the short of it**, the dashboards of Grafana stay for the rest. The API gathers it under `/api/system`:
  the dependencies, the models of the LLM from `llm_settings`, the queues from Redis, the spend from `llm_calls`, the
  machines, the queries slower than 100 ms on average from `pg_stat_statements`; the charts come apart, `/api/system/charts`
- **A part that cannot be read is null**, with a limit of time of its own: without Prometheus, Redis or Postgres the rest
  of the page stays, and the page opens even without the API
- **The expressions of Prometheus are written in the code**; a request names a period from a list. The server is the one
  the metrics are sent to, so it has no address of its own in the settings
- **The page polls**, every 30 seconds while it is visible: Redis, Prometheus and the machine tell the stream of ADR-033
  nothing. The check of the LLM provider is kept for a minute — it is a request to the provider
- **The Mac and the Docker machine are shown apart**, each with what lives on it
- **Slow queries are shown only when there are any**: at most ten, the slowest first; no section means none is slow

**Consequences:**
- (+) The state is seen from any device of the owner in one look, a broken dependency included
- (−) The page may tell the state of the LLM provider up to a minute late
- (−) The slow queries are averages since the last reset: a query that got slow today drowns in its history

Rejected: Grafana panels inside the page — it is not reachable from the phone and has no languages; the charts from
snapshots in Postgres — a second store of the same numbers; alerts here — a separate service of the owner watches.

---

## ADR-043: `/health` names our own services, not the APIs of others

**Status:** Accepted

**Context:** A separate service of the owner watches `/health` and tells what is down. A bare 503 does not say which
service to start. A third-party API that fails is nothing the owner can repair.

**Decision:**
- **In production `/health` checks Postgres and Redis and names each** in `checks`: `up` or `down`, never the reason —
  that is in the logs. The badge of the web names the same two
- **The LLM provider and the search API are not part of it**: their errors are in the logs, a lack of money has a card
  of its own. The page *System* shows the LLM provider, development and test too
- **The containers and the web are watched from outside**, by Docker Compose and `pnpm mac:status`: the API tells only
  about what it cannot work without

**Consequences:**
- (+) The message about an outage names the service to start
- (+) The watcher's checks send no request to the LLM provider
- (−) An outage of the LLM provider is seen on the page *System* and in the logs only

Rejected: the LLM provider and the search API in `checks` — an alert the owner can do nothing about; alerts sent by
the API itself — its notices go through Redis, and a stopped API sends none.

---

## ADR-044: A vacancy found by hand is pasted into a browser extension; the API refuses requests of other sites

**Status:** Accepted

**Context:** The owner also finds vacancies by hand, mostly on LinkedIn, whose pages the project never opens (ADR-003),
and wants the verdict at once. A route that takes a text from the browser is open to every site the owner visits: an
address on `127.0.0.1` protects from the network, not from a page in the same browser.

**Decision:**
- **The owner copies and pastes; the extension reads no page.** It has no content script and no access to sites: it sees
  the pasted text and the address and title of the tab. It is a side panel, so the page stays open next to it
- **The extension talks to the web, the web to the API** (ADR-025): `POST /api/pasted-vacancies` takes only JSON and only
  the `Origin` of the extension, whose id is fixed by the public key in its manifest. The extension may call only the
  address of the web
- **The same extraction and rules, in the request itself**: the owner waits for the answer, so there is no queue, and the
  verdicts shown count as told — no Telegram card. The summary of a pasted vacancy is in Ukrainian, of any other in English
- **Nothing is written before the LLM has read an open vacancy.** The vacancy is found by its address, then by the dedup
  key; the hash of the page stays empty, so the crawler reads a page it may open and corrects a wrong reading
- **The API refuses requests of other sites before any route and before their body is read**, Bull Board included: a
  `Host` that is not this machine always (DNS rebinding), a foreign `Origin` on a write (a form or a script of a site).
  A request without an `Origin` passes: the web server and tools send none, a browser sends it with every write
- **The web refuses a foreign `Host` too**, in its proxy, before a page, a file or the event stream: its own names are
  the loopback and `WEB_ALLOWED_HOSTS`, as it is reached by the name of the machine in the tailnet

**Consequences:**
- (+) A LinkedIn vacancy gets a verdict without its page being opened by code
- (+) Every write of the API is closed to other sites, not only the new one
- (−) The extension is loaded by hand and built again when the port of the web changes
- (−) A new name of the machine in the tailnet gets 403 until it is in `WEB_ALLOWED_HOSTS`

Rejected: a content script that reads the page — scraping of LinkedIn by other means; the extension calling the API —
a second door to it; a token in the extension — a secret in a file anyone may read, where the `Origin` is enough;
the `extract` queue — the owner would wait for an answer that comes elsewhere.

## ADR-045: Known boards are checked every day through their own APIs, not through the web search

**Status:** Accepted; replaces `DISCOVER_RECHECK_MS` of ADR-021 and the limit of the cards to one run of its amendment
of 2026-11-28

**Context:** a board with no fitting position was read again after 30 days, and only when the web search happened to
return it once more. A board that could not be read was not stored at all. A vacancy opened there reached the owner
weeks late or never, while each search is paid and mostly returned boards already known.

**Decision:**
- **Every `empty` or `unread` candidate is read once a day** on `CANDIDATE_CHECK_CRON`, through the public API of its
  system. The web search only finds new boards; the check needs no key of it
- **Code screens every position each time, the LLM reads only new titles.** The fingerprints of the positions it has read
  are kept with the candidate, together with that of the preferences; changed preferences have everything read again
- **A failure never loses a board:** a new board not read is stored as `unread` with the code of the error. When the LLM
  fails, nothing is stored and the next check asks again — counting by place alone would send false cards
- **A refusal of a system (403, 429, a captcha) stops its boards until the next check** (ADR-017), which starts from the
  ones unchecked the longest
- **A decision of the owner is never overwritten** by a check that was running meanwhile
- **A proposed board without a card gets one from a later run**, once fewer than `DISCOVER_MAX_CARDS` wait
- **The word "remote" in the location counts as the work mode** where the system gives none; next to an office or a
  hybrid the mode stays unknown

**Consequences:**
- (+) A fitting vacancy on a known board is found within a day, whatever the budget of the web search
- (+) The LLM is asked only about what has changed
- (−) The check takes minutes, and the scans of the `search` queue wait for it
- (−) A position of a country searched only for remote work, whose location does not say "remote", stays unknown

Rejected: making every such board a source — hundreds of them scanned every few hours; keeping the ids of all positions —
the screening by code costs nothing.
