import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { NO_COUNTRY } from '@job-agent/shared';

import { countryCondition } from './country-condition.helper.js';

describe('countryCondition', () => {
  const dialect = new PgDialect();

  it.each([
    ['no filter', undefined],
    ['an empty filter', []]
  ])('leaves every country for %s', (_case, countries) => {
    expect(countryCondition(countries)).toBeUndefined();
  });

  it('takes the countries of the filter, in upper case', () => {
    expect(dialect.sqlToQuery(countryCondition(['il', 'UA'])!)).toMatchObject({
      sql: '"vacancies"."vacancy_country" in ($1, $2)',
      params: ['IL', 'UA']
    });
  });

  it('takes the vacancies with no country for NO_COUNTRY alone', () => {
    expect(dialect.sqlToQuery(countryCondition([NO_COUNTRY])!)).toMatchObject({
      sql: '"vacancies"."vacancy_country" is null',
      params: []
    });
  });

  it('takes the countries of the filter and the vacancies with no country together', () => {
    expect(dialect.sqlToQuery(countryCondition([NO_COUNTRY, 'IL'])!)).toMatchObject({
      sql: '("vacancies"."vacancy_country" in ($1) or "vacancies"."vacancy_country" is null)',
      params: ['IL']
    });
  });
});
