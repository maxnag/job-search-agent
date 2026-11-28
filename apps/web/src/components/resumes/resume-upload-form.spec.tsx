import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LanguageLevelEnum, ResumeImportStatusEnum, SkillKindEnum } from '@job-agent/shared';

import { uploadResumeAction } from '@/app/[locale]/resumes/actions';
import { ResumeUploadErrorEnum } from '@/resumes/resume-upload-error.enum';

import { renderWithProviders } from '../../../test/render';
import { ResumeUploadForm } from './resume-upload-form';

vi.mock('@/app/[locale]/resumes/actions', () => ({ uploadResumeAction: vi.fn() }));

/**
 * Open the window of the form
 *
 * @param {string[]} profiles
 *
 * @returns {Promise<void>}
 */
async function open(profiles: string[] = ['developer']): Promise<void> {
  renderWithProviders(<ResumeUploadForm profiles={profiles} phone={false} />);
  await userEvent.click(screen.getByRole('button', { name: 'Upload a resume' }));
  await screen.findByRole('button', { name: 'Upload' });
}

/**
 * The hidden file input of the form
 *
 * @returns {HTMLInputElement}
 */
function fileInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]') as HTMLInputElement;
}

describe('ResumeUploadForm', () => {
  afterEach(() => {
    vi.mocked(uploadResumeAction).mockReset();
  });

  it('takes the only profile as the default and says under the file it is missing', async () => {
    await open();

    expect((document.querySelector('input[name="profile"]') as HTMLInputElement).value).toBe('developer');
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(screen.getByText('Choose the resume file.')).toBeDefined();
    expect(uploadResumeAction).not.toHaveBeenCalled();
  });

  it('says under the file it is not a PDF and under the profile it has no name', async () => {
    await open([]);
    await userEvent.upload(fileInput(), new File(['text'], 'cv.docx'), { applyAccept: false });
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(screen.getByText('A PDF file is needed.')).toBeDefined();
    expect(screen.getByText('Give the profile a name.')).toBeDefined();
  });

  it('sends the chosen file in the form', async () => {
    vi.mocked(uploadResumeAction).mockResolvedValue({ answer: null, error: null });
    await open();
    await userEvent.upload(fileInput(), new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    await vi.waitFor(() => expect(uploadResumeAction).toHaveBeenCalled());

    const sent = vi.mocked(uploadResumeAction).mock.calls[0]?.[1];

    expect((sent?.get('file') as File).name).toBe('cv.pdf');
    expect(sent?.get('profile')).toBe('developer');
  });

  it('sends a PDF and shows the version, what the LLM read and how the vacancies matched', async () => {
    vi.mocked(uploadResumeAction).mockResolvedValue({
      answer: {
        status: ResumeImportStatusEnum.CREATED,
        profile: 'developer',
        resumeId: 9,
        summary: {
          experienceYears: 12.5,
          skills: [{ kind: SkillKindEnum.PROGRAMMING_LANGUAGE, count: 5 }],
          languages: [{ code: 'en', level: LanguageLevelEnum.PROFESSIONAL }]
        },
        verdicts: { fit: 18, almost: 42, no_fit: 610 },
        notifiable: 3
      },
      error: null
    });
    await open();
    await userEvent.upload(fileInput(), new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText('Profile developer: a new version, now current')).toBeDefined();
    expect(screen.getByText('Experience: 12.5 years')).toBeDefined();
    expect(screen.getByText('Languages: 5')).toBeDefined();
    expect(screen.getByText('Vacancies matched again: fit 18, almost 42, no fit 610.')).toBeDefined();
    expect(screen.getByText('3 new Telegram cards.')).toBeDefined();
  });

  it('shows under the file that the document is not a resume', async () => {
    vi.mocked(uploadResumeAction).mockResolvedValue({ answer: null, error: ResumeUploadErrorEnum.NOT_RESUME });
    await open();
    await userEvent.upload(fileInput(), new File(['%PDF-1.7'], 'manual.pdf', { type: 'application/pdf' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText('This does not look like a resume — the profile is not changed.')).toBeDefined();
  });
});
