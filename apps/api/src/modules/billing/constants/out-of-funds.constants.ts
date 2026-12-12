import { OutOfFundsProviderEnum } from '@job-agent/shared';

/**
 * Name of each paid API as the owner reads it — in a notice and at the terminal
 *
 * @type {Readonly<Record<OutOfFundsProviderEnum, string>>}
 */
export const OUT_OF_FUNDS_PROVIDER_NAMES: Readonly<Record<OutOfFundsProviderEnum, string>> = {
  [OutOfFundsProviderEnum.ANTHROPIC]: 'Anthropic API',
  [OutOfFundsProviderEnum.BRAVE]: 'Brave Search API'
};

/**
 * Code that opens the message of an error a paid API gave for money, by the API
 *
 * @type {Readonly<Record<OutOfFundsProviderEnum, string>>}
 */
export const OUT_OF_FUNDS_ERROR_CODES: Readonly<Record<OutOfFundsProviderEnum, string>> = {
  [OutOfFundsProviderEnum.ANTHROPIC]: 'LLM_OUT_OF_FUNDS',
  [OutOfFundsProviderEnum.BRAVE]: 'BRAVE_SEARCH_OUT_OF_FUNDS'
};
