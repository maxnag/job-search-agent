'use client';

import { Button, Group, Text } from '@mantine/core';
import { IconCheck, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { SourceCandidateDecisionEnum, SourceCandidateStatusEnum } from '@job-agent/shared';

import { decideCandidateAction } from '@/app/[locale]/sources/actions';

/**
 * Props of the buttons of a candidate
 */
interface ICandidateActionsProps {
  /**
   * Candidate id
   *
   * @var {number}
   */
  readonly sourceCandidateId: number;

  /**
   * Its status now
   *
   * @var {SourceCandidateStatusEnum}
   */
  readonly status: SourceCandidateStatusEnum;
}

/**
 * The buttons «Add» and «Ignore» of a candidate — the decision a button of its Telegram card makes. *Add* turns the board into a
 * source and queues its first scan; an ignored board can still be added; an added one has no buttons. While the
 * decision is on its way the pressed button spins; a failure is said under the buttons
 *
 * @param {ICandidateActionsProps} props
 *
 * @returns {React.JSX.Element | null}
 */
export function CandidateActions({ sourceCandidateId, status }: Readonly<ICandidateActionsProps>): React.JSX.Element | null {
  const t = useTranslations('sources.candidates');
  const [isPending, startTransition] = useTransition();
  const [pressed, setPressed] = useState<SourceCandidateDecisionEnum | null>(null);
  const [failed, setFailed] = useState(false);

  if (status === SourceCandidateStatusEnum.ADDED) {
    return null;
  }

  /**
   * Send the decision
   *
   * @param {SourceCandidateDecisionEnum} decision
   *
   * @returns {void}
   */
  function decide(decision: SourceCandidateDecisionEnum): void {
    setPressed(decision);
    setFailed(false);
    startTransition(async () => {
      setFailed(!(await decideCandidateAction(sourceCandidateId, decision)));
    });
  }

  return (
    <div>
      <Group gap={4} wrap="nowrap">
        <Button
          size="compact-xs"
          color="teal"
          variant="light"
          leftSection={<IconCheck size={14} />}
          loading={isPending && pressed === SourceCandidateDecisionEnum.ADD}
          disabled={isPending}
          onClick={() => decide(SourceCandidateDecisionEnum.ADD)}>
          {t('add')}
        </Button>
        {status === SourceCandidateStatusEnum.IGNORED ? null : (
          <Button
            size="compact-xs"
            color="gray"
            variant="light"
            leftSection={<IconX size={14} />}
            loading={isPending && pressed === SourceCandidateDecisionEnum.IGNORE}
            disabled={isPending}
            onClick={() => decide(SourceCandidateDecisionEnum.IGNORE)}>
            {t('ignore')}
          </Button>
        )}
      </Group>
      {failed ? (
        <Text size="xs" c="red">
          {t('failed')}
        </Text>
      ) : null}
    </div>
  );
}
