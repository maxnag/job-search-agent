---
paths:
  - "**/*.{ts,tsx}"
---

# Code Style — what this project adds

## Imports

- [ ] ESM (`module: nodenext`): a relative import carries the `.js` extension of the compiled file —
      `import { VacancyService } from './vacancy.service.js'`, never without an extension or with `.ts`
- [ ] A workspace package is imported by its name (`@job-agent/db`), never by a relative path into another package

## Constants

- [ ] Queue names, job names, scheduler ids and Redis keys live in one registry in `packages/shared` — never a
      literal at the call site
- [ ] Shared enums live in `packages/shared`; an enum one module uses lives in that module's `enums/`
