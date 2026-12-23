---
paths:
  - "apps/web/**"
---

# Web UI (Next.js)

Why the web looks like this: ADR-025 in [docs/decisions.md](../../docs/decisions.md). The Next.js docs of the
installed version live in `node_modules/next/dist/docs` — read them before writing an API from memory: Next 16 renamed
`middleware` to `proxy`, generates `PageProps` / `LayoutProps` types (`next typegen`) and has root params.

## The browser talks only to Next

- [ ] Data comes from the NestJS API only through the server-only modules of `src/server/api/` — one file per
      section of the API (`vacancies.a-p-i.ts` → `vacanciesAPI.list()`), the shared core in `request.ts`; a client
      component never calls `fetch` to the API and never knows its address
- [ ] A new method goes into the file of its section; a new section of the API is a new file, never an addition to
      another section's object
- [ ] Every answer of the API is validated with a Zod schema in the client before use; a failure is an
      `APIClientError` with a code (`APIErrorCodeEnum`), never a raw `fetch` error
- [ ] The API speaks snake_case: a schema of `src/server/schemas/` takes the names of the API and gives the web
      camelCase through `.transform()`; a body is written in snake_case by the client of its section. Names in the
      address of a page and fields of a form sent to a Server Action are snake_case too
- [ ] A read that a page and its `generateMetadata` (or the layout and a page) both call is wrapped in React
      `cache()` — one call to the API per render
- [ ] A function that reads the API starts with `await connection()` — a catch around the request would otherwise
      swallow the signal that the page is dynamic, and the build would prerender it
- [ ] A page refreshes itself by the topics of its section (ADR-033): a new section names them in `SECTION_TOPICS`
      (`src/live-updates/page-topics.helper.ts`); a new table a page shows gets the statement trigger
      `notify_ui_change('<topic>')` in its migration, the topic in `UIChangeTopicEnum`. The page of a record
      (`isRecordPage`) ignores `viewed`; the mark of an opened record leaves every refresh to the stream
- [ ] The page *System* refreshes itself by time (`SystemRefresh`): its numbers come from Redis, Prometheus and the
      machine, which have no trigger. No other page polls
- [ ] A part of the page *System* that the API gives as `null` is a text in its place, never an error of the page; a
      failure of the API itself is an answer too (`systemAPI` gives `undefined`)
- [ ] `proxy.ts` refuses a `Host` that is not the loopback or in `WEB_ALLOWED_HOSTS` (ADR-044). Its `matcher` leaves out
      only the internals of Next: an address left out is open to other sites
- [ ] Every request of a page, a Server Action or a route of `/api` gets a new `x-request-id` in `proxy.ts`; the server reads it with
      `currentRequestId()` and `requestRaw` sends it on to the API — a browser never chooses it. The error page shows
      it (`RequestIdProvider` in the layout)
- [ ] `process.env` is read only in `src/server/env.ts` (Zod, defaults); a new `WEB_*` key goes into `.env.example`.
      No `NEXT_PUBLIC_*` variable — nothing of the configuration reaches the browser

## Server and client components

- [ ] A component is a server component by default; `'use client'` only where there is state, an event handler or a
      browser hook — and as deep in the tree as possible
- [ ] A server component never passes a function to a client component (`component={Link}` of Mantine included) —
      wrap it in a small client component (`ButtonLink`)
- [ ] Slow data streams in through `<Suspense>` with a fallback; the frame never waits for the API
- [ ] A redirect that must answer 3xx lives in `redirects()` of `next.config.ts` — a redirect or `notFound()` after
      streaming has started answers 200
- [ ] A `loading.tsx` wraps only a list, in a route group (`vacancies/(list)/`); a page that may call `notFound()`
      (a card, a company, `[...rest]`) has no loading boundary above it, so it answers a real 404
- [ ] A request that waits for a board or an LLM (adding a source, uploading a resume, deciding a candidate) uses
      `WEB_API_SLOW_TIMEOUT_MS`; every other request `WEB_API_TIMEOUT_MS`

## Language and addresses

- [ ] The language is the first segment of every address (`/en/…`, `/uk/…`, next-intl, `localePrefix: 'always'`);
      a link goes through `Link` / `getPathname` of `src/i18n/navigation.tsx`, never a bare `next/link` with a
      hand-written prefix
- [ ] No link prefetches (ADR-036): `Link` of `navigation.tsx` sets `prefetch={false}` and shows `LinkPendingHint`
      while its page is on its way; ESLint forbids `next/link` and `next-intl/navigation` elsewhere
- [ ] Every visible text is a key in both `src/i18n/messages/en.json` and `src/i18n/messages/uk.json` — never a
      literal in a component; the keys are typed through `AppConfig` (`src/global.ts`)
