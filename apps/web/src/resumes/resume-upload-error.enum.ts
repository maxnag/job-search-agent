/**
 * Why an upload failed, as the form tells the owner: no file, not a PDF, too large, no profile name, a name too long,
 * a scan without text, not a resume at all, the LLM did not read it, anything else
 */
export enum ResumeUploadErrorEnum {
  FILE_REQUIRED = 'fileRequired',
  FILE_INVALID = 'fileInvalid',
  FILE_TOO_LARGE = 'fileTooLarge',
  PROFILE_REQUIRED = 'profileRequired',
  PROFILE_TOO_LONG = 'profileTooLong',
  NO_TEXT = 'noText',
  NOT_RESUME = 'notResume',
  EXTRACTION_FAILED = 'extractionFailed',
  FAILED = 'failed'
}
