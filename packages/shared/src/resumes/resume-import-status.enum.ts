/**
 * Outcome of a resume import: a new version, the same file again, or an older version made current again
 */
export enum ResumeImportStatusEnum {
  CREATED = 'created',
  UNCHANGED = 'unchanged',
  RESTORED = 'restored'
}
