import type { SourceFetchModeEnum } from '@job-agent/shared';

import type { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';

/**
 * A page the crawler was asked for
 */
export interface IPageFetchRecord {
  /**
   * How the page was loaded
   *
   * @var {SourceFetchModeEnum}
   */
  readonly mode: SourceFetchModeEnum;

  /**
   * Whether the page was not served
   *
   * @var {boolean}
   */
  readonly failed: boolean;

  /**
   * Why it was not served, when the reason has a code
   *
   * @var {CrawlErrorCodeEnum | undefined}
   */
  readonly errorCode?: CrawlErrorCodeEnum;

  /**
   * Duration of the request; undefined when none was made
   *
   * @var {number | undefined}
   */
  readonly durationMs?: number;
}
