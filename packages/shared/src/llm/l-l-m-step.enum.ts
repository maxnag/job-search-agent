/**
 * Pipeline steps that call the LLM; each one has its own row of settings per provider
 */
export enum LLMStepEnum {
  RESUME = 'resume',
  LISTING = 'listing',
  MAIL = 'mail',
  MAIL_REPLY = 'mail_reply',
  EXTRACT = 'extract',
  NAVIGATION = 'navigation'
}
