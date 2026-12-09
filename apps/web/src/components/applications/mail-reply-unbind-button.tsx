'use client';

import { Button, Group, Text, Tooltip } from '@mantine/core';
import { IconUnlink } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState } from 'react';

import { decideMailReplyAction } from '@/app/[locale]/applications/actions';
import { MailReplyDecisionEnum } from '@/applications/mail-reply-decision.enum';
import type { IMailReplyState } from '@/applications/mail-reply-state.interface';
import { ErrorReference } from '@/components/error-reference';

/**
 * Props of the button that unties a reply
 */
interface IMailReplyUnbindButtonProps {
  /**
   * The e-mail the status was read from
   *
   * @var {number}
   */
  readonly jobMailMessageId: number;
}

/**
 * Button beside a status read from a reply: the reply is not about this application — its status leaves the history
 * and the reply goes back to the unmatched mail
 *
 * @param {IMailReplyUnbindButtonProps} props
 *
 * @returns {React.JSX.Element}
 */
export function MailReplyUnbindButton({ jobMailMessageId }: Readonly<IMailReplyUnbindButtonProps>): React.JSX.Element {
  const t = useTranslations('applications.history');
  const [state, formAction, isPending] = useActionState(decideMailReplyAction, {} satisfies IMailReplyState);

  /**
   * Send the decision
   *
   * @returns {void}
   */
  const unbind = (): void => {
    const form = new FormData();

    form.set('job_mail_message_id', String(jobMailMessageId));
    form.set('decision', MailReplyDecisionEnum.UNBIND);
    startTransition(() => formAction(form));
  };

  return (
    <Group gap={4}>
      <Tooltip label={t('unbindHint')} withinPortal>
        <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconUnlink size={12} />} loading={isPending} onClick={unbind}>
          {t('unbind')}
        </Button>
      </Tooltip>
      {state.error && !isPending ? (
        <Text size="xs" c="red" component="span">
          {t('unbindFailed')}
          <ErrorReference requestId={state.requestId} />
        </Text>
      ) : null}
    </Group>
  );
}
