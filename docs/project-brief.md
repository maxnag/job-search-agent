# Project Brief

## Goal

The agent collects vacancies from websites and from e-mail subscriptions, structures them and sends
Telegram cards. **The decision "fits / does not fit" belongs to the human, not to the agent.**

How each part works, step by step: [flows.md](flows.md).

- **Why:** real help with the job search, and a portfolio project (AI agents, MCP, queues)
- **Geography:** Israel (priority — whole country, full-time / hybrid) and Ukraine (remote)
- **Languages:** English (working), Ukrainian, Language of "bolot". Hebrew is weak, so vacancies with mandatory Hebrew are filtered out
- **Timeline:** 3–4 days to build, about a month of job search
- **Runs on:** the owner's Mac (Apple Silicon, 64 GB)

## Inputs

1. **The resume** — `pnpm cv:import <file> --profile <name>`. The LLM extracts skills (with a kind and years),
   experience and spoken languages; the latest version of a profile's resume is the source of truth for matching
2. **Vacancies** — from career pages, ATS boards and RSS / Atom feeds of job boards (rows of `sources`: added with
   `pnpm sources:add`, in the web or through MCP (ADR-029), or proposed by the discovery and added by the owner's press;
   filters may sit in the URL) and from job-alert e-mails, extracted into the same fields and compared with the profile
   by code
3. **Replies to applications** — e-mails of companies about an application, read for the status they name

## Architecture

Hybrid: agents where the path differs every time (site navigation, reading an e-mail), ordinary code
everywhere else. The LLM does not evaluate vacancies — it only understands text and extracts data.

Both channels converge into one extraction and one set of filters. Agent tools are MCP servers, and the same
servers plug into Claude Code and Claude Desktop to ask about the owner's applications in plain words. The first one,
`jobs-db`, reads the vacancies, verdicts, choices, similar applications and sources, records a choice like a card
button (ADR-023), adds a
source and switches one on or off (ADR-029);
`browser`, `gmail` and `notify` come with the agents that need them.

**Live pages:** an open page of the web shows what any process wrote — a worker, a command, MCP — within about a
second, without a reload. Postgres triggers tell which topic changed, the API streams it, the browser holds one
stream for all its tabs and each tab refreshes itself when its section shows that topic. It is built for one user
(ADR-033).

**LinkedIn and Glassdoor are not scraped:** it violates their terms and risks the account. Their vacancies
arrive only through Job Alert e-mails; their links are never opened, so such a vacancy has no description and comes
to the owner as a card with what the alert says (ADR-022, ADR-032).

### Career pages

Every source is scanned in the same order — fetch politely, let the LLM read what was fetched, screen by code, write,
queue the extraction; how a listing is fetched and read belongs to the reader of its fetch mode (a career page, an ATS
board, a feed), so a new kind of source is a new reader, not a branch of the scan (ADR-038).

A source is fetched by code in the mode the owner set: `html` (one request a page) or `rendered` (headless Playwright,
scrolled while new links appear). The crawler is polite (ADR-017): `robots.txt` first, one request at a time per site
with a random pause, a regular browser User-Agent; 403, 429 or a captcha stops the source and the owner is told.

1. **Listing:** cheerio reduces the page to numbered links with the text around them; the LLM (`listing` step) picks the
   vacancies by number and reads title, place, role family and level from the title. Only new links reach it: a
   vacancy of the source read before comes from the database, a link it did not take for a posting is left out and a
   duplicate of another vacancy is taken from its stored reading while its text stays the same, for at most
   `LISTING_LINK_FORGET_MS`. An answer naming no posting is remembered only when the source has no open vacancy
   (ADR-018 amendments)
2. **Screening by code** against the preferences of every profile: role family, lowest level, country, work mode,
   excluded cities and companies. A position nobody wants is kept as `skipped` with the reason (ADR-018)
3. **Extraction** of the rest, then matching and a Telegram card on each event (ADR-019)

A list whose next page has an address is followed page after page by code, up to `LISTING_MAX_PAGES`; a refusal of a later page leaves a
gap instead of stopping the source (ADR-017 amendment). A vacancy gone from the listing is closed only when the scan
saw the whole list. Pagination left unread, the link limit or a scroll stopped early make it incomplete: nothing is closed, and an extracted vacancy not seen is read again on its own
page, which decides (ADR-019 amendment). `sources:scan` names the pages read and the gaps.

`pnpm sources:scan` scans by hand, `pnpm vacancies:report` shows every position with its stage and reason —
filtered by source, stage, verdict, reason, place and age, or as a summary per source (`--help` lists the options).

### ATS boards and discovery

