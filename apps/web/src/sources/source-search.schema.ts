import { z } from 'zod';

import { SourceCandidateStatusEnum, SourceFetchModeEnum, SourceStatusEnum } from '@job-agent/shared';

import { SourceTabEnum } from './source-tab.enum';

/**
 * The tab and the filters of the section sources as the address carries them; a wrong value is no filter. Only the
 * switched-on sources and the proposed candidates unless the address says otherwise — `active=`, `candidateStatus=`
 * for any
 */
export const sourceSearchSchema = z.object({
  tab: z.enum(SourceTabEnum).default(SourceTabEnum.SOURCES).catch(SourceTabEnum.SOURCES),
  status: z.enum(SourceStatusEnum).optional().catch(undefined),
  fetchMode: z.enum(SourceFetchModeEnum).optional().catch(undefined),
  active: z
    .enum(['true', 'false', ''])
    .optional()
    .transform(value => {
      if (value === undefined) {
        return true;
      }

      return value === '' ? undefined : value === 'true';
    })
    .catch(true),
  candidateStatus: z
    .union([z.enum(SourceCandidateStatusEnum), z.literal('')])
    .optional()
    .transform(value => (value === undefined ? SourceCandidateStatusEnum.PROPOSED : value || undefined))
    .catch(SourceCandidateStatusEnum.PROPOSED)
});

/**
 * The tab and the filters of the section sources
 */
export type SourceSearchType = z.output<typeof sourceSearchSchema>;
