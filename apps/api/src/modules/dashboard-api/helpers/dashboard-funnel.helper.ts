import { ApplicationStatusEnum, DashboardFunnelNodeEnum, type IDashboardFunnelLink, VacancyActionKindEnum } from '@job-agent/shared';

import type { IDashboardFunnelRow } from '../interfaces/dashboard-row.interface.js';

/**
 * Order of the nodes, for a stable order of the flows
 *
 * @type {readonly DashboardFunnelNodeEnum[]}
 */
const NODE_ORDER: readonly DashboardFunnelNodeEnum[] = Object.values(DashboardFunnelNodeEnum);

/**
 * Where the vacancies go after they are found: screened out by code, no verdict yet, not fitting, fitting
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum}
 */
function verdictNode(row: IDashboardFunnelRow): DashboardFunnelNodeEnum {
  if (row.screened) {
    return DashboardFunnelNodeEnum.SCREENED_OUT;
  }

  if (row.matched) {
    return DashboardFunnelNodeEnum.MATCHED;
  }

  return row.hasVerdict ? DashboardFunnelNodeEnum.NO_FIT : DashboardFunnelNodeEnum.NO_VERDICT;
}

/**
 * The owner's choice about a fitting vacancy with no application; one not skipped that closed meanwhile was missed
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum}
 */
function choiceNode({ lastAction, closed }: IDashboardFunnelRow): DashboardFunnelNodeEnum {
  if (lastAction === VacancyActionKindEnum.SKIPPED) {
    return DashboardFunnelNodeEnum.SKIPPED;
  }

  if (closed) {
    return DashboardFunnelNodeEnum.CLOSED;
  }

  if (lastAction === VacancyActionKindEnum.INTERESTED) {
    return DashboardFunnelNodeEnum.INTERESTED;
  }

  return DashboardFunnelNodeEnum.NO_CHOICE;
}

/**
 * How an application that went as far as it could ends: refused, withdrawn or still waiting
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum}
 */
function endNode(row: IDashboardFunnelRow): DashboardFunnelNodeEnum {
  if (row.rejected) {
    return DashboardFunnelNodeEnum.REJECTED;
  }

  return row.status === ApplicationStatusEnum.WITHDRAWN ? DashboardFunnelNodeEnum.WITHDRAWN : DashboardFunnelNodeEnum.WAITING;
}

/**
 * Where an application with no answer stands: withdrawn, only an automatic receipt, or nothing at all
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum}
 */
function silentNode(row: IDashboardFunnelRow): DashboardFunnelNodeEnum {
  if (row.status === ApplicationStatusEnum.WITHDRAWN) {
    return DashboardFunnelNodeEnum.WITHDRAWN;
  }

  return row.autoReplied ? DashboardFunnelNodeEnum.AUTO_REPLY : DashboardFunnelNodeEnum.NO_ANSWER;
}

/**
 * The steps of an application: answered or not, then an interview, then an offer. A later step counts the earlier
 * ones, even when their events were never written
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum[]}
 */
function applicationPath(row: IDashboardFunnelRow): DashboardFunnelNodeEnum[] {
  if (!row.answered) {
    return [silentNode(row)];
  }

  if (!row.interview) {
    return [DashboardFunnelNodeEnum.ANSWERED, endNode(row)];
  }

  return [DashboardFunnelNodeEnum.ANSWERED, DashboardFunnelNodeEnum.INTERVIEW, row.offer ? DashboardFunnelNodeEnum.OFFER : endNode(row)];
}

/**
 * The path of a group of vacancies from the node *found* to where they are now
 *
 * @param {IDashboardFunnelRow} row
 *
 * @returns {DashboardFunnelNodeEnum[]}
 */
function pathOf(row: IDashboardFunnelRow): DashboardFunnelNodeEnum[] {
  const verdict = verdictNode(row);

  if (row.status !== null) {
    return [DashboardFunnelNodeEnum.FOUND, verdict, DashboardFunnelNodeEnum.APPLIED, ...applicationPath(row)];
  }

  if (verdict === DashboardFunnelNodeEnum.MATCHED) {
    return [DashboardFunnelNodeEnum.FOUND, verdict, choiceNode(row)];
  }

  return [DashboardFunnelNodeEnum.FOUND, verdict];
}

/**
 * The flows of the funnel from the groups of vacancies: each pair of neighbour nodes of a path is a flow, the vacancies
 * of the same flow summed. An application of a vacancy that did not fit still flows into *applied* — from *no fit* or
 * no verdict*. No flow is empty
 *
 * @param {IDashboardFunnelRow[]} rows
 *
 * @returns {IDashboardFunnelLink[]}
 */
export function funnelLinks(rows: readonly IDashboardFunnelRow[]): IDashboardFunnelLink[] {
  const flows = new Map<string, IDashboardFunnelLink>();

  for (const row of rows) {
    const path = pathOf(row);

    for (let index = 1; index < path.length; index++) {
      const source = path[index - 1] as DashboardFunnelNodeEnum;
      const target = path[index] as DashboardFunnelNodeEnum;
      const key = `${source}>${target}`;

      flows.set(key, { source, target, value: (flows.get(key)?.value ?? 0) + row.count });
    }
  }

  return [...flows.values()]
    .filter(link => link.value > 0)
    .sort(
      (left, right) =>
        NODE_ORDER.indexOf(left.source) - NODE_ORDER.indexOf(right.source) ||
        NODE_ORDER.indexOf(left.target) - NODE_ORDER.indexOf(right.target)
    );
}
