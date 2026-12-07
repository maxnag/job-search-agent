/**
 * Who wrote an event into the history of an application: `web` — the owner, `mail` — the code, from a reply in the
 * mailbox, `vacancy_closed` — the code, when the vacancy closed; that event keeps the status as it was and never
 * becomes the status of the application
 */
export enum ApplicationEventSourceEnum {
  WEB = 'web',
  MAIL = 'mail',
  VACANCY_CLOSED = 'vacancy_closed'
}
