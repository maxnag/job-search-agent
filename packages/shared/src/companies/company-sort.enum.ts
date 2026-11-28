/**
 * Orders of the list of companies: by fitting vacancies (`fit` and `almost`), by open vacancies, by name, by the
 * latest vacancy seen
 */
export enum CompanySortEnum {
  MATCHED = 'matched',
  VACANCIES = 'vacancies',
  NAME = 'name',
  LAST_SEEN_AT = 'lastSeenAt'
}
