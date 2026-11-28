import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { companyKey } from './company-key.helper.js';

describe('companyKey', () => {
  const dialect = new PgDialect();

  it('takes the part of the dedup key before the separator', () => {
    expect(dialect.sqlToQuery(companyKey()).sql).toBe(`split_part("vacancies"."vacancy_dedup_key", '|', 1)`);
  });

  it('writes the separator as a literal, so every use of the key is one expression a query can group by', () => {
    const first = dialect.sqlToQuery(companyKey());
    const second = dialect.sqlToQuery(companyKey());

    expect(first.params).toEqual([]);
    expect(first.sql).toBe(second.sql);
  });
});
