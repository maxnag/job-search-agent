# Workflow — what this project adds

## Before writing code

- [ ] NestJS 12, BullMQ 6 and ioredis 6 changed their APIs — check them in Context7 or the official docs, never from memory

## Plans

- [ ] A symptom in a plan is written as roles: "a vacancy seen first in an e-mail, then on the career page" — never
      a vacancy id or a recruiter's name; a log line as its template (`Vacancy <id> extracted`)

## Commits

- [ ] Never commit Gmail OAuth credentials, the Telegram bot token, real e-mails or real vacancy dumps with personal data

## Self-review — project specific

- [ ] Does any LLM call decide whether a vacancy fits? It must not — that is a filter or the human
- [ ] Is every external request rate-limited, not only time-limited?
- [ ] Are DTOs / LLM outputs validated with a Zod schema before use?
- [ ] Does any log line carry an e-mail body, an address or a token? It must not
