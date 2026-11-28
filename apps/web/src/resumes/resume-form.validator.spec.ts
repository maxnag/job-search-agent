import { describe, expect, it } from 'vitest';

import { RESUME_MAX_BYTES, validateResumeForm } from './resume-form.validator';
import { ResumeUploadErrorEnum } from './resume-upload-error.enum';

/**
 * A chosen file
 *
 * @param {string} name
 * @param {number} [size]
 *
 * @returns {File}
 */
function file(name: string, size = 10): File {
  return new File([new Uint8Array(size)], name, { type: 'application/pdf' });
}

describe('validateResumeForm', () => {
  it('takes a PDF and a trimmed profile', () => {
    const pdf = file('CV.PDF');

    expect(validateResumeForm(pdf, ' developer ')).toEqual({ file: pdf, profile: 'developer' });
  });

  it('takes a PDF of the largest size', () => {
    expect(validateResumeForm(file('cv.pdf', RESUME_MAX_BYTES), 'developer')).not.toBeInstanceOf(Array);
  });

  it.each([
    ['no file', null, [ResumeUploadErrorEnum.FILE_REQUIRED]],
    ['an empty file input', file('', 0), [ResumeUploadErrorEnum.FILE_REQUIRED]],
    ['another extension', file('cv.docx'), [ResumeUploadErrorEnum.FILE_INVALID]],
    ['a file a byte too large', file('cv.pdf', RESUME_MAX_BYTES + 1), [ResumeUploadErrorEnum.FILE_TOO_LARGE]]
  ])('refuses %s', (_case, chosen, errors) => {
    expect(validateResumeForm(chosen, 'developer')).toEqual(errors);
  });

  it('names one error per field', () => {
    expect(validateResumeForm(null, ' ')).toEqual([ResumeUploadErrorEnum.FILE_REQUIRED, ResumeUploadErrorEnum.PROFILE_REQUIRED]);
    expect(validateResumeForm(file('cv.pdf'), 'x'.repeat(101))).toEqual([ResumeUploadErrorEnum.PROFILE_TOO_LONG]);
  });
});
