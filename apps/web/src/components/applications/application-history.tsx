'use client';

import { Alert, Badge, Button, Card, Group, Select, Stack, Text, Textarea, Timeline, Title } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconCalendar, IconMail, IconPlus } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { startTransition, useActionState, useOptimistic, useState } from 'react';

import { ApplicationEventSourceEnum, ApplicationStatusEnum } from '@job-agent/shared';

import { addEventAction } from '@/app/[locale]/applications/actions';
import { ApplicationEventErrorEnum } from '@/applications/application-event-error.enum';
import { APPLICATION_NOTE_MAX_LENGTH, localToday, validateApplicationEventForm } from '@/applications/application-event-form.validator';
import type { IApplicationEventState } from '@/applications/application-event-state.interface';
import { dayStart } from '@/applications/days-since.helper';
import { ErrorReference } from '@/components/error-reference';
import type { ApplicationCardType } from '@/server/schemas/application-card.schema';

import { APPLICATION_STATUS_COLORS, ApplicationStatusBadge } from './application-status-badge';
import { MailReplyUnbindButton } from './mail-reply-unbind-button';

/**
 * Colour of the event of a closed vacancy — not a status of the application
 *
 * @type {string}
 */
const CLOSED_COLOR = 'gray';

/**
 * An event of the history, as the timeline shows it; a pending one is not stored yet
 */
type HistoryEventType = ApplicationCardType['events'][number] & { readonly pending?: boolean };

/**
 * Props of the history of an application
 */
interface IApplicationHistoryProps {
  /**
   * Application id
   *
   * @var {number}
   */
  readonly applicationId: number;

  /**
   * The history, oldest first
   *
   * @var {ApplicationCardType['events']}
   */
  readonly events: ApplicationCardType['events'];
}

/**
 * The events in the order the API keeps them: by day, then by the order of writing
 *
 * @param {readonly HistoryEventType[]} events
 *
 * @returns {HistoryEventType[]}
 */
function byDay(events: readonly HistoryEventType[]): HistoryEventType[] {
  return [...events].sort((left, right) => left.at.localeCompare(right.at));
}

