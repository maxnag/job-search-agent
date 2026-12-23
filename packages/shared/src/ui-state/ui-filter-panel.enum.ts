/**
 * Filter panels of the web UI, each remembers its own fold. A new group of filters gets a value here — the API, the
 * store and `FilterPanel` take it as it is
 */
export enum UIFilterPanelEnum {
  VACANCIES = 'vacancies',
  APPLICATIONS = 'applications',
  COMPANY = 'company'
}
