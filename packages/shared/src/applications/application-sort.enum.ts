/**
 * Orders of the list of applications: by the id of the vacancy, by the date it was sent, by the date of its current status, by company
 */
export enum ApplicationSortEnum {
  ID = 'id',
  APPLIED_AT = 'appliedAt',
  STATUS_AT = 'statusAt',
  COMPANY = 'company'
}
