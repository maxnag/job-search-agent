import type { OutOfFundsProviderEnum } from '@job-agent/shared';

import { OUT_OF_FUNDS_PROVIDER_NAMES } from '../../modules/billing/constants/out-of-funds.constants.js';
import type { OutOfFundsService } from '../../modules/billing/services/out-of-funds.service.js';

/**
 * The line a command prints instead of running when a paid API it needs is out of funds; undefined while every one
 * has money
 *
 * @param {OutOfFundsService} outOfFundsService
 * @param {readonly OutOfFundsProviderEnum[]} providers The paid APIs the command needs
 *
 * @throws {Error} If Redis does not answer
 *
 * @returns {Promise<string | undefined>}
 */
export async function outOfFundsLine(
  outOfFundsService: OutOfFundsService,
  providers: readonly OutOfFundsProviderEnum[]
): Promise<string | undefined> {
  const blocked = (await outOfFundsService.findAll()).filter(entry => providers.includes(entry.provider));

  if (blocked.length === 0) {
    return undefined;
  }

  const lines = blocked.map(
    entry => `${OUT_OF_FUNDS_PROVIDER_NAMES[entry.provider]} is out of funds since ${entry.since} (${entry.reason}).`
  );

  return `${lines.join('\n')}\nTop it up, then press "Topped up — resume" under its Telegram notice.\n`;
}
