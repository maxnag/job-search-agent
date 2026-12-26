# How it works — flows from end to end

Each diagram names the real queue, job, LLM step, environment variable or file, so a box can be found in the code.
Decisions behind them: [decisions.md](decisions.md); goals and data model: [project-brief.md](project-brief.md).

1. [The whole picture](#1-the-whole-picture)
2. [Discovery — how company boards are found](#2-discovery--how-company-boards-are-found)
3. [Scan of a source](#3-scan-of-a-source)
4. [Job-alert e-mails](#4-job-alert-e-mails)
5. [Where the LLM works — and where it never does](#5-where-the-llm-works--and-where-it-never-does)
6. [Extraction, matching and Telegram cards](#6-extraction-matching-and-telegram-cards)
7. [Applying](#7-applying)
8. [Live pages of the web](#8-live-pages-of-the-web)

## 1. The whole picture

Two channels bring vacancies in; both end in one extraction step, one set of rules and one card. Four BullMQ queues
carry the work; schedules are Job Schedulers in Redis.

```mermaid
flowchart LR
  subgraph In["Where vacancies come from"]
    pages["Career pages, ATS boards and feeds<br/>(sources: html · rendered · ats · feed)"]
    mail["Job-alert e-mails and replies<br/>(IMAP)"]
    brave["Brave web search<br/>(discovery)"]
    paste["Text pasted into the browser extension"]
  end

  subgraph Queues["BullMQ queues (Redis)"]
    search[["search<br/>scan-sources · scan-source · discover-sources<br/>check-candidates"]]
    email[["email<br/>read-job-mail"]]
    extract[["extract<br/>extract-vacancy"]]
    notify[["notify<br/>vacancy-matched · vacancy-closed · source-candidate …"]]
  end

  db[("PostgreSQL<br/>sources · vacancies · vacancy_matches<br/>resumes · applications · source_candidates")]
  tg["Telegram card<br/>Interested · Skip · Applied"]
  web["Web UI (Next.js)<br/>the only door to the API"]
  mcp["MCP server jobs-db<br/>(Claude Code / Desktop)"]
  owner(("Owner"))

  pages --> search
  brave --> search
  mail --> email
  paste -->|"through the web, no queue"| db
  search -->|"new links"| extract
  email -->|"new links"| extract
  extract -->|"extraction + rules"| db
  extract -->|"fit / almost"| notify
  notify --> tg --> owner
  owner -->|"choice"| tg
  owner --> web
  owner --> mcp
  web --> db
  mcp --> db
```

- `scan-sources` every `SEARCH_INTERVAL_MS` (± `SEARCH_JITTER_MS`) queues one `scan-source` per source;
  `discover-sources` runs by `DISCOVER_CRON`, `check-candidates` by `CANDIDATE_CHECK_CRON`; `read-job-mail` every `JOB_MAIL_INTERVAL_MS`; `notify-pending`
  every `NOTIFY_SWEEP_MS` picks up cards not sent yet. All of them only outside the quiet hours
  (`QUIET_HOURS_START` → `QUIET_HOURS_END`, 21 → 7): the first run of the day at their end; work queued before them
  finishes, and its cards go out at once (ADR-035)
- `extract` runs `EXTRACT_CONCURRENCY` jobs at once (`1` for Ollama); `notify` sends one message a second
- The web, Telegram and MCP store a choice the same way; it is ticked under every card of the vacancy (ADR-026)

## 2. Discovery — how company boards are found

Code builds web queries from the profiles, keeps only the boards a result leads to, reads each board through its
public API and stores it as a candidate. Search results themselves are never stored. A candidate with no wanted
position, or not read, is checked again every day without the web search (ADR-045).

```mermaid
flowchart TD
  start(["discover-sources<br/>(DISCOVER_CRON or sources:discover)"]) --> profiles["Profiles: places, work modes, role families"]
  profiles --> queries["Queries: site:‹domain of the system› ‹country› ‹role›, pages 1 and 2<br/>discovery-query.helper.ts · ATS_BOARD_SITES<br/>the next DISCOVER_MAX_QUERIES from where the last run stopped"]
  queries --> brave["Brave Search API<br/>(BRAVE_SEARCH_API_KEY)"]
  brave --> parse["Each result URL → its board<br/>parseATSBoard · *_ADDRESSES of each client"]
  parse --> known{"Already a source<br/>or a candidate?"}
  known -->|yes| skip(["skipped"])
  known -->|no| read["Read the board through its API<br/>(Greenhouse · Lever · Comeet · Workable client,<br/>DISCOVER_BOARD_TIMEOUT_MS)"]
  read --> place["Code: company, country and work mode<br/>(positionPlaces · listingSkipReason)"]
  place --> role["LLM step listing: role and level of the titles left<br/>code decides — role and level rules"]
  role -->|"LLM failed"| placeOnly["counted by place only (warn)"]
  role --> count{"Wanted positions > 0?"}
  placeOnly --> count
  count -->|no| empty[("source_candidates: empty")]
  read -->|"not read"| unread[("source_candidates: unread")]
  daily(["check-candidates<br/>(CANDIDATE_CHECK_CRON or sources:recheck)"]) --> again["Read the board through its API;<br/>a refusal of the system leaves its rest for the next check"]
  empty --> daily
  unread --> daily
  again --> newTitles["Code: company and place of every position<br/>LLM: only the titles not read under the same preferences"]
  newTitles --> count
  count -->|yes| proposed[("source_candidates: proposed<br/>with example titles")]
  proposed --> card["Telegram card: Add as a source / Ignore<br/>(at most DISCOVER_MAX_CARDS waiting)"]
  proposed --> webTab["Web: tab Candidates"]
  card --> decide(("Owner decides"))
  webTab --> decide
  decide -->|add| source[("sources: ats")]
```

## 3. Scan of a source

One `scan-source` job per source. The crawler is polite (ADR-017): `robots.txt`, one request at a time per host, a
random pause after each, and it stops a source on 403 / 429 / a captcha. No request reaches a private address
(ADR-020): the address is checked before a request and resolved once for the connection itself. The reader of the
source's mode fetches and reads its listing (`search/readers/`, `ListingReaderRegistry`); the scan around it — the
switch asked again, the screening, the writing, the queue — is one for every mode (ADR-038).

```mermaid
flowchart TD
  job(["scan-source"]) --> mode{"source_fetch_mode"}

  mode -->|ats| api["Board API<br/>Greenhouse · Lever · Comeet · Workable client<br/>pause CRAWL_API_DELAY_*"]
  api --> codeATS["Code: company, place, work mode<br/>from the system's own fields; of several places<br/>the one a profile searches in (placePosition)"]
  codeATS --> memATS{"Known position,<br/>same title?"}
  memATS -->|yes| reuse["role and level from the database"]
  memATS -->|no| llmTitles["LLM step listing: role and level of the titles"]

  mode -->|feed| feed["Fetch the feed: RSS 2.0 or Atom<br/>entries on the host of the feed"]
  feed --> memFeed{"Entry known?<br/>vacancy / duplicate / page without a posting"}
  memFeed -->|known| reuseFeed["position from the database,<br/>or left out"]
  memFeed -->|new| feedPage["Open its page, one at a time<br/>at most FEED_PAGE_READS_PER_SCAN, the rest next scan"]
  feedPage --> jsonLD["Code: company, country, first city<br/>from the JSON-LD JobPosting"]
  jsonLD -->|"no posting / no company"| remember["remembered in listing_links"]
  jsonLD --> llmFeed["LLM step listing: role and level of the titles"]

  mode -->|html| html["Fetch the page<br/>(undici, guarded lookup, HTTP_TIMEOUT_MS)"]
  mode -->|rendered| rendered["Headless Chromium<br/>scroll up to RENDER_MAX_SCROLLS"]
  html --> pages["Next pages of a list, by their addresses<br/>up to LISTING_MAX_PAGES"]
  rendered --> pages
  pages --> links["Links, numbered; hidden elements dropped<br/>up to LISTING_MAX_LINKS"]
  links --> memory{"Link known?<br/>vacancy / duplicate / not a posting<br/>(listing_links, LISTING_LINK_FORGET_MS)"}
  memory -->|known| reuseLinks["reused without the LLM"]
  memory -->|new| llmLinks["LLM step listing:<br/>which numbers are postings,<br/>title · role · level · place"]

  llmLinks --> zero{"html and 0 postings?"}
  reuseLinks --> zero
  zero -->|yes| probe["Open the same page once in Chromium"]
  probe -->|"postings found"| switch["source switched to rendered<br/>(log: Source fetch mode switched)"]
  probe -->|"none / failure"| stay["stays html, its links remembered,<br/>tried again at the next empty scan"]
  zero -->|no| screen

  switch --> screen
  stay --> screen
  reuse --> screen
  llmTitles --> screen
  reuseFeed --> screen
  llmFeed --> screen
  screen["Code screens each position by the profiles<br/>place · work mode · role · level · excluded company<br/>(listing-filter.helper.ts)"]
  screen --> dedup["Dedup by URL and by company + title within a country"]
  dedup --> write[("vacancies: new → listed, screened out → skipped")]
  write --> close{"Listing complete?<br/>(no pagination / link / scroll gap)"}
  close -->|"yes, and not a feed"| closeGone["Open vacancies gone from it → closed"]
  close -->|no| keep["Nothing closed; unseen ones rechecked<br/>after VACANCY_RECHECK_MS"]
  write --> queue[["extract: extract-vacancy for the listed ones"]]
```

- A refusal (`robots.txt`, 403, 429, a captcha) marks the source `blocked` / `blocked_by_robots` and sends a card;
  any other failure keeps its status for the next scan
- A source is added from the web, `sources:add` or the MCP tool `add_source` by one registration: a board link becomes
  `ats`, a link that answers an RSS or Atom feed with entries `feed`, any other page `html` if it answers 200
  (ADR-029, ADR-038)
- A feed is a window of the latest entries: its scan closes nothing; the entries beyond the page limit, or whose page
  did not answer, are named in the output of `sources:scan` as left for the next scan
- The owner's switch is asked before each scan and extraction job and again before the LLM; off — the job is skipped,
  unless `sources:scan --force` started it (ADR-029)

## 4. Job-alert e-mails and replies

The LLM sees only the headers of an e-mail to tell its kind (ADR-022); code takes an `other` e-mail for a reply when
its sender writes from the domain of the company of an application opened before it, or within a day after — the
domain of its vacancy or career page, its Comeet board, a registered domain a reply tied to that application came
from, or one the owner taught for its company. A job alert has its body fetched and is read
like a listing; a reply about an application has its body read for the status it names (ADR-031). A handled job alert
or reply is marked as read and moved to the done folder; a reply tied to no single application stays unread in the
inbox until the owner decides about it in the web; nothing else in the mailbox is changed.

```mermaid
flowchart TD
  job(["read-job-mail<br/>every JOB_MAIL_INTERVAL_MS"]) --> window["IMAP: the last JOB_MAIL_LOOKBACK_MS<br/>at most JOB_MAIL_MAX_MESSAGES"]
  window --> seen{"Message-ID in job_mail_messages?"}
  seen -->|yes| skip(["skipped"])
  seen -->|no| triage["LLM step mail: the kind, from the headers only<br/>(prompt job-mail-triage.md)"]
  triage -->|other| company{"Code: sender domain of the company<br/>of an application opened before it (or a day after)?"}
  company -->|no| record[("job_mail_messages: its kind; body never fetched;<br/>the e-mail left as it was")]
  company -->|yes| reply
  triage -->|"job alert"| body["Fetch the body of that e-mail"]
  body --> cards{"Plain text in the LinkedIn card format?"}
  cards -->|yes| text["Code reads each card: title, company, place, link"]
  cards -->|"no, or a card off the format (warn)"| links["The links of the HTML body, numbered"]
  text --> llm["LLM step listing: country, city, work mode,<br/>role, level — never the company of the sender"]
  links --> llm
  llm --> screen["Code screens by the profiles;<br/>a card keeps its own title and company"]
  screen --> vacancy[("vacancies under the source of the sender domain")]
  vacancy --> queue[["extract: extract-vacancy"]]
  triage -->|recruiter| reply["LLM step mail_reply: kind, company, position,<br/>day, one sentence (prompt mail-reply.md)"]
  reply --> match{"Code: one application opened before the e-mail<br/>(or a day after) — company, Comeet board, company domain,<br/>a learned sender domain; then position, then MAIL_REPLY_MATCH_WINDOW_MS"}
  match -->|found| event[("application_events: the status the reply names,<br/>source mail; none for other;<br/>a reply but received takes the mark opened off")]
  match -->|"none or several"| about{"About an application?<br/>(not other; names a company or a position)"}
  about -->|no| dismissed[("job_mail_messages: dismissed")]
  about -->|yes| unmatched[("job_mail_messages: unmatched —<br/>left unread in the inbox")]
  event --> notice[["notify: mail-reply — a notice without buttons"]]
  dismissed --> notice
  unmatched --> notice
  queue --> archive["Archive: mark as read, then MOVE to JOB_MAIL_IMAP_DONE_MAILBOX"]
  notice -->|"processed, dismissed"| archive
  unmatched --> web["Web: Applications → Unmatched mail —<br/>tie by a vacancy ID or link, or not about an application"]
  web --> due[("decided: archived by the next reading,<br/>found by its Message-ID")]
```

Every reading tries the unmatched replies again by what is stored — an application may have been opened since, or the
sender domain learned when the owner tied another reply — and archives the replies decided since. A reply the owner
tied, set aside or untied is never tied by code again. *Untie* on a status read from a reply takes it out of the
history; the application takes the latest status left, and the reply waits for the owner again.

The field of a tie takes a vacancy ID (`123` or `#123`) or the link of the vacancy (http or https). A link of a known
vacancy ties to it; a new one becomes a vacancy of the source `manual:` — mode `manual`, never scanned, its vacancies
skipped rather than the source stopped when a site refuses the crawler — named by the position and the company of the
reply. Its application opens on the day the reply came, so the status of the reply is the latest, and its page is
queued for extraction even while the source is switched off.

`pnpm job-mail:read --replay --since <day>` reads the mailbox again from a day: every e-mail not handled as a job
alert or a reply — nor waiting for the owner, nor set aside — is classified again, the job alerts handled before are archived, and one summary goes to Telegram
instead of a notice per reply.

## 5. Where the LLM works — and where it never does

The LLM reads text and returns JSON; code decides everything else. The provider is chosen by `LLM_PROVIDER`
(`ollama` on the Mac, or Claude Haiku in the cloud), never by code; each step has its model and parameters in the
table `llm_settings`.

```mermaid
flowchart LR
  subgraph Steps["LLM steps (LLMStepEnum)"]
    resume["resume<br/>resume-extract.md"]
    listing["listing<br/>vacancy-listing.md"]
    mail["mail<br/>job-mail-triage.md"]
    mailReply["mail_reply<br/>mail-reply.md"]
    extractStep["extract<br/>vacancy-extract.md<br/>+ vacancy-extract-pasted.md for a pasted text"]
  end

  cv["cv:import / web upload<br/>(PDF text)"] --> resume --> profile[("resumes: skills by kind and years,<br/>experience, languages, contacts")]
  page["Numbered links of a listing,<br/>titles of a board"] --> listing --> picks["postings, title, role, level, place"]
  headers["Headers of an e-mail"] --> mail --> kind["job alert / recruiter / other"]
  replyText["Body of a reply<br/>(text, clipped)"] --> mailReply --> said["kind, company, position, day, one sentence"]
  text["Text of a vacancy page<br/>(VACANCY_TEXT_MAX_CHARS)"] --> extractStep --> facts[("vacancies: summary, languages,<br/>frameworks, years, Hebrew, level")]

  picks --> code["Code: filters, rules, verdicts"]
  said --> code
  facts --> code
  profile --> code
  code --> verdict["fit · almost · no_fit"]
```

| Guard | Where |
|---|---|
| Web text is fenced in the prompt, a closing tag inside it is removed | `fenceUntrusted` (`llm/helpers/untrusted-text.helper.ts`) |
| A step that reads web text has no tools | every step — one request, one JSON answer |
| Hidden elements are dropped, fields are clipped | crawler, `VACANCY_FIELD_LIMITS` |
| The answer is parsed and checked against a Zod schema | `parseSchemaAnswer` → `LLM_OUTPUT_SCHEMA_INVALID` |
| Known links and positions are not sent again | `listing_links` (not postings, duplicates), the vacancies of the source |

**Never the LLM:** whether a vacancy fits (ADR-002) — that is the rules in `matching/helpers/rules` and the owner; which
page to fetch; whether to send anything. The step `navigation` is reserved for the browser agent of sites whose list
answers a form; it has no caller yet.

## 6. Extraction, matching and Telegram cards

```mermaid
flowchart TD
  job(["extract-vacancy"]) --> how{"Source"}
  how -->|ats| posting["The posting from the board API"]
  how -->|"html / rendered / job mail:<br/>link to a Comeet · Greenhouse · Lever · Workable position"| posting
  how -->|"html / rendered / job mail:<br/>any other link"| fetch["The page, in the mode of its source<br/>(job mail: plain HTML)"]
  how -->|"job mail, LinkedIn or Glassdoor link"| unread["Never opened (ADR-003, ADR-032):<br/>listed, card without a description"]
  unread --> unreadCard[["notify: vacancy-unread — title, company, place,<br/>link, buttons; once, no verdict"]]
  fetch --> jsonld{"JSON-LD JobPosting?"}
  jsonld -->|yes| changed
  jsonld -->|"no, plain HTML with less than<br/>VACANCY_MIN_TEXT_CHARS of text"| browser["The same page in a browser"]
  jsonld -->|no| changed
  browser --> changed
  posting --> changed{"Text changed?<br/>(vacancy_text_hash)"}
  fetch -->|"404 / gone"| closed["closed → card if the owner saw it,<br/>none if skipped last"]
  changed -->|no| done(["nothing to do"])
  changed -->|"no, a page never extracted<br/>that said the position is closed"| closedAgain["closed again without the LLM"]
  changed -->|"yes, empty"| failed["failed read: VACANCY_TEXT_EMPTY"]
  changed -->|yes| llm["LLM step extract → JSON"]
  llm -->|"answer fails the schema"| failed
  failed -->|"VACANCY_EXTRACT_MAX_FAILURES in a row"| skipped(["skipped with the failed fields"])
  llm --> match["Match against the current resume of every profile<br/>one rule per file: languages · place · level · Hebrew ·<br/>experience · role · company"]
  match --> verdict[("vacancy_matches: fit · almost · no_fit<br/>with the finding of each rule")]
  verdict -->|"fit / almost"| card[["notify: vacancy-matched"]]
  verdict -->|no_fit| silent(["no card"])
  card --> tg["Telegram card<br/>Interested · Skip · Applied"]
  tg --> press(("Owner presses"))
  press --> action[("vacancy_actions; Applied opens an application")]
  action --> tick[["notify: vacancy-action-sync<br/>ticks the choice under every card"]]
```

- A text pasted into the browser extension takes the same LLM step and the same rules in the request itself, without a
  queue and without a card (below)
- A new resume version re-matches every open extracted vacancy without the LLM
- A failed read below the limit fails the job and is counted in `vacancy_extract_failures`; a successful read resets
  it. A timeout, `429` or a truncated answer is not counted — it says nothing about the page
- A vacancy seen before and changed sends a card with its new verdict; one closed sends a card only if the owner saw it.
  A vacancy whose latest choice is *Skip* gets no card of any kind — matched, without a description, changed or closed;
  a reply about its application still comes
- A card of a new vacancy names each application to another vacancy of its country whose company and title match by
  words, linked to its original page; a new *Applied* with such an application answers with the latest one and replies to
  the card with the links
- Every message about a vacancy carries what the owner already did: the latest choice ticked under its buttons; a closed
  notice, which has none, writes out the choice and the application. A closed vacancy with an application gets the
  event *Vacancy closed* in the history of the application, its status kept

### A pasted vacancy (ADR-044)

```mermaid
sequenceDiagram
  actor Owner
  participant Panel as Chrome side panel
  participant Web as Web UI
  participant API
  participant LLM

  Owner->>Panel: Copies the page, pastes the text
  Panel->>Web: POST /api/pasted-vacancies { url, page_title, text }
  Note over Web: Only the Origin of the extension, only JSON
  Web->>API: POST /api/vacancies/from-text
  API->>LLM: extract: vacancy-extract.md + vacancy-extract-pasted.md
  LLM-->>API: JSON
  Note over API: Too short, no vacancy, LLM failed: nothing is written
  API->>API: Known by the address or the dedup key, else new in manual:
  API->>API: Store, match by the rules, mark the verdicts as told
  API-->>Web: Card of the vacancy
  Web-->>Panel: Essence, requirements, verdicts with reasons
```

## 7. Applying

The agent prepares; the owner sends. Nothing is submitted, no e-mail is written.

```mermaid
sequenceDiagram
  actor Owner
  participant Web as Web UI
  participant API
  participant Browser as Visible Chrome (Mac)
  participant Form as ATS form

  Owner->>Web: Card of a vacancy → panel Apply
  Web->>API: GET /api/vacancies/:id (apply.profiles, apply.autofill)
  Owner->>Web: Fill in the form (not on a phone)
  Web->>API: POST /api/vacancies/:id/apply-form { profile_id }
  API->>Browser: New tab, own profile (APPLY_BROWSER_PROFILE_DIR)
  Browser->>Form: Open the posting form, or the career page and its embedded form
  API->>Form: Name, e-mail, phone, country, city, LinkedIn, GitHub, PDF of the current resume
  Note over API,Form: Code by known selectors, no LLM. A personal website is never filled
  API-->>Web: { ats, filled, missing }
  Owner->>Form: Checks, answers the rest, solves a captcha, submits
  Owner->>Web: Applied (channel, profile)
  Web->>API: POST /api/vacancies/:id/actions → application opened
  Owner->>Web: Later — status: responded · interview · offer · rejected · withdrawn
```

- The card and the window of *Applied* warn of an application to another vacancy of the same country whose company and
  title match by words, with the page of that vacancy and its original page; *Save* still opens the application
- `APPLY_BROWSER_ENABLED` is on only on the machine with a screen; LinkedIn and job sites with an account are never
  filled — their link opens in the owner's browser (ADR-003, ADR-028)

## 8. Live pages of the web

Any process writes; the open page refreshes itself. Only the topic travels, the page reads its data again (ADR-033).

```mermaid
sequenceDiagram
  participant Writer as Worker · command · MCP · web
  participant PG as PostgreSQL
  participant API
  participant Next as Next /api/events
  participant Lead as Tab with the lock
  participant Tab as Other tabs

  Lead->>Next: EventSource /api/events (one per browser, Web Lock jsa-live-updates)
  Next->>API: GET /api/events (SSE)
  Writer->>PG: INSERT / UPDATE / DELETE
  PG-->>API: at commit — NOTIFY ui_changes {scope: owner, topic}
  Note over API: first and last change of a topic within UI_EVENTS_COALESCE_MS
  API-->>Next: event: change {topic}
  Next-->>Lead: event: change {topic}
  Lead-->>Tab: BroadcastChannel jsa-live-updates
  Note over Lead,Tab: the section shows the topic → router.refresh(), at most once a second
  Lead->>Next: page render
  Next->>API: GET /api/vacancies … (filters from the address)
```

- The page of a record does not refresh for `viewed`: its own mark would render it twice. The tab remembers it, and
  a list brought back with *Back* or *Forward* refreshes once
- `heartbeat` every `UI_EVENTS_HEARTBEAT_MS` keeps a quiet stream open
- The API down: Next answers 502, every tab shows the API *not reachable*, the tab with the lock opens the stream
  again every 5 s; when it opens, every tab refreshes once
- Sections and their topics: the home page — `vacancies`, `applications`, `sources`, `viewed`, `job_mail`; vacancies —
  `vacancies`, `applications`, `viewed`; applications — `applications`, `viewed`, `job_mail`; companies — `vacancies`, `sources`, `viewed`; sources — `sources`, `candidates`; resumes — `resumes`
