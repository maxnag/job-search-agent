import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { vacancies } from '@job-agent/db';

import { isLastActionSkipped, isNotLastActionSkipped } from './vacancy-last-action.helper.js';

describe('vacancy last action', () => {
  const dialect = new PgDialect();

  /**
   * The SQL of a condition on one line
   *
   * @param {Parameters<PgDialect['sqlToQuery']>[0]} condition
   *
   * @returns {{ sql: string; params: unknown[] }}
   */
  function rendered(condition: Parameters<PgDialect['sqlToQuery']>[0]): { sql: string; params: unknown[] } {
    const query = dialect.sqlToQuery(condition);

    return { sql: query.sql.replace(/\s+/g, ' '), params: query.params };
  }

  it('compares the latest choice of the vacancy of the outer query with skipped, false without a choice', () => {
    expect(rendered(isLastActionSkipped(vacancies.vacancy_id))).toEqual({
      sql:
        'coalesce(( select "vacancy_actions"."vacancy_action_kind" from "vacancy_actions" ' +
        'where "vacancy_actions"."vacancy_id" = "vacancies"."vacancy_id" ' +
        'order by "vacancy_actions"."vacancy_action_id" desc limit 1 ) = $1, false)',
      params: ['skipped']
    });
  });

  it('turns the same condition the other way', () => {
    const condition = rendered(isNotLastActionSkipped(vacancies.vacancy_id));

    expect(condition.sql).toBe(`not ${rendered(isLastActionSkipped(vacancies.vacancy_id)).sql}`);
    expect(condition.params).toEqual(['skipped']);
  });
});
