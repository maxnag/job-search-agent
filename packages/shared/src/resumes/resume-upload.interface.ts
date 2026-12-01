import type { LanguageLevelEnum } from '../skills/language-level.enum.js';
import type { SkillKindEnum } from '../skills/skill-kind.enum.js';
import type { VacancyMatchVerdictEnum } from '../vacancies/vacancy-match-verdict.enum.js';
import type { ResumeImportStatusEnum } from './resume-import-status.enum.js';

/**
 * How many skills of one kind a new version names, the hidden ones left out
 */
export interface IResumeUploadSkillCount {
  /**
   * Kind
   *
   * @var {SkillKindEnum}
   */
  readonly kind: SkillKindEnum;

  /**
   * Skills of the kind
   *
   * @var {number}
   */
  readonly count: number;
}

/**
 * A spoken language of a new version
 */
export interface IResumeUploadLanguage {
  /**
   * ISO 639-1 code
   *
   * @var {string}
   */
  readonly code: string;

  /**
   * Level
   *
   * @var {LanguageLevelEnum}
   */
  readonly level: LanguageLevelEnum;
}

/**
 * What the LLM read from a new version
 */
export interface IResumeUploadSummary {
  /**
   * Years of experience
   *
   * @var {number | null}
   */
  readonly experience_years: number | null;

  /**
   * Skills by kind
   *
   * @var {readonly IResumeUploadSkillCount[]}
   */
  readonly skills: readonly IResumeUploadSkillCount[];

  /**
   * Spoken languages
   *
   * @var {readonly IResumeUploadLanguage[]}
   */
  readonly languages: readonly IResumeUploadLanguage[];
}

/**
 * What uploading a resume did: the version, and the vacancies matched against the current versions again
 */
export interface IResumeUploadAnswer {
  /**
   * A new version, the same file again, or an older version made current again
   *
   * @var {ResumeImportStatusEnum}
   */
  readonly status: ResumeImportStatusEnum;

  /**
   * Profile
   *
   * @var {string}
   */
  readonly profile: string;

  /**
   * Id of the version that is current now
   *
   * @var {number}
   */
  readonly resume_id: number;

  /**
   * What the LLM read; only for a new version
   *
   * @var {IResumeUploadSummary | null}
   */
  readonly summary: IResumeUploadSummary | null;

  /**
   * Open extracted vacancies by verdict against the current version
   *
   * @var {Readonly<Record<VacancyMatchVerdictEnum, number>>}
   */
  readonly verdicts: Readonly<Record<VacancyMatchVerdictEnum, number>>;

  /**
   * Vacancies that now fit or almost fit and get a Telegram card
   *
   * @var {number}
   */
  readonly notifiable: number;
}
