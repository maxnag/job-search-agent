'use client';

import { ActionIcon, Alert, Anchor, Button, Card, CopyButton, Group, SegmentedControl, Stack, Text, Title, Tooltip } from '@mantine/core';
import { IconCheck, IconCopy, IconExternalLink, IconFileTypePdf, IconForms } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useState } from 'react';

import type { ApplyFormFieldEnum } from '@job-agent/shared';

import { fillApplyFormAction } from '@/app/[locale]/vacancies/actions';
import { ErrorReference } from '@/components/error-reference';
import type { ResumeContactsType } from '@/server/schemas/resume-contacts.schema';
import type { VacancyCardType } from '@/server/schemas/vacancy-card.schema';
import type { IApplyFormState } from '@/vacancies/apply-form-state.interface';

import { AnchorLink } from '../anchor-link';
import { ApplicationStatusBadge } from '../applications/application-status-badge';

/**
 * How long a copy button says "copied", in milliseconds
 *
 * @type {number}
 */
const COPIED_TIMEOUT_MS = 1500;

/**
 * The panel before the form was asked to be filled in
 *
 * @type {IApplyFormState}
 */
const INITIAL_FILL: IApplyFormState = { answer: null, error: null };

/**
 * Props of the panel to apply with
 */
interface IApplyPanelProps {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * The page is open on a phone — the form opens on the screen of the machine of the API, so there is no button
   *
   * @var {boolean}
   */
  readonly phone: boolean;

  /**
   * Where to apply and the profiles that fit
   *
   * @var {VacancyCardType['apply']}
   */
  readonly apply: VacancyCardType['apply'];

  /**
   * The application of the vacancy, if one is open
   *
   * @var {VacancyCardType['application']}
   */
  readonly application: VacancyCardType['application'];
}

/**
 * Props of one contact
 */
interface IContactRowProps {
  /**
   * What the contact is
   *
   * @var {string}
   */
  readonly label: string;

  /**
   * The contact
   *
   * @var {string}
   */
  readonly value: string;
}

/**
 * Props of the contacts of a resume version
 */
interface IContactListProps {
  /**
   * The contacts
   *
   * @var {ResumeContactsType}
   */
  readonly contacts: ResumeContactsType;
}

/**
 * Props of the button that fills in the form
 */
interface IFillFormButtonProps {
  /**
   * Vacancy id
   *
   * @var {number}
   */
  readonly vacancyId: number;

  /**
   * Profile whose resume fills the form
   *
   * @var {number}
   */
  readonly profileId: number;

  /**
   * The resume version has contacts to fill the form with
   *
   * @var {boolean}
   */
  readonly hasContacts: boolean;
}

/**
 * The button that asks the API to open the application form in the browser of its machine and fill it in from the
 * resume of the profile, and what came of it: the fields filled and not found, or why it failed. The form is sent by
 * the owner
 *
 * @param {IFillFormButtonProps} props
 *
 * @returns {React.JSX.Element}
 */
function FillFormButton({ vacancyId, profileId, hasContacts }: Readonly<IFillFormButtonProps>): React.JSX.Element {
  const t = useTranslations('vacancies.apply.fill');
  const [{ answer, error, requestId }, action, isPending] = useActionState(fillApplyFormAction, INITIAL_FILL);
  const fields = (list: readonly ApplyFormFieldEnum[]): string => list.map(field => t(`fields.${field}`)).join(', ');

  const fill = (): void => {
    const form = new FormData();

    form.set('vacancy_id', String(vacancyId));
    form.set('profile_id', String(profileId));
    startTransition(() => action(form));
  };

  return (
    <Stack gap="xs">
      <Tooltip label={t('noContacts')} disabled={hasContacts} withArrow>
        <Button
          variant="filled"
          w="fit-content"
          leftSection={<IconForms size={16} />}
          onClick={fill}
          loading={isPending}
          disabled={!hasContacts}>
          {t('button')}
        </Button>
      </Tooltip>
      {isPending ? (
        <Text size="sm" c="dimmed">
          {t('pending')}
        </Text>
      ) : null}
      {!isPending && answer ? (
        <Alert color={answer.missing.length > 0 ? 'yellow' : 'teal'} title={t('done')}>
          <Stack gap={4}>
            {answer.filled.length > 0 ? <Text size="sm">{t('filled', { fields: fields(answer.filled) })}</Text> : null}
            {answer.missing.length > 0 ? <Text size="sm">{t('missing', { fields: fields(answer.missing) })}</Text> : null}
            <Text size="sm">{t('hint')}</Text>
          </Stack>
        </Alert>
      ) : null}
      {!isPending && error ? (
        <Alert color="red" title={t('failed')}>
          <Text size="sm">{t(`errors.${error}`)}</Text>
          <ErrorReference requestId={requestId} />
        </Alert>
      ) : null}
    </Stack>
  );
}

