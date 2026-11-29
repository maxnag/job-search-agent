import { describe, expect, it } from 'vitest';

import { ApplicationChannelEnum } from '@job-agent/shared';

import { applicationChannelBodySchema } from './application-channel-body.schema.js';

describe('applicationChannelBodySchema', () => {
  it.each(Object.values(ApplicationChannelEnum))('takes the channel %s', channel => {
    expect(applicationChannelBodySchema.safeParse({ channel }).success).toBe(true);
  });

  it.each([
    ['«no channel» — a channel once told is only changed', { channel: 'none' }],
    ['the channel of the old model', { channel: 'ats' }],
    ['no channel at all', {}]
  ])('refuses %s', (_case, body) => {
    expect(applicationChannelBodySchema.safeParse(body).success).toBe(false);
  });
});
