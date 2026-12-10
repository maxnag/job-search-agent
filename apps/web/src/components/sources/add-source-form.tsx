'use client';

import { Alert, Button, Stack, Text, TextInput } from '@mantine/core';
import { IconCheck, IconPlus } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useEffect, useState } from 'react';

import { addSourceAction } from '@/app/[locale]/sources/actions';
import { ErrorReference } from '@/components/error-reference';
import { FormModal } from '@/components/form-modal';
import { SourceAddErrorEnum } from '@/sources/source-add-error.enum';
import type { ISourceAddState } from '@/sources/source-add-state.interface';
import { validateSourceForm } from '@/sources/source-form.validator';

/**
 * State of the form before the first send
 *
 * @type {ISourceAddState}
 */
const INITIAL: ISourceAddState = { answer: null, error: null };

/**
 * Errors shown under the field of the link
 *
 * @type {ReadonlySet<SourceAddErrorEnum>}
 */
const URL_ERRORS: ReadonlySet<SourceAddErrorEnum> = new Set([SourceAddErrorEnum.URL_REQUIRED, SourceAddErrorEnum.URL_INVALID]);

/**
 * Errors shown under the form
 *
 * @type {ReadonlySet<SourceAddErrorEnum>}
 */
const FORM_ERRORS: ReadonlySet<SourceAddErrorEnum> = new Set([
  SourceAddErrorEnum.BOARD_UNREADABLE,
  SourceAddErrorEnum.PAGE_UNREADABLE,
  SourceAddErrorEnum.FAILED
]);

/**
 * Props of the form
 */
interface ISourceFormProps {
  /**
   * Called when the form starts and stops sending
   *
   * @var {(busy: boolean) => void}
   */
  readonly onBusyChange: (busy: boolean) => void;
}

/**
 * The form inside the window. It is checked in the browser before it is sent and once more by the Server Action; an
 * error shows under its field, an answer of the API under the form. The form is sent by hand, not by `action`, so the
 * fields keep what the owner typed whatever the answer
 *
 * @param {ISourceFormProps} props
 *
 * @returns {React.JSX.Element}
 */
function SourceForm({ onBusyChange }: Readonly<ISourceFormProps>): React.JSX.Element {
  const t = useTranslations('sources.add');
  const tEnums = useTranslations('enums');
  const [{ answer, error: sent, requestId }, action, isPending] = useActionState(addSourceAction, INITIAL);
  const [checked, setChecked] = useState<SourceAddErrorEnum | null>(null);
  const error = checked ?? sent;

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
    const fields = validateSourceForm(form.get('url'), form.get('name'));

    setChecked(typeof fields === 'string' ? fields : null);

    if (typeof fields !== 'string') {
      startTransition(() => action(form));
    }
  }

  return (
    <form noValidate onSubmit={submit}>
      <Stack gap="sm">
        <TextInput
          name="url"
          type="url"
          label={t('url')}
          placeholder="https://careers.example.com/jobs"
          withAsterisk
          data-autofocus
          error={error && URL_ERRORS.has(error) ? t(`errors.${error}`) : undefined}
          onChange={() => setChecked(null)}
        />
        <TextInput
          name="name"
          label={t('name')}
          description={t('nameHint')}
          error={error === SourceAddErrorEnum.NAME_TOO_LONG ? t(`errors.${error}`) : undefined}
          onChange={() => setChecked(null)}
        />
        <Text size="xs" c="dimmed">
          {t('atsHint')}
        </Text>
        {error && FORM_ERRORS.has(error) ? (
          <Alert color="red" variant="light">
            {t(`errors.${error}`)}
            <ErrorReference requestId={requestId} />
          </Alert>
        ) : null}
        {answer && !error ? (
          <Alert color={answer.created ? 'teal' : 'gray'} variant="light" icon={answer.created ? <IconCheck size={16} /> : undefined}>
            <Stack gap={2}>
              <Text size="sm">
                {answer.created
                  ? t('added', { name: answer.source.name, mode: tEnums(`fetchMode.${answer.source.fetchMode}`) })
                  : t('exists', { name: answer.source.name })}
              </Text>
              {answer.positions === null ? null : (
                <Text size="sm">{t('board', { positions: answer.positions, passing: answer.passing ?? 0 })}</Text>
              )}
              {answer.entries === null ? null : <Text size="sm">{t('feed', { entries: answer.entries })}</Text>}
              {answer.scanQueued ? <Text size="sm">{t('scanQueued')}</Text> : null}
              {answer.similar.length === 0 ? null : (
                <Text size="sm" c="orange">
                  {t('similar', { sources: answer.similar.map(source => `#${source.sourceId} ${source.name}`).join(', ') })}
                </Text>
              )}
              {answer.looksLikePosting ? (
                <Text size="sm" c="orange">
                  {t('looksLikePosting')}
                </Text>
              ) : null}
            </Stack>
          </Alert>
        ) : null}
        <Button type="submit" loading={isPending} leftSection={<IconPlus size={16} />}>
          {t('submit')}
        </Button>
      </Stack>
    </form>
  );
}

/**
 * Props of the button and its window
 */
interface IAddSourceFormProps {
  /**
   * The request came from a phone: the window takes the whole screen
   *
   * @var {boolean}
   */
  readonly phone: boolean;
}

/**
 * The button «Add a source» and its window: a link to a career page and, if wanted, the name of the company.
 * The form posts to a Server Action; its answer — added, already a source, or why not — shows in the window, and the
 * table behind it already holds the new source
 *
 * @param {IAddSourceFormProps} props
 *
 * @returns {React.JSX.Element}
 */
export function AddSourceForm({ phone }: Readonly<IAddSourceFormProps>): React.JSX.Element {
  const t = useTranslations('sources.add');

  return (
    <FormModal labels={{ button: t('open'), title: t('title') }} icon={<IconPlus size={16} />} phone={phone}>
      {onBusyChange => <SourceForm onBusyChange={onBusyChange} />}
    </FormModal>
  );
}