/**
 * One contact with a button that copies it
 *
 * @param {IContactRowProps} props
 *
 * @returns {React.JSX.Element}
 */
function ContactRow({ label, value }: Readonly<IContactRowProps>): React.JSX.Element {
  const t = useTranslations('vacancies.apply');

  return (
    <Group gap="xs" wrap="nowrap">
      <Text size="sm" c="dimmed" w={90} style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
        {value}
      </Text>
      <CopyButton value={value} timeout={COPIED_TIMEOUT_MS}>
        {({ copied, copy }) => (
          <Tooltip label={copied ? t('copied') : t('copy')} withArrow position="right">
            <ActionIcon color={copied ? 'teal' : 'gray'} variant="subtle" onClick={copy} aria-label={t('copy')}>
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
    </Group>
  );
}

/**
 * The contacts of one resume version, each with a copy button
 *
 * @param {IContactListProps} props
 *
 * @returns {React.JSX.Element}
 */
function ContactList({ contacts }: Readonly<IContactListProps>): React.JSX.Element {
  const t = useTranslations('vacancies.apply');
  const rows = [
    { label: t('name'), value: contacts.name },
    { label: t('email'), value: contacts.email },
    { label: t('phone'), value: contacts.phone },
    { label: t('city'), value: contacts.city },
    { label: 'LinkedIn', value: contacts.linkedin },
    { label: 'GitHub', value: contacts.github },
    ...contacts.links.map(link => ({ label: t('link'), value: link }))
  ].filter((row): row is { label: string; value: string } => Boolean(row.value));

  return (
    <Stack gap={4}>
      {rows.map(row => (
        <ContactRow key={`${row.label}:${row.value}`} label={row.label} value={row.value} />
      ))}
    </Stack>
  );
}

/**
 * What the owner needs to apply: the page to apply on, the contacts of the resume of a fitting profile to copy into its
 * form, the PDF of that resume; for a form of Greenhouse, Lever or Comeet — a button that fills it in in the browser of
 * the machine of the API (not on a phone); with an application open — its status and a link to it. The application is
 * sent by the owner — the panel only prepares. A client component: copying is a browser API (Clipboard)
 *
 * @param {IApplyPanelProps} props
 *
 * @returns {React.JSX.Element}
 */
export function ApplyPanel({ vacancyId, phone, apply, application }: Readonly<IApplyPanelProps>): React.JSX.Element {
  const t = useTranslations('vacancies.apply');
  const [profileId, setProfileId] = useState(apply.profiles[0] ? String(apply.profiles[0].profileId) : '');
  const profile = apply.profiles.find(item => String(item.profileId) === profileId) ?? apply.profiles[0];

  return (
    <Card withBorder padding="md">
      <Stack gap="sm">
        <Group justify="space-between" gap="xs">
          <Title order={4}>{t('title')}</Title>
          {application ? (
            <Group gap="xs">
              <ApplicationStatusBadge status={application.status} />
              <AnchorLink href={`/applications/${application.applicationId}`} size="sm">
                {t('openApplication')}
              </AnchorLink>
            </Group>
          ) : null}
        </Group>
        <Button
          component="a"
          href={apply.url}
          target="_blank"
          rel="noopener noreferrer"
          variant="light"
          w="fit-content"
          rightSection={<IconExternalLink size={16} />}>
          {t('open')}
        </Button>
        {apply.profiles.length > 1 ? (
          <SegmentedControl
            value={profileId}
            onChange={setProfileId}
            data={apply.profiles.map(item => ({ value: String(item.profileId), label: item.profile }))}
            w="fit-content"
          />
        ) : null}
        {profile && apply.autofill && !phone ? (
          <FillFormButton
            key={profile.profileId}
            vacancyId={vacancyId}
            profileId={profile.profileId}
            hasContacts={profile.contacts !== null}
          />
        ) : null}
        {profile ? (
          <>
            {profile.contacts ? (
              <ContactList contacts={profile.contacts} />
            ) : (
              <Text size="sm" c="dimmed">
                {t('noContacts')}
              </Text>
            )}
            <Anchor href={`/api/resume-files/${profile.resumeId}`} target="_blank" rel="noopener noreferrer" size="sm">
              <Group gap={4} component="span">
                <IconFileTypePdf size={16} /> {profile.fileName}
              </Group>
            </Anchor>
          </>
        ) : (
          <Text size="sm" c="dimmed">
            {t('noProfile')}
          </Text>
        )}
      </Stack>
    </Card>
  );
}
