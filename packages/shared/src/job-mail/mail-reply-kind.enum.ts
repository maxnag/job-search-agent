/**
 * What a reply about an application says, read by the LLM from its body: `received` — the application reached them;
 * `rejected`; `interview` — a call or a meeting; `assignment` — a test task; `offer`; `other` — anything else
 */
export enum MailReplyKindEnum {
  RECEIVED = 'received',
  REJECTED = 'rejected',
  INTERVIEW = 'interview',
  ASSIGNMENT = 'assignment',
  OFFER = 'offer',
  OTHER = 'other'
}
