import type { ATSKindEnum } from '../sources/a-t-s-kind.enum.js';
import type { ApplyFormFieldEnum } from './apply-form-field.enum.js';

/**
 * A request to fill in the application form of a vacancy in the browser on the owner's machine
 */
export interface IApplyFormRequest {
  /**
   * Profile whose current resume fills the form
   *
   * @var {number}
   */
  readonly profile_id: number;
}

/**
 * What was filled in: the form stays open for the owner, who checks it and sends it
 */
export interface IApplyFormAnswer {
  /**
   * The applicant tracking system of the form
   *
   * @var {ATSKindEnum}
   */
  readonly ats: ATSKindEnum;

  /**
   * Fields filled in
   *
   * @var {readonly ApplyFormFieldEnum[]}
   */
  readonly filled: readonly ApplyFormFieldEnum[];

  /**
   * Fields the resume has a value for, but the form has no such field or did not take the value
   *
   * @var {readonly ApplyFormFieldEnum[]}
   */
  readonly missing: readonly ApplyFormFieldEnum[];
}
