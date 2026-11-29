/**
 * Why filling in a form failed, as the panel tells the owner: filling is off on this machine, no form of a known
 * system, the profile has no resume file, the resume has no contacts, the browser did not start, the form did not
 * appear, anything else
 */
export enum ApplyFormErrorEnum {
  DISABLED = 'disabled',
  UNSUPPORTED = 'unsupported',
  NO_RESUME = 'noResume',
  NO_CONTACTS = 'noContacts',
  BROWSER_FAILED = 'browserFailed',
  FORM_NOT_FOUND = 'formNotFound',
  FAILED = 'failed'
}
