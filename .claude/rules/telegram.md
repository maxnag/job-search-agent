---
paths:
  - "apps/api/src/modules/notify/**"
---

# Telegram — what this project adds

- [ ] A message about a vacancy is built with what the owner already did about it (`NotificationRepository.findPrevious`):
      a message with buttons gets them through `keyboardOf()` — the latest choice ticked — never a bare
      `actionKeyboard(vacancyId)`; a message without buttons writes the choice and the application out
- [ ] The title line of a vacancy is `vacancyTitleHTML()` — its id, then the clipped title — in every message
