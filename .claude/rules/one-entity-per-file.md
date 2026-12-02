---
paths:
  - "apps/**/*.ts"
  - "packages/**/*.ts"
---

# One Entity Per File — what this project adds

## Constants

Exported constants live in a registry file of their topic (`log.constants.ts`) or next to the enum they derive
from.

## Moving an interface out of a class file — checklist

- [ ] The file is `<topic>.interface.ts`; in a package it lives in `packages/<pkg>/src/interfaces/`
- [ ] Move the interface **with its JSDoc**, unchanged
- [ ] A package: one `export *` line in `src/index.ts` (alphabetical), then `pnpm build`