/**
 * The history of an application as a timeline — a status read from a reply in the mailbox is marked so and can be
 * untied —, and the form
 * of a new status: a status, its day — today by default,
 * never after today — and a note. A new status shows in the timeline at once (optimistic) while the Server Action
 * stores it, and goes away with a note under the form if the API fails
 *
 * @param {IApplicationHistoryProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplicationHistory({ applicationId, events }: Readonly<IApplicationHistoryProps>): React.JSX.Element {
  const t = useTranslations('applications.history');
  const tStatus = useTranslations('enums.applicationStatus');
  const format = useFormatter();
  const [status, setStatus] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(localToday());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<IApplicationEventState['errors']>({});
  const [optimistic, addOptimistic] = useOptimistic<readonly HistoryEventType[], HistoryEventType>(events, (current, added) => [
    ...current,
    added
  ]);
  const [state, formAction, isPending] = useActionState(
    async (previous: IApplicationEventState, form: FormData): Promise<IApplicationEventState> => {
      const day = form.get('at');
      const text = form.get('note');

      addOptimistic({
        applicationEventId: -1,
        status: form.get('status') as ApplicationStatusEnum,
        at: typeof day === 'string' ? day : '',
        note: typeof text === 'string' && text ? text : null,
        source: ApplicationEventSourceEnum.WEB,
        jobMailMessageId: null,
        pending: true
      });

      const next = await addEventAction(previous, form);

      if (next.saved > previous.saved) {
        setStatus(null);
        setNote('');
      }

      return next;
    },
    { errors: {}, saved: 0 }
  );
  const shown = { ...errors, ...state.errors };

  /**
   * Check the form as the Server Action will, then send it by hand — the fields keep their values
   *
   * @param {React.SubmitEvent<HTMLFormElement>} event
   *
   * @returns {void}
   */
  const submit = (event: React.SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const checked = validateApplicationEventForm({ status, at, note }, localToday());

    if (!checked.ok) {
      setErrors(checked.errors);

      return;
    }

    setErrors({});

    const form = new FormData();

    form.set('application_id', String(applicationId));
    form.set('status', checked.fields.status);
    form.set('at', checked.fields.at);
    form.set('note', checked.fields.note ?? '');
    startTransition(() => formAction(form));
  };

  /**
   * The text of an error of the form
   *
   * @param {ApplicationEventErrorEnum | undefined} error
   *
   * @returns {string | undefined}
   */
  const message = (error: ApplicationEventErrorEnum | undefined): string | undefined =>
    error === undefined ? undefined : t(`errors.${error}`, { max: APPLICATION_NOTE_MAX_LENGTH });

  return (
    <Card withBorder padding="md">
      <Stack gap="md">
        <Title order={4}>{t('title')}</Title>
        <Timeline active={optimistic.length - 1} bulletSize={14} lineWidth={2}>
          {byDay(optimistic).map((item, index) => (
            <Timeline.Item
              key={item.pending ? `pending-${index}` : item.applicationEventId}
              color={item.source === ApplicationEventSourceEnum.VACANCY_CLOSED ? CLOSED_COLOR : APPLICATION_STATUS_COLORS[item.status]}
              title={
                <Group gap="xs">
                  {item.source === ApplicationEventSourceEnum.VACANCY_CLOSED ? (
                    <Badge color={CLOSED_COLOR} variant="light">
                      {t('vacancyClosed')}
                    </Badge>
                  ) : (
                    <ApplicationStatusBadge status={item.status} />
                  )}
                  <Text size="sm" c="dimmed">
                    {format.dateTime(dayStart(item.at), 'date')}
                  </Text>
                  {item.source === ApplicationEventSourceEnum.MAIL ? (
                    <Group gap={4} c="dimmed">
                      <IconMail size={14} />
                      <Text size="xs">{t('fromMail')}</Text>
                    </Group>
                  ) : null}
                  {item.source === ApplicationEventSourceEnum.MAIL && item.jobMailMessageId !== null && !item.pending ? (
                    <MailReplyUnbindButton jobMailMessageId={item.jobMailMessageId} />
                  ) : null}
                  {item.pending ? (
                    <Text size="xs" c="dimmed" fs="italic">
                      {t('saving')}
                    </Text>
                  ) : null}
                </Group>
              }>
              {item.note ? (
                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                  {item.note}
                </Text>
              ) : null}
            </Timeline.Item>
          ))}
        </Timeline>

        <form noValidate onSubmit={submit}>
          <Stack gap="sm">
            <Text fw={500}>{t('add')}</Text>
            <Group gap="sm" align="flex-start" grow preventGrowOverflow={false}>
              <Select
                label={t('status')}
                data={Object.values(ApplicationStatusEnum).map(value => ({ value, label: tStatus(value) }))}
                value={status}
                onChange={setStatus}
                error={message(shown.status)}
                miw={180}
              />
              <DatePickerInput
                label={t('day')}
                value={at}
                onChange={setAt}
                maxDate={localToday()}
                valueFormat="D MMMM YYYY"
                leftSection={<IconCalendar size={16} />}
                error={message(shown.at)}
                miw={180}
              />
            </Group>
            <Textarea
              label={t('note')}
              placeholder={t('notePlaceholder')}
              value={note}
              onChange={event => setNote(event.currentTarget.value)}
              autosize
              minRows={2}
              maxRows={8}
              error={message(shown.note)}
            />
            {shown.form && !isPending ? (
              <Alert color="red" variant="light" p="xs">
                {message(shown.form)}
                <ErrorReference requestId={state.requestId} />
              </Alert>
            ) : null}
            <Button type="submit" leftSection={<IconPlus size={16} />} loading={isPending} w="fit-content">
              {t('save')}
            </Button>
          </Stack>
        </form>
      </Stack>
    </Card>
  );
}
