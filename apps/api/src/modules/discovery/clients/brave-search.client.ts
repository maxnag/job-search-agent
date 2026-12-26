import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { OutOfFundsProviderEnum } from '@job-agent/shared';

import type { IEnv } from '../../../config/env.schema.js';
import { outOfFundsError } from '../../billing/helpers/out-of-funds-error.helper.js';
import { OutOfFundsService } from '../../billing/services/out-of-funds.service.js';
import { braveOutOfFundsReason } from '../helpers/brave-out-of-funds.helper.js';
import type { IDiscoveryStep } from '../interfaces/discovery-step.interface.js';
import { braveSearchSchema } from '../schemas/brave-search.schema.js';

/**
 * Web Search endpoint of the Brave Search API
 *
 * @type {string}
 */
const SEARCH_URL = 'https://api.search.brave.com/res/v1/web/search';

/**
 * Results asked for per query — the most the API gives on one page
 *
 * @type {number}
 */
const RESULTS_PER_QUERY = 20;

/**
 * Answers that mean the key is wrong — no later query can succeed
 *
 * @type {ReadonlySet<number>}
 */
const UNAUTHORIZED_STATUSES: ReadonlySet<number> = new Set([401, 403]);

/**
 * Answers whose body may say the money ran out: 402, and 429 for the monthly quota
 *
 * @type {ReadonlySet<number>}
 */
const FUNDS_STATUSES: ReadonlySet<number> = new Set([402, 429]);

/**
 * Status of a rate-limited request
 *
 * @type {number}
 */
const TOO_MANY_REQUESTS = 429;

/**
 * Brave Search API client of the discovery. The answer is used transiently: only the result URLs leave this class, and
 * nothing of the answer is stored or logged (terms of the API). The key goes in a header only
 */
@Injectable()
export class BraveSearchClient {
  /**
   * @param {ConfigService<IEnv, true>} configService
   * @param {OutOfFundsService} [outOfFundsService]
   */
  constructor(
    private readonly configService: ConfigService<IEnv, true>,
    @Optional() private readonly outOfFundsService?: OutOfFundsService
  ) {}

  /**
   * True when a key is configured
   *
   * @returns {boolean}
   */
  isEnabled(): boolean {
    return !!this.configService.get('BRAVE_SEARCH_API_KEY', { infer: true });
  }

  /**
   * The URLs of a page of results of a query
   *
   * @param {IDiscoveryStep} step
   *
   * @throws {Error} `BRAVE_SEARCH_DISABLED` if no key is configured
   * @throws {Error} `BRAVE_SEARCH_OUT_OF_FUNDS` if the API refused for money, or its flag is set — no request is sent then
   * @throws {Error} `BRAVE_SEARCH_UNAUTHORIZED` if the key is refused
   * @throws {Error} `BRAVE_SEARCH_RATE_LIMITED` on a per-second 429
   * @throws {Error} `BRAVE_SEARCH_FAILED` on another failed answer, a timeout or an answer of an unknown shape
   *
   * @returns {Promise<string[]>}
   */
  async search({ query, page }: IDiscoveryStep): Promise<string[]> {
    const key = this.configService.get('BRAVE_SEARCH_API_KEY', { infer: true });

    if (!key) {
      throw new Error('BRAVE_SEARCH_DISABLED: BRAVE_SEARCH_API_KEY is not set');
    }

    const blocked = await this.outOfFundsService?.findOne(OutOfFundsProviderEnum.BRAVE);

    if (blocked) {
      throw outOfFundsError(OutOfFundsProviderEnum.BRAVE, blocked.reason);
    }

    const url = new URL(SEARCH_URL);

    url.searchParams.set('q', query);
    url.searchParams.set('count', `${RESULTS_PER_QUERY}`);
    url.searchParams.set('offset', `${page}`);

    const response = await this.request(url, key);

    if (FUNDS_STATUSES.has(response.status)) {
      await this.refuseForMoney(response);
    }

    if (UNAUTHORIZED_STATUSES.has(response.status)) {
      throw new Error(`BRAVE_SEARCH_UNAUTHORIZED: HTTP ${response.status}`);
    }

    if (response.status === TOO_MANY_REQUESTS) {
      throw new Error('BRAVE_SEARCH_RATE_LIMITED: HTTP 429');
    }

    if (!response.ok) {
      throw new Error(`BRAVE_SEARCH_FAILED: HTTP ${response.status}`);
    }

    const answer = braveSearchSchema.safeParse(await response.json());

    if (!answer.success) {
      throw new Error('BRAVE_SEARCH_FAILED: the answer does not match the schema', { cause: answer.error });
    }

    return (answer.data.web?.results ?? []).map(result => result.url);
  }

  /**
   * Throw when the body of a 402 or a 429 says the money ran out, after setting the flag of the API; a per-second 429
   * passes
   *
   * @param {Response} response
   *
   * @throws {Error} `BRAVE_SEARCH_OUT_OF_FUNDS` if the answer is a refusal for money
   *
   * @returns {Promise<void>}
   */
  private async refuseForMoney(response: Response): Promise<void> {
    const body: unknown = await response.json().catch(() => undefined);
    const reason = braveOutOfFundsReason(response.status, body);

    if (reason === undefined) {
      return;
    }

    await this.outOfFundsService?.block(OutOfFundsProviderEnum.BRAVE, reason);

    throw outOfFundsError(OutOfFundsProviderEnum.BRAVE, reason);
  }

  /**
   * Send the request within the HTTP timeout
   *
   * @param {URL} url
   * @param {string} key
   *
   * @throws {Error} `BRAVE_SEARCH_FAILED` on a timeout or a network failure
   *
   * @returns {Promise<Response>}
   */
  private async request(url: URL, key: string): Promise<Response> {
    try {
      return await fetch(url, {
        headers: { accept: 'application/json', 'x-subscription-token': key },
        signal: AbortSignal.timeout(this.configService.get('HTTP_TIMEOUT_MS', { infer: true }))
      });
    } catch (error) {
      throw new Error(`BRAVE_SEARCH_FAILED: ${(error as Error).message}`, { cause: error });
    }
  }
}