- [ ] Filters and the page state that a link should keep live in the query string, never only in component state
- [ ] A dynamic segment that is not an id (`companies/[key]`) comes in `params` still encoded: the page decodes it
      once, and a broken encoding answers 404, before the value goes to an API client that encodes it again
- [ ] Every cookie of the web is named with the `jsa-` prefix (`jsa-locale`, `jsa-navbar-collapsed`), a library's cookie
      included where it can be renamed — the projects on `localhost` share the cookies of the host, whatever the port
- [ ] Every page exports `generateMetadata` with its own title; the layout adds the application name by the template

## Files and names

- [ ] A component is PascalCase, its props are a non-exported `I…Props` interface in the same file with `Readonly`
      properties
- [ ] Routes are folders of `src/app/[locale]/`; `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`,
      `not-found.tsx` keep the names Next expects
- [ ] Imports use the `@/` alias for `src/`; relative imports carry no extension — the web resolves modules as a
      bundler, not as `nodenext`

## Lists and forms

- [ ] One list of vacancies for every page — `VacancyList` takes the defaults of its page (`VACANCY_SEARCH_DEFAULTS`,
      `VACANCY_SEARCH_COMPANY` on a company page); a page never copies the list to change its defaults
- [ ] The API orders a list (`sort`, `order`), never the browser; the order lives in the address
- [ ] A record is opened through `RecordLink` (a page of ours, which renders `MarkViewed`) or `ExternalRecordLink`
      (a site, a board, a PDF); a record already opened sends no mark again
- [ ] A table under a text search field (`q`) draws each text the API searches through `SearchHighlight`
      (`components/search-highlight.tsx`) with the query — the found part is marked; an id and a filter by a fixed
      list of values are never marked
- [ ] A default shared by several lists is one constant — the countries are `DEFAULT_COUNTRIES`
      (`src/search/default-countries.constants.ts`), never a literal `['IL', 'UA']`
- [ ] The menu of a computer folds into a strip of icons by the burger — the cookie `jsa-navbar-collapsed`, read by
      the layout; a phone ignores it and opens the menu over the page
- [ ] The filters of a list fold behind `FilterPanel` (`components/filter-panel.tsx`) — each panel has its own fold,
      per kind of device. A new group of filters gets a value of `UIFilterPanelEnum`, its page builds the fold with
      `filterPanelFold(state, UIFilterPanelEnum.<PANEL>, phone)` and it reaches `FilterPanel` as `fold`; the panel
      remembers a press itself, a page or a list never does
- [ ] A list of the menu changes its address only through `useListAddress(<UIStatePageEnum>)` — it remembers the query
      before the address changes; its page reads `listUIState()` and renders `RememberedAddress`. The choices the web
      remembers for every device live in Redis through `/api/ui-state`, never in a cookie or the browser storage
- [ ] A paged list is built from the shared pieces of `src/search/`, never its own copy: `useListSearch` changes its
      address, `parse*Search` reads a query record (`queryRecord` turns a text query into one), `to*Query` writes
      through `appendList` / `appendAll` / `setValues` / `unlessDefault`, its schema takes the fields of
      `search-fields.schema.ts`, the link into a card carries `backQuery`. Its table spreads `listTableProps` and adds
      only its records, their id and its columns
- [ ] A server request from an effect is sent once per value — the strict mode of React runs an effect twice in
      development (`MarkViewed` keeps the record it sent in a ref)
- [ ] Something new is added from the web through `FormModal`: a button, a window, the form mounted anew on each
      opening; while it sends, the window does not close and the tab asks before leaving
- [ ] A form has `noValidate` and one Zod check (`*.validator.ts`) run in the browser before sending and again in the
      Server Action; an error shows under its field from the dictionary. The form is sent by hand
      (`startTransition` + the action of `useActionState`), never by `action` — React would clear the fields
- [ ] A Server Action sends its request through `onAPIError` (`src/server/api-fallback.helper.ts`): a failure of the API
      is a warning and the answer the form shows; a refusal code becomes the error of the form through
      `errorByAPICode`; the answer of a failure carries the `requestId` the fallback is given, and every place that
      shows the failure — an `Alert`, the error of a field, the hint of a mark — shows it through `ErrorReference`
- [ ] One press, one request: a button that calls a Server Action or the API is `disabled` (or Mantine `loading`,
      which disables too) while its request runs; in a group every button of the group is disabled
- [ ] The column of actions of a table is the second one, right after ID, `noWrap`, titled *Actions*

## UI

- [ ] Mantine components and its theme (`src/theme.ts`) first; no second UI kit, no CSS framework
- [ ] Icons only from `@tabler/icons-react`
- [ ] A `renderOption` of its own on a `Select` / `MultiSelect` draws the option through `CheckedOption`
      (`components/checked-option.tsx`) — Mantine draws the check of a picked option only for the options it renders
- [ ] The colour scheme is Mantine's (`auto` by default, `ColorSchemeScript` in the layout) — never a hand-made toggle of a class
