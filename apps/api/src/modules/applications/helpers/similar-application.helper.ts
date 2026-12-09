import type { ISimilarApplication } from '@job-agent/shared';

import type { ISimilarApplicationRow } from '../interfaces/similar-application.interface.js';

/**
 * A similar application as the web and the MCP server read it
 *
 * @param {ISimilarApplicationRow} row
 *
 * @returns {ISimilarApplication}
 */
export function toSimilarApplication(row: ISimilarApplicationRow): ISimilarApplication {
  return {
    application_id: row.applicationId,
    vacancy_id: row.vacancyId,
    title: row.title,
    company: row.company,
    url: row.url,
    applied_at: row.appliedAt.toISOString(),
    status: row.status
  };
}
