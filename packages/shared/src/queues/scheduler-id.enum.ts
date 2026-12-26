/**
 * Ids of the BullMQ Job Schedulers that start the pipeline on a schedule
 */
export enum SchedulerIdEnum {
  SCAN_SOURCES = 'scan-sources',
  DISCOVER_SOURCES = 'discover-sources',
  CHECK_CANDIDATES = 'check-candidates',
  NOTIFY_PENDING = 'notify-pending',
  READ_JOB_MAIL = 'read-job-mail'
}
