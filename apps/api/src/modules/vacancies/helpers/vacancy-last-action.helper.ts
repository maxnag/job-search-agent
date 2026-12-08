import { type AnyColumn, type SQL, not, sql } from 'drizzle-orm';

import { vacancyActions } from '@job-agent/db';
import { VacancyActionKindEnum } from '@job-agent/shared';

/**
 * Whether the latest choice of the owner about the vacancy is *Skip*, from any channel; false for a vacancy without
 * a choice
 *
 * @param {AnyColumn | SQL} vacancyId The id column of the outer query, or a value
 *
 * @returns {SQL<boolean>}
 */
export function isLastActionSkipped(vacancyId: AnyColumn | SQL): SQL<boolean> {
  return sql<boolean>`coalesce((
    select ${vacancyActions.vacancy_action_kind} from ${vacancyActions}
    where ${vacancyActions.vacancy_id} = ${vacancyId}
    order by ${vacancyActions.vacancy_action_id} desc
    limit 1
  ) = ${VacancyActionKindEnum.SKIPPED}, false)`;
}

/**
 * The owner did not skip the vacancy last — the bot may still tell them about it
 *
 * @param {AnyColumn | SQL} vacancyId The id column of the outer query, or a value
 *
 * @returns {SQL}
 */
export function isNotLastActionSkipped(vacancyId: AnyColumn | SQL): SQL {
  return not(isLastActionSkipped(vacancyId));
}