A board on Comeet, Greenhouse, Lever or Workable is a source of mode `ats` (ADR-021). Its positions come from the system's
public API in one request, through the same polite crawler with a shorter pause for an API. The `listing` step reads
only the titles; country, city and work mode come from the system, and a position in a country no profile searches
is dropped before the LLM. A position read before under the same title takes its role family and level from the
database; one the LLM did not return stays a vacancy without them — the board lists only postings. The text of a vacancy comes from the posting API; a posting that is gone closes it.

A board is its system, region and name. Lever keeps its EU boards apart (`jobs.eu.lever.co`, read through
`api.eu.lever.co`): one name in two regions is two boards. The EU and US hosts of Greenhouse mirror the boards of its
one public API and stand for the main region; Comeet and Workable have one region. The region comes from the host of
the link.

Workable gives a job open in several places as a row per place; the rows are joined into one position, and code puts it
in the first place a profile searches in, by country, work mode and city — the location text keeps all of them. It
tells only a remote job: the mode of any other is unknown until its text is read. There is no request for one job, so
its text is taken from the list with descriptions. Their application form is opened, not filled in.

Discovery finds new boards: code builds web search queries from the profiles (Brave Search API,
`site:<domain of the system> <country> "<role>"`, so the boards of every region are found), keeps only the board each
result URL leads to, lists the new boards
through their APIs and stores what the systems answered in `source_candidates`. A board with fitting positions is
proposed; the owner decides — *Add* or *Ignore* — on the tab *Candidates* of the web, or under its Telegram card. At
most `DISCOVER_MAX_CARDS` cards wait for a decision, the other proposed boards get theirs from later runs. Search
results are never stored. `pnpm sources:discover [--dry-run]` runs it by hand; it also runs on `DISCOVER_CRON`.

The searches form one list: every system × country × role, the first two pages of results of each. A run sends the next
`DISCOVER_MAX_QUERIES` of it and the next run goes on from there, round the end; the place is kept in Redis and moves
once the boards found are read. By default 40 searches from Sunday to Thursday stay within the 1000 free ones a month.

A board with no fitting position (`empty`) or not read (`unread`) is checked again every day on `CANDIDATE_CHECK_CRON`,
through the API of its system and without the web search (ADR-045). Code screens all its positions each time; the LLM
reads only the titles it has not read under the same preferences. `pnpm sources:recheck [--dry-run]` runs the check by
hand. A system that gives no work mode, as Greenhouse, tells remote work only by the word in the location; a searched
country that accepts only some work modes counts a position without one as unknown, never as fitting.

### RSS and Atom feeds

A feed of a job board (Djinni, a saved search with its filters in the URL) is a source of mode `feed` (ADR-038):
`sources:add` takes a link that answers an RSS 2.0 or Atom document as a feed and names how many entries it has. Code
reads each entry's link, title and date; a link to another host is left out. A feed names no company, so the scan
opens the page of each new entry — one at a time with the crawl pause, at most `FEED_PAGE_READS_PER_SCAN` a scan, the
rest on the next one — and takes the company, the country and the first city from its JSON-LD `JobPosting`; the
`listing` step reads only the titles for role family and level, then the usual screening follows. An entry known
from an earlier scan comes from the database, so does a duplicate of another vacancy while its title stays the same;
a page with no posting or no company (an anonymous vacancy) is
remembered like a link that is not a posting and not opened again for `LISTING_LINK_FORGET_MS`. A refusal of the
site on any page stops the source. A feed shows only its latest entries, so a scan of it closes nothing; the page of
a vacancy is read for the extraction as plain HTML.

### Browser agent for search forms

For sites whose list comes only as the answer to a form. The LLM drives Playwright once per site; afterwards code
replays the saved **recipe** without an LLM.

1. **Open** the career page in headless Chromium
2. **Detect the type:** a vacancy list → step 4; a search form (location, department, keywords) → step 3.
   An ATS board is not the agent's work — it is an `ats` source (ADR-021)
3. **Fill the filters:** the agent gets a simplified page snapshot (labelled elements) and calls `select`,
   `click`, `type`, `scroll`. Values come from config (locations `Israel, Tel Aviv, Remote`, departments
   `R&D, Engineering, Development`); the agent picks the closest options
4. **Collect links:** paginate and press "Load more" until vacancies run out
5. **Each link → the `extract` queue.** No agent there: code opens the page, Qwen returns JSON
6. **Save the recipe** to the database: the action sequence or the final URL with parameters. The agent is
   re-engaged only when the recipe stops working

**Guardrails:** at most 15 steps per site, timeouts, a pause of several seconds between requests, runs 1–2
times a day. On failure a screenshot and a page snapshot are saved.

