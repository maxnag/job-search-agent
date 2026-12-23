import { describe, expect, it } from 'vitest';

import { isForeignHost } from './foreign-host.helper';

const ALLOWED_HOSTS = ['mac.tailnet.example'];

describe('isForeignHost', () => {
  it.each(['127.0.0.1:3001', 'localhost:3001', '[::1]:3001', 'LOCALHOST', 'mac.tailnet.example', 'Mac.Tailnet.example:443'])(
    'takes %s as a name of the web UI',
    host => {
      expect(isForeignHost(host, ALLOWED_HOSTS)).toBe(false);
    }
  );

  it.each([
    'site.example:3001',
    'localhost.site.example',
    'mac.tailnet.example.site.example',
    'tailnet.example',
    '192.0.2.1:3001',
    '',
    'a b'
  ])('takes "%s" as foreign', host => {
    expect(isForeignHost(host, ALLOWED_HOSTS)).toBe(true);
  });

  it('takes a request without a host as foreign', () => {
    expect(isForeignHost(null, ALLOWED_HOSTS)).toBe(true);
  });

  it('knows only the loopback when no name is allowed', () => {
    expect(isForeignHost('mac.tailnet.example', [])).toBe(true);
    expect(isForeignHost('127.0.0.1:3001', [])).toBe(false);
  });
});
