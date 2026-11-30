---
paths:
  - "apps/**/*.ts"
  - "packages/**/*.ts"
---

# One Entity Per File — what this project adds

## Enums

- [ ] A constant derived from the enum (`QUEUE_NAMES` from `QueueNameEnum`) may live in the enum's file — `const`
      does not count

## Constants

Exported constants live in a registry file of their topic (`log.constants.ts`) or next to the enum they derive
from. Non-exported constants and regular expressions stay in the file that uses them.

## Moving an interface out of a class file — checklist

- [ ] New file in the module's `interfaces/` (`packages/<pkg>/src/interfaces/` for a package): `<topic>.interface.ts`
- [ ] Move the interface **with its JSDoc**, unchanged
- [ ] The class imports it back by a relative path with `.js`
- [ ] A package: one `export *` line in `src/index.ts` (alphabetical), then `pnpm build`
- [ ] `pnpm prettier:fix` — Prettier orders the imports
