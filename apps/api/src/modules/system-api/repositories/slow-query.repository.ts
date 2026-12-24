import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DatabaseService } from '../../database/services/database.service.js';
import type { ISlowQueryRow } from '../interfaces/slow-query-row.interface.js';

/**
 * Longest text of a statement given away — a generated insert of many rows runs to hundreds of kilobytes
 *
 * @type {number}
 */
const QUERY_MAX_LENGTH = 4000;

/**
 * Statements shown: those that read and change rows — a migration or a setting runs once and says nothing of the speed
 *
 * @type {string}
 */
const SHOWN_STATEMENTS = String.raw`^\s*(select|insert|update|delete|with)\M`;

/**
 * Reads the statistics of the statements Postgres keeps in `pg_stat_statements`; the texts carry no values
 */
@Injectable()
export class SlowQueryRepository {
  /**
   * @param {DatabaseService} databaseService
   */
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * The statements of this database that take longer than the limit on average, the slowest first
   *
   * @param {number} limit
   * @param {number} minMeanMs
   *
   * @throws {Error} If the extension is not installed or not loaded
   *
   * @returns {Promise<ISlowQueryRow[]>}
   */
  async findSlowest(limit: number, minMeanMs: number): Promise<ISlowQueryRow[]> {
    const { rows } = await this.databaseService.db.execute<Record<keyof ISlowQueryRow, string | number>>(sql`
      select left(statement.query, ${QUERY_MAX_LENGTH}) as "query",
             statement.calls as "calls",
             statement.mean_exec_time as "meanMs",
             statement.max_exec_time as "maxMs",
             statement.total_exec_time as "totalMs"
      from pg_stat_statements as statement
      join pg_database as base on base.oid = statement.dbid
      where base.datname = current_database()
        and statement.query ~* ${SHOWN_STATEMENTS}
        and statement.mean_exec_time > ${minMeanMs}
      order by statement.mean_exec_time desc
      limit ${limit}
    `);

    return rows.map(row => ({
      query: String(row.query),
      calls: +row.calls,
      meanMs: +row.meanMs,
      maxMs: +row.maxMs,
      totalMs: +row.totalMs
    }));
  }

  /**
   * Since when the statistics are kept: the last reset, or the first start
   *
   * @throws {Error} If the extension is not installed or not loaded
   *
   * @returns {Promise<Date>}
   */
  async findStart(): Promise<Date> {
    const { rows } = await this.databaseService.db.execute<{ readonly since: string | Date }>(
      sql`select stats_reset as "since" from pg_stat_statements_info`
    );

    return new Date(rows[0]?.since ?? 0);
  }
}
