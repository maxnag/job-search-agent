'use client';

import { Alert, Autocomplete, Button, FileInput, Group, Stack, Text } from '@mantine/core';
import { IconCheck, IconFileUpload } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useEffect, useState } from 'react';

import { ResumeImportStatusEnum, VacancyMatchVerdictEnum } from '@job-agent/shared';

import { uploadResumeAction } from '@/app/[locale]/resumes/actions';
import { ErrorReference } from '@/components/error-reference';
import { FormModal } from '@/components/form-modal';
import { validateResumeForm } from '@/resumes/resume-form.validator';
import { ResumeUploadErrorEnum } from '@/resumes/resume-upload-error.enum';
import type { IResumeUploadState } from '@/resumes/resume-upload-state.interface';

/**
 * State of the form before the first send
 *
 * @type {IResumeUploadState}
 */
const INITIAL: IResumeUploadState = { answer: null, error: null };

/**
 * Props of the form inside the window
 */
interface IResumeFormProps {
  /**
   * Names of the profiles; a new name makes a new profile
   *
   * @var {readonly string[]}
   */
  readonly profiles: readonly string[];

  /**
   * Called when the form starts and stops sending
   *
   * @var {(busy: boolean) => void}
   */
  readonly onBusyChange: (busy: boolean) => void;
}

/**
 * Errors shown under the file field
 *
 * @type {ReadonlySet<ResumeUploadErrorEnum>}
 */
const FILE_ERRORS: ReadonlySet<ResumeUploadErrorEnum> = new Set([
  ResumeUploadErrorEnum.FILE_REQUIRED,
  ResumeUploadErrorEnum.FILE_INVALID,
  ResumeUploadErrorEnum.FILE_TOO_LARGE,
  ResumeUploadErrorEnum.NO_TEXT,
  ResumeUploadErrorEnum.NOT_RESUME
]);

/**
 * Errors shown under the profile field
 *
 * @type {ReadonlySet<ResumeUploadErrorEnum>}
 */
const PROFILE_ERRORS: ReadonlySet<ResumeUploadErrorEnum> = new Set([
  ResumeUploadErrorEnum.PROFILE_REQUIRED,
  ResumeUploadErrorEnum.PROFILE_TOO_LONG
]);

/**
 * The form inside the window: a PDF and its profile, picked or typed, with the answer of its last send. It is checked
 * in the browser before it is sent and once more by the Server Action; an error shows under its field. The form is
 * sent by hand, not by `action`, so the chosen file and the profile stay whatever the answer; the chosen file is kept
 * in state and put into the form on sending
 *
 * @param {IResumeFormProps} props
 *
 * @returns {React.JSX.Element}
 */
