import type { ApplicationStatusEnum, JobMailMessageStatusEnum, MailReplyKindEnum } from '@job-agent/shared';

import type { IJobTraceData } from '../../logging/interfaces/job-trace-data.interface.js';

/**
 * Data of a `mail-reply` job: a reply about an application was read, the owner is told what it said
 */
export interface IMailReplyJob extends IJobTraceData {
  /**
   * Row of the e-mail in `job_mail_messages`
   *
   * @var {number}
   */
  readonly job_mail_message_id: number;

  /**
   * What they answered
   *
   * @var {MailReplyKindEnum}
   */
  readonly kind: MailReplyKindEnum;

  /**
   * What became of the e-mail: `processed` — tied to its application, `unmatched` — waits for the owner in the web,
   * `dismissed` — about no application
   *
   * @var {JobMailMessageStatusEnum}
   */
  readonly mail_status: JobMailMessageStatusEnum;

  /**
   * Status written into the application, null when none was written
   *
   * @var {ApplicationStatusEnum | null}
   */
  readonly status: ApplicationStatusEnum | null;

  /**
   * Company the e-mail names, or its sender domain
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * One sentence of what they said
   *
   * @var {string}
   */
  readonly summary: string;

  /**
   * Day the e-mail sets for a call, a meeting or a deadline, null when none
   *
   * @var {string | null}
   */
  readonly event_date: string | null;

  /**
   * Vacancy of the application found, null when none was found
   *
   * @var {number | null}
   */
  readonly vacancy_id: number | null;

  /**
   * Vacancies of the applications that fitted when the e-mail did not pick one
   *
   * @var {readonly number[]}
   */
  readonly fitting_vacancy_ids: readonly number[];
}
