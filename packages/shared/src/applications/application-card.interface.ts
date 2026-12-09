import type { VacancyStageEnum } from '../vacancies/vacancy-stage.enum.js';
import type { ApplicationChannelEnum } from './application-channel.enum.js';
import type { ApplicationEventSourceEnum } from './application-event-source.enum.js';
import type { ApplicationStatusEnum } from './application-status.enum.js';

/**
 * A status of an application, with its date and note — set by the owner, or by the code from a reply
 */
export interface IApplicationEvent {
  /**
   * Event id
   *
   * @var {number}
   */
  readonly application_event_id: number;

  /**
   * Status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * The date the owner gave, ISO 8601
   *
   * @var {string}
   */
  readonly at: string;

  /**
   * Note
   *
   * @var {string | null}
   */
  readonly note: string | null;

  /**
   * Who wrote it: the owner in the web, or the code from a reply in the mailbox
   *
   * @var {ApplicationEventSourceEnum}
   */
  readonly source: ApplicationEventSourceEnum;

  /**
   * The e-mail a status read from a reply came from — it can be untied; null for any other
   *
   * @var {number | null}
   */
  readonly job_mail_message_id: number | null;
}

/**
 * The vacancy an application| null;
}
 
/**
 * The vacancy an application was sent to
 */
export interface IApplicationVacancy {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancy_id: number;

  /**
   * Title
   *
   * @var {string}
   */
  readonly title: string;

  /**
   * Company
   *
   * @var {string}
   */
  readonly company: string;

  /**
   * Key of the company — its normalized name, the address of its page
   *
   * @var {string}
   */
  readonly company_key: string;

  /**
   * City
   *
   * @var {string | null}
   */
  readonly city: string | null;

  /**
   * Country code
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * Stage
   *
   * @var {VacancyStageEnum}
   */
  readonly stage: VacancyStageEnum;

  /**
   * Where to apply — the page of the position, or its copy on the board of the company when the page is never opened
   *
   * @var {string}
   */
  readonly apply_url: string;
}

/**
 * The resume version an application went with
 */
export interface IApplicationResume {
  /**
   * Resume version id
   *
   * @var {number}
   */
  readonly resume_id: number;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;

  /**
   * File name
   *
   * @var {string}
   */
  readonly file_name: string;
}

/**
 * An application with its history
 */
export interface IApplicationCard {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly application_id: number;

  /**
   * Current status
   *
   * @var {ApplicationStatusEnum}
   */
  readonly status: ApplicationStatusEnum;

  /**
   * How it was sent; null — not told
   *
   * @var {ApplicationChannelEnum | null}
   */
  readonly channel: ApplicationChannelEnum | null;

  /**
   * When it was sent, ISO 8601
   *
   * @var {string}
   */
  readonly applied_at: string;

  /**
   * Date of the current status, ISO 8601
   *
   * @var {string}
   */
  readonly status_at: string;

  /**
   * Vacancy
   *
   * @var {IApplicationVacancy}
   */
  readonly vacancy: IApplicationVacancy;

  /**
   * Resume version; null — no profile fitted the vacancy when it was sent
   *
   * @var {IApplicationResume | null}
   */
  readonly resume: IApplicationResume | null;

  /**
   * History, oldest first
   *
   * @var {readonly IApplicationEvent[]}
   */
  readonly events: readonly IApplicationEvent[];

  /**
   * The owner opened it
   *
   * @var {boolean}
   */
  readonly is_viewed: boolean;
}