function ResumeForm({ profiles, onBusyChange }: Readonly<IResumeFormProps>): React.JSX.Element {
  const t = useTranslations('resumes.upload');
  const tEnums = useTranslations('enums');
  const [{ answer, error: sent, requestId }, action, isPending] = useActionState(uploadResumeAction, INITIAL);
  const [checked, setChecked] = useState<readonly ResumeUploadErrorEnum[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const sentErrors = sent ? [sent] : [];
  const errors = checked.length ? checked : sentErrors;
  const fileError = errors.find(error => FILE_ERRORS.has(error));
  const profileError = errors.find(error => PROFILE_ERRORS.has(error));
  const formError = errors.find(error => !FILE_ERRORS.has(error) && !PROFILE_ERRORS.has(error));

  useEffect(() => {
    onBusyChange(isPending);
  }, [isPending, onBusyChange]);

  /**
   * Check the form and send it if it is right
   *
   * @param {React.SubmitEvent<HTMLFormElement>} event
   *
   * @returns {void}
   */
  function submit(event: React.SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();

    const form = new FormData(event.currentTarget);

    form.delete('file');

    if (file) {
      form.set('file', file);
    }

    const fields = validateResumeForm(form.get('file'), form.get('profile'));

    setChecked(Array.isArray(fields) ? fields : []);

    if (!Array.isArray(fields)) {
      startTransition(() => action(form));
    }
  }

  return (
    <form noValidate onSubmit={submit}>
      <Stack gap="sm">
        <FileInput
          label={t('file')}
          placeholder={t('filePlaceholder')}
          accept="application/pdf"
          clearable
          withAsterisk
          error={fileError ? t(`errors.${fileError}`) : undefined}
          value={file}
          onChange={chosen => {
            setFile(chosen);
            setChecked([]);
          }}
        />
        <Autocomplete
          name="profile"
          label={t('profile')}
          description={t('profileHint')}
          data={[...profiles]}
          defaultValue={profiles.length === 1 ? profiles[0] : undefined}
          withAsterisk
          error={profileError ? t(`errors.${profileError}`) : undefined}
          onChange={() => setChecked([])}
        />
        {formError ? (
          <Alert color="red" variant="light">
            {t(`errors.${formError}`)}
            <ErrorReference requestId={requestId} />
          </Alert>
        ) : null}
        {answer && errors.length === 0 ? (
          <Alert color="teal" variant="light" icon={<IconCheck size={16} />}>
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                {t(`status.${answer.status}`, { profile: answer.profile })}
              </Text>
              {answer.summary ? (
                <>
                  <Text size="sm">{t('experience', { years: answer.summary.experienceYears ?? 0 })}</Text>
                  <Text size="sm">
                    {answer.summary.skills
                      .map(skill => t('skillCount', { kind: tEnums(`skillKind.${skill.kind}`), count: skill.count }))
                      .join(' · ')}
                  </Text>
                  <Text size="sm">
                    {t('languages')}:{' '}
                    {answer.summary.languages
                      .map(language =>
                        t('language', { code: language.code.toUpperCase(), level: tEnums(`languageLevel.${language.level}`) })
                      )
                      .join(', ')}
                  </Text>
                </>
              ) : null}
              {answer.status === ResumeImportStatusEnum.UNCHANGED ? null : (
                <Group gap="xs">
                  <Text size="sm">
                    {t('matched', {
                      fit: answer.verdicts[VacancyMatchVerdictEnum.FIT],
                      almost: answer.verdicts[VacancyMatchVerdictEnum.ALMOST],
                      noFit: answer.verdicts[VacancyMatchVerdictEnum.NO_FIT]
                    })}
                  </Text>
                  <Text size="sm">{t('notifiable', { count: answer.notifiable })}</Text>
                </Group>
              )}
            </Stack>
          </Alert>
        ) : null}
        <Stack gap={4}>
          <Button type="submit" loading={isPending} leftSection={<IconFileUpload size={16} />} w="fit-content">
            {t('submit')}
          </Button>
          {isPending ? (
            <Text size="xs" c="dimmed">
              {t('pending')}
            </Text>
          ) : null}
        </Stack>
      </Stack>
    </form>
  );
}

/**
 * Props of the button and its window
 */
interface IResumeUploadFormProps {
  /**
   * Names of the profiles; a new name makes a new profile
   *
   * @var {readonly string[]}
   */
  readonly profiles: readonly string[];

  /**
   * The request came from a phone: the window takes the whole screen
   *
   * @var {boolean}
   */
  readonly phone: boolean;
}

/**
 * The button «Upload a resume» and its window with the form — the same window as «Add a source». The form posts the
 * file to a Server Action; its answer — the version, what the LLM read and how the vacancies matched — shows in the
 * window, and the table of versions behind it already holds the new one
 *
 * @param {IResumeUploadFormProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ResumeUploadForm({ profiles, phone }: Readonly<IResumeUploadFormProps>): React.JSX.Element {
  const t = useTranslations('resumes.upload');

  return (
    <FormModal labels={{ button: t('open'), title: t('title') }} icon={<IconFileUpload size={16} />} phone={phone}>
      {onBusyChange => <ResumeForm profiles={profiles} onBusyChange={onBusyChange} />}
    </FormModal>
  );
}
