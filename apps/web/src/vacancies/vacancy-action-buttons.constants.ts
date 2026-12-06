import { IconSend, IconStar, IconX } from '@tabler/icons-react';

import { VacancyActionKindEnum } from '@job-agent/shared';

/**
 * The buttons of a choice in the order of the Telegram card, each with its icon and colour
 *
 * @type {readonly { kind: VacancyActionKindEnum, icon: typeof IconStar, color: string }[]}
 */
export const VACANCY_ACTION_BUTTONS: readonly { kind: VacancyActionKindEnum; icon: typeof IconStar; color: string }[] = [
  { kind: VacancyActionKindEnum.INTERESTED, icon: IconStar, color: 'blue' },
  { kind: VacancyActionKindEnum.SKIPPED, icon: IconX, color: 'gray' },
  { kind: VacancyActionKindEnum.APPLIED, icon: IconSend, color: 'teal' }
];

/**
 * Border of the latest choice — red, so it catches the eye in either theme
 *
 * @type {string}
 */
export const CHOSEN_BORDER = '2px solid var(--mantine-color-red-filled)';

/**
 * Border of a button that is not the latest choice — keeps its size the same
 *
 * @type {string}
 */
export const UNCHOSEN_BORDER = '2px solid transparent';
