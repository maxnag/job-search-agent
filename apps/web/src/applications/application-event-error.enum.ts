/**
 * What the form of a new status says when it is not stored — each a key of the dictionary
 */
export enum ApplicationEventErrorEnum {
  STATUS_REQUIRED = 'statusRequired',
  DAY_INVALID = 'dayInvalid',
  DAY_IN_FUTURE = 'dayInFuture',
  NOTE_TOO_LONG = 'noteTooLong',
  FAILED = 'failed'
}
