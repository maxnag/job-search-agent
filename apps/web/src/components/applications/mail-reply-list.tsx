'use client';

import { Alert, Anchor, Badge, Button, Card, Group, NumberInput, Stack, Text } from '@mantine/core';
import { IconExternalLink, IconLink, IconMailOff } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { startTransition, useActionState, useState } from 'react';

import { decideMailReplyAction } from '@/app/[locale]/applications/actions';
import { MailReplyDecisionEnum } from '@/applications/mail-reply-decision.enum';
import type { MailReplyErrorEnum } from '@/applications/mail-reply-error.enum';
import { validateMailReplyForm } from '@/applications/mail-reply-form.validator';
import type { IMailReplyState } from '@/applications/mail-reply-state.interface';
import { ErrorReference } from '@/components/error-reference';
import type { MailReplyListType } from '@/server/schemas/mail-reply-list.schema';

/**
 * Search of Gmail that finds an e-mail by its `Message-ID`
 *
 * @type {string}
 */
const GMAIL_MESSAGE_SEARCH = 'https://mail.google.com/mail/#search/rfc822msgid:';

/**
 * A reply of the list
 */
type MailReplyType = MailReplyListType['mailReplies'][number];

/**
 * Props of the list of the replies tied to no application
 */
interface IMailReplyListProps {
  /**
   * The replies, the latest first
   *
   * @var {MailReplyListType['mailReplies']}
   */
  readonly replies: MailReplyListType['mailReplies'];
}

/**
 * Props of one reply
 */
interface IMailReplyCardProps {
  /**
   * The reply
   *
   * @var {MailReplyType}
   */
  readonly reply: MailReplyType;
}

/**
 * One reply with what the LLM read from it and the decisions of the owner: tie it to an application that fits by one
 * press, or to the application of any vacancy by its ID, or set it aside. One decision at a time — every button waits
 * while one is sent
 *
 * @param {IMailReplyCardProps} props
 *
 * @returns {React.JSX.Element}
 */
function MailReplyCard({ reply }: Readonly<IMailReplyCardProps>): React.JSX.Element {
  const t = useTranslations('applications.mailReplies');
  const tKind = useTranslations('enums.mailReplyKind');
  const format = useFormatter();
  const [vacancyId, setVacancyId] = useState<string | number>('');
  const [checkError, setCheckError] = useState<MailReplyErrorEnum | undefined>(undefined);
  const [state, formAction, isPending] = useActionState(decideMailReplyAction, {} satisfies IMailReplyState);
  const error = checkError ?? (isPending ? undefined : state.error);

  /**
   * Check a decision as the Server Action will, then send it
   *
   * @param {MailReplyDecisionEnum} decision
   * @param {string | number} [vacancy]
   *
   * @returns {void}
   */
  const decide = (decision: MailReplyDecisionEnum, vacancy?: string | number): void => {
    const checked = validateMailReplyForm({ job_mail_message_id: reply.jobMailMessageId, decision, vacancy_id: vacancy });

    if (!checked.ok) {
      setCheckError(checked.error);

      return;
    }

    setCheckError(undefined);

    const form = new FormData();

    form.set('job_mail_message_id', String(reply.jobMailMessageId));
    form.set('decision', decision);

    if (vacancy !== undefined) {
      form.set('vacancy_id', String(vacancy));
    }

    startTransition(() => formAction(form));
  };

  return (
    <Card withBorder padding="md">
      <Stack gap="xs">
        <Group gap="xs" justify="space-between" wrap="nowrap" align="flex-start">
          <Stack gap={2}>
            <Group gap="xs">
              <Badge variant="light">{tKind(reply.kind)}</Badge>
              <Text fw={600}>{reply.company ?? t('unknownCompany')}</Text>
            </Group>
            <Text size="sm" c={reply.position ? undefined : 'dimmed'}>
              {reply.position ?? t('noPosition')}
            </Text>
          </Stack>
          {reply.messageId ? (
            <Anchor
              href={`${GMAIL_MESSAGE_SEARCH}${encodeURIComponent(reply.messageId)}`}
              target="_blank"
              rel="noopener noreferrer"
              size="sm">
              <Group gap={4} wrap="nowrap">
                <IconExternalLink size={14} />
                {t('openMail')}
              </Group>
            </Anchor>
          ) : null}
        </Group>
        {reply.summary ? <Text size="sm">{reply.summary}</Text> : null}
        <Text size="xs" c="dimmed">
          {t('received', { date: format.dateTime(new Date(reply.receivedAt), 'date'), domain: reply.senderDomain })}
          {reply.eventDate ? ` · ${t('eventDate', { day: reply.eventDate })}` : ''}
        </Text>

        {reply.fitting.length > 0 ? (
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              {t('fitting')}
            </Text>
            <Group gap="xs">
              {reply.fitting.map(fitting => (
                <Button
                  key={fitting.applicationId}
                  size="xs"
                  variant="light"
                  leftSection={<IconLink size={14} />}
                  disabled={isPending}
                  onClick={() => decide(MailReplyDecisionEnum.BIND, fitting.vacancyId)}>
                  {`#${fitting.vacancyId} · ${fitting.title} · ${fitting.company}`}
                </Button>
              ))}
            </Group>
          </Stack>
        ) : (
          <Text size="sm" c="dimmed">
            {t('noFitting')}
          </Text>
        )}

        <Group gap="xs" align="flex-end">
          <NumberInput
            label={t('vacancyId')}
            value={vacancyId}
            onChange={setVacancyId}
            min={1}
            allowDecimal={false}
            allowNegative={false}
            hideControls
            w={140}
            size="xs"
          />
          <Button
            size="xs"
            leftSection={<IconLink size={14} />}
            loading={isPending}
            onClick={() => decide(MailReplyDecisionEnum.BIND, vacancyId)}>
            {t('bind')}
          </Button>
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            leftSection={<IconMailOff size={14} />}
            disabled={isPending}
            onClick={() => decide(MailReplyDecisionEnum.DISMISS)}>
            {t('dismiss')}
          </Button>
        </Group>

        {error ? (
          <Alert color="red" variant="light" p="xs">
            {t(`errors.${error}`)}
            <ErrorReference requestId={checkError ? undefined : state.requestId} />
          </Alert>
        ) : null}
      </Stack>
    </Card>
  );
}

/**
 * The replies about applications the agent could not tie to one application, each with the decisions of the owner
 *
 * @param {IMailReplyListProps} props
 *
 * @returns {React.JSX.Element}
 */
export function MailReplyList({ replies }: Readonly<IMailReplyListProps>): React.JSX.Element {
  const t = useTranslations('applications.mailReplies');

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        {t('hint')}
      </Text>
      {replies.length === 0 ? (
        <Text c="dimmed">{t('empty')}</Text>
      ) : (
        replies.map(reply => <MailReplyCard key={reply.jobMailMessageId} reply={reply} />)
      )}
    </Stack>
  );
}
