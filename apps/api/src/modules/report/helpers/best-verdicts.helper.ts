import { and, eq, sql } from 'drizzle-orm';

import { type Database, resumes, vacancyMatches } from '@job-agent/db';
import { VacancyMatchVerdictEnum } from '@job-agent/shared';

/**
 * Per vacancy, whether it fits and whether it almost fits the current resume of some profile — the subquery the
 * counts of the companies and the sources join
 *
 * @param {Database} db
 *
 * @returns {object} subquery `best_verdicts` with `vacancyId`, `fit`, `almost`
 */
export function bestVerdicts(db: Database) {
  return db
    .select({
      vacancyId: vacancyMatches.vacancy_id,
      fit: sql<boolean>`bool_or(${vacancyMatches.vacancy_match_verdict} = ${VacancyMatchVerdictEnum.FIT})`.as('best_fit'),
      almost: sql<boolean>`bool_or(${vacancyMatches.vacancy_match_verdict} = ${VacancyMatchVerdictEnum.ALMOST})`.as('best_almost')
    })
    .from(vacancyMatches)
    .innerJoin(resumes, and(eq(resumes.resume_id, vacancyMatches.resume_id), sql`${resumes.resume_is_current}`))
    .groupBy(vacancyMatches.vacancy_id)
    .as('best_verdicts');
}
