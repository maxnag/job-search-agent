---
paths:
  - "**/*.spec.ts"
  - "**/*.e2e-spec.ts"
  - "**/test/**"
  - "vitest.config.mts"
---

# Testing — what this project adds

## Unit tests

- [ ] External services here: Postgres, Redis, the LLM providers (Anthropic, Ollama), Gmail, Telegram, Playwright;
      modules that create their client themselves: the Anthropic SDK, `ollama`, `unpdf`, `ioredis`
- [ ] Runner: Vitest with `unplugin-swc` (decorator metadata for Nest DI); the env comes from `.env.example` plus
      placeholders in `vitest.config.mts`
- [ ] A mocked class is typed `DeepMocked<T>`
- [ ] `ConfigService`: the helper `createConfigMock({ NODE_ENV: 'production' })` in `apps/api/test/config-service.mock.ts`
- [ ] Repositories are left out of the unit coverage (`**/repositories/**`): only e2e checks them

## E2E tests

- [ ] The test database is `job_agent_test`; `pnpm db:migrate:test` before the first run and after every new migration

## Run

```bash
pnpm test                                                   # every unit spec
pnpm test:coverage                                          # with coverage → coverage/ (gitignored), thresholds checked
pnpm test apps/api/src/modules/resume/helpers/experience.helper.spec.ts   # one file
```

## Web specs (`apps/web`)

- [ ] They run in the Vitest project `web` (`jsdom`, the JSX transform of Vitest — the SWC of the `api` project parses
      no JSX); `pnpm test` runs every project, `npx vitest run --project web` only the web
- [ ] A component is rendered with `renderWithProviders(ui, locale)` (`apps/web/test/render.tsx`) — the Mantine theme
      in its test environment (`env="test"`: no delayed transitions, no portals, no detached-target check — jsdom gives
      every element a zero size) and the real dictionary; texts are found by what the user reads, never by a class
      name. A dropdown renders in place, so a field of a `Select` is found by its role (`combobox`) and name
- [ ] Queries of Testing Library are the assertion — no `jest-dom`; an element hidden by a breakpoint (`hiddenFrom`)
      is found by its label, jsdom applies the media query of a 1024px window
- [ ] `test/setup.ts` replaces `server-only` and the hooks of `next/navigation` for every spec — a spec sets the address
      with `vi.mocked(usePathname)` / `vi.mocked(useSearchParams)`; the rest of `next/navigation` (`notFound` included)
      stays real, so "not found" is checked by the thrown `NEXT_HTTP_ERROR_FALLBACK;404`
- [ ] A server component or `generateMetadata` gets `vi.mock('next-intl/server', () => import('…/test/next-intl-server.mock'))`
      — `getTranslations` with the real English dictionary; an async server component is awaited and its element rendered
- [ ] The API is never called: `fetch` is stubbed with `vi.stubGlobal`, or the module of the section is mocked —
      `vi.mock('@/server/api/vacancies.a-p-i', () => ({ vacanciesAPI: { list: vi.fn() } }))`
- [ ] `window.location` cannot be spied on in jsdom — a full page load is checked through what builds its address

## Extension specs (`apps/extension`)

- [ ] They run in the Vitest project `extension` (`jsdom`); `npx vitest run --project extension` runs only them
- [ ] `chrome` is stubbed with `chromeMock()` (`apps/extension/test/chrome.mock.ts`): the real English texts, the rest
      mocks. A script that works on load (`panel.ts`, `background.ts`) is imported in the test after `vi.resetModules()`

## Before reporting tests done

- [ ] Coverage thresholds sit 2 points below the measured coverage, rounded down — raise them when coverage rises