### Mail, extraction, matching, notifications

**Mail** (ADR-022, ADR-031) is read over IMAP for the last `JOB_MAIL_LOOKBACK_MS`; each e-mail once. The `mail`
step tells its kind from the headers only — sender name, domain, subject; code takes an `other` e-mail for a reply
when its sender domain is the company of an application opened before it (or within a day after) — the domain of the
vacancy or of its career page, the Comeet notifications of its board, a registered domain a reply tied to that
application came from, or one the owner taught for its company; never a shared domain or the sender of the job
alert the vacancy came from:

| E-mail kind | Action |
|---|---|
| Job alert (LinkedIn, Glassdoor, AllJobs, a company's own mailing …) | body fetched, links read like a listing → screen → `extract`; the cards of a LinkedIn alert are read from its plain text by code — title, company and place as the alert writes them; a LinkedIn / Glassdoor vacancy is never opened and gets a card without a description; then archived |
| Reply about an application (`recruiter`) | body read by the `mail_reply` step: kind, company, position, day, one sentence; code ties it to an application opened before it (or within a day after) — by the company, the Comeet board, the company domain or a sender domain the owner tied before; several are told apart by the position, then by the ones opened within `MAIL_REPLY_MATCH_WINDOW_MS` — and writes the status it names into the history (`application_events`, source `mail`); any reply but `received` takes the mark *opened* off the application, so the list shows it again; a Telegram notice without buttons; then archived. A reply tied to no single application stays unread in the inbox and waits in the web (*Applications → Unmatched mail*) for the owner to tie it — by a vacancy ID or by the link of the vacancy in one field — or set it aside; a link the agent does not know becomes a vacancy of the source `manual:` (mode `manual`, never scanned), named by the position and the company of the reply, its application opened on the day of the reply, its page queued for extraction; one about a new position, or naming neither a company nor a position, is set aside and archived at once |
| Anything else | recorded, body not read, left as it was |

Archived: marked as read and moved to `JOB_MAIL_IMAP_DONE_MAILBOX`; nothing else in the mailbox is ever changed. Every
reading tries the replies waiting in the inbox again (an application may have been opened since) and archives the ones
decided since, found by their `Message-ID`. `job_mail_messages` keeps per e-mail its kind, status (`processed`,
`ignored`, `failed`, and for a reply `unmatched` or `dismissed`), the counters of a job alert, and for a reply what the
LLM read — kind, company, position, one sentence, day — and its application — never a subject, a body or an address.
`job_mail_sender_companies` keeps the company a sender domain writes for, learned when the owner tied a reply by hand.

**Extraction** (the `extract` step of the configured provider — Qwen 27B through Ollama's `format`, or Claude Haiku;
JSON by schema): open or closed, title, company, level, country, city, work mode, programming languages required or
nice to have, frameworks, years required, Hebrew (required / advantage / none), short summary. Skills are mapped onto
the same dictionary as the resume. Stored as JSONB with the hash of the page text — an unchanged page is not read
again. Web text is untrusted (ADR-020).

**What the LLM reads** (ADR-030): a link of a career page or an e-mail to a Comeet, Greenhouse, Lever or Workable
position is read from that board, like an `ats` source; a page with a JSON-LD `JobPosting` (Ashby and others) gives that posting;
a page read as plain HTML that gives less than `VACANCY_MIN_TEXT_CHARS` of text is read again in a browser, the source
keeps its mode. An empty text never reaches the LLM. A vacancy that gives nothing usable — no text, or an answer that
fails the schema — `VACANCY_EXTRACT_MAX_FAILURES` times in a row (`vacancy_extract_failures`) is `skipped` with the
failed fields as the reason; a successful read resets the count.

**Browser extension** (ADR-044): the owner copies the page of a vacancy and pastes it into the side panel of Chrome.
The panel sends the text with the address and the title of its tab to the web, the web to
`POST /api/vacancies/from-text`. The `extract` step reads it by the same prompt with an addition: only the main vacancy
of the page, the summary in Ukrainian. Nothing is written when the text is short (`VACANCY_MIN_TEXT_CHARS`), is no open
vacancy or the LLM fails. The address is brought to one form — a LinkedIn or Glassdoor vacancy to the one its link in a
job mail has, any other without tracking, a user name and a password. A vacancy known by the address or by the dedup key
is updated, a new one belongs to the source `manual:`. The verdicts are shown in the panel, so no Telegram card is sent
about them. The hash of the page text is left empty: a page the crawler may open is read by it later, one of LinkedIn or
Glassdoor keeps what was pasted.

**Dedup:** by URL, and by the normalized pair "company + title" (lowercase, without Ltd/Inc) within one country —
the same title of a company in two countries is two vacancies; a position of unknown country joins either.

**Matching is code, no LLM** — one rule per file against the current resume and the preferences of each profile
(`profile_preferences`): a required programming language the resume has, place and work mode, level, excluded
companies, mandatory Hebrew → `no_fit`; more years than the resume → `almost`; Hebrew as an advantage is a mark.
The worst finding decides: `fit` / `almost` / `no_fit`, each with its reasons. A new resume version re-matches every
extracted vacancy without the LLM.

**Telegram cards, on events:** a `fit` or `almost` vacancy at once, with buttons *Interested*, *Skip*, *Applied*;
a LinkedIn or Glassdoor vacancy that passed the screening, once, without a description or a verdict, with the same
buttons (ADR-032); a closed or changed vacancy the owner already saw;
nothing more about a vacancy the owner skipped last — from any channel — until they choose otherwise; no card for a vacancy that has an application; a stopped source; a company board with fitting positions,
with *Add as a source* / *Ignore*; a reply about an application, without buttons. A message about a vacancy puts its id
before the title — the search field of the web list finds a vacancy by it — and shows what the owner already did:
the latest choice ticked under the buttons, or written out with the application in a closed notice. `no_fit` is never sent. Presses are stored and
used to tune the rules; a choice made by a button, in the web UI or through the MCP server is ticked under every
message of its vacancy (ADR-026). In the web each row of a list of vacancies offers *Interested* / *Skip*, so a
vacancy is marked without opening it. **Similar applications:** one position may come as two vacancies the dedup
keeps apart (`Port` on its board, `Port.io` on LinkedIn). An application to another vacancy of the same country whose
company and title match by words — one stands inside the other, never a part of a word — is shown as a warning with its
links: on the card of the vacancy in the web and in the window of *Applied* (its page in the web, its original page), on
the Telegram card of a new vacancy and in a reply to a press of *Applied* (its original page — the API does not know the
address of the web), in `get_vacancy` and in the answer of `record_action` with `applied`. Code never refuses the
application: the owner opens both and decides. The owner sends the CV themselves; *Applied* from any channel opens an application,
whose status — a reply, an interview, an offer, a refusal — the owner keeps in the web (the closing of its vacancy is
marked in its history by code), and code writes the ones a
reply in the mailbox names (ADR-027, ADR-031). On the Mac, a form
of Greenhouse, Lever or Comeet — on its board or in a frame of a career page — is filled in by code in a visible
browser from the chosen resume; the owner checks it and sends it (ADR-028).

### Queues (BullMQ)

Queues exist for real reasons: per-site rate limits, Ollama serving one request at a time, retries on
failure, and jobs that must survive the Mac's sleep.

| Queue | Does | Specifics |
|---|---|---|
| `search` | scan a source → screened positions; discovery of boards; the daily check of the known ones | Job Schedulers: scans every `SEARCH_INTERVAL_MS` + jitter, discovery on `DISCOVER_CRON`, the check on `CANDIDATE_CHECK_CRON`; `concurrency: 1`, one request at a time per site |
| `email` | read the mailbox → kinds, vacancies of the job alerts | Job Scheduler every `JOB_MAIL_INTERVAL_MS`; `concurrency: 1`; removed until restart when the password is refused |
| `extract` | open a vacancy → JSON → match → save | `EXTRACT_CONCURRENCY` (`1` for Ollama), retries with growing backoff |
| `notify` | cards and notices to Telegram, the tick of a choice under them | `concurrency: 1`, one message a second; sweep of unsent cards and unsynced choices every `NOTIFY_SWEEP_MS` |

Schedules are Job Schedulers on cron patterns of the day hours: from `QUIET_HOURS_START` to `QUIET_HOURS_END` (21 → 7,
local time) none creates a job, the work already queued finishes, and the first run of the day comes at the end of
the quiet hours (ADR-035). Bull Board is mounted in NestJS as a separate route. The data of a job carries the
`request_id` of the chain that queued it — an HTTP request, a Telegram button, an MCP call or a command; a job a
schedule queued gets one of its own on its first attempt — and every log line of the job carries it (ADR-034). A
failed job keeps every error it had; in production an error of this project — its message starts with its code
(`VACANCY_TEXT_EMPTY: …`) — keeps its message alone, an error of a library or the runtime keeps its stack. A
stopping API pauses its workers and waits for their running jobs at most `SHUTDOWN_JOB_WAIT_MS`, then closes them; a
job left running goes back to its queue by the stalled check of the next start. The event streams of the web end
before the HTTP server closes, which cuts any connection left open — the API logs `API stopping` at the signal and
`API stopped` with `duration_ms`.
