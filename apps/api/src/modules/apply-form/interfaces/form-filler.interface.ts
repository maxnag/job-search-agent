import type { Page } from 'playwright';

import type { ATSKindEnum, ApplyFormFieldEnum } from '@job-agent/shared';

/**
 * A file to attach to a form, under the name the recruiter sees
 */
export interface IFormFillFile {
  /**
   * File name
   *
   * @var {string}
   */
  readonly name: string;

  /**
   * Media type
   *
   * @var {string}
   */
  readonly mimeType: string;

  /**
   * Content
   *
   * @var {Buffer}
   */
  readonly buffer: Buffer;
}

/**
 * What a form is filled in with — the contacts of one resume version and its file; null — the resume has no such value.
 * A personal site is never filled in: the other links of a resume are often links of its projects
 */
export interface IFormFillInput {
  /**
   * First name — the first word of the name
   *
   * @var {string | null}
   */
  readonly firstName: string | null;

  /**
   * Last name — the rest of the name
   *
   * @var {string | null}
   */
  readonly lastName: string | null;

  /**
   * Full name
   *
   * @var {string | null}
   */
  readonly fullName: string | null;

  /**
   * E-mail address
   *
   * @var {string | null}
   */
  readonly email: string | null;

  /**
   * Phone number
   *
   * @var {string | null}
   */
  readonly phone: string | null;

  /**
   * Country, in English, told by the code of the phone number
   *
   * @var {string | null}
   */
  readonly country: string | null;

  /**
   * City
   *
   * @var {string | null}
   */
  readonly city: string | null;

  /**
   * LinkedIn profile
   *
   * @var {string | null}
   */
  readonly linkedin: string | null;

  /**
   * GitHub profile
   *
   * @var {string | null}
   */
  readonly github: string | null;

  /**
   * The resume file
   *
   * @var {IFormFillFile}
   */
  readonly resume: IFormFillFile;
}

/**
 * Which fields of a form were filled in
 */
export interface IFormFillReport {
  /**
   * Fields filled in
   *
   * @var {ApplyFormFieldEnum[]}
   */
  readonly filled: ApplyFormFieldEnum[];

  /**
   * Fields the resume has a value for, but the form has no such field or did not take the value
   *
   * @var {ApplyFormFieldEnum[]}
   */
  readonly missing: ApplyFormFieldEnum[];
}

/**
 * How long a filler waits for what a form does, in milliseconds
 */
export interface IFormFillLimits {
  /**
   * The form to appear
   *
   * @var {number}
   */
  readonly formMs: number;

  /**
   * The page to go quiet — a page that keeps polling never does
   *
   * @var {number}
   */
  readonly settleMs: number;

  /**
   * A field with suggestions to show them
   *
   * @var {number}
   */
  readonly suggestionMs: number;

  /**
   * The board to read an attached resume and fill the fields itself
   *
   * @var {number}
   */
  readonly resumeReadMs: number;
}

/**
 * Fills in the application form of one applicant tracking system, by the known markup of its fields — never sends it
 */
export interface IFormFiller {
  /**
   * The applicant tracking system it serves
   *
   * @var {ATSKindEnum}
   */
  readonly kind: ATSKindEnum;

  /**
   * Wait for the form on the page, then fill in every field it has a value for
   *
   * @param {Page} page The page of the form, already open
   * @param {IFormFillInput} input
   * @param {IFormFillLimits} limits
   *
   * @throws {Error} A Playwright `TimeoutError` if the form does not appear within the limit
   *
   * @returns {Promise<IFormFillReport>}
   */
  fill(page: Page, input: IFormFillInput, limits: IFormFillLimits): Promise<IFormFillReport>;
}
