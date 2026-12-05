import { afterEach, describe, expect, it, vi } from 'vitest';

import nextConfig from './next.config';

describe('next.config', () => {
  it('sends the bare language to its vacancies, without the browser remembering it', async () => {
    await expect(nextConfig.redirects?.()).resolves.toEqual([
      { source: '/:locale(en|uk)', destination: '/:locale/vacancies', permanent: false }
    ]);
  });

  it('hides the framework from the headers and writes no agent rules', () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.agentRules).toBe(false);
    expect(nextConfig.reactStrictMode).toBe(true);
  });

  it('keeps the files tools look for on their own out of the log of the dev server, and nothing else', () => {
    const requests = nextConfig.logging ? nextConfig.logging.incomingRequests : undefined;
    const ignore: RegExp[] = typeof requests === 'object' ? (requests.ignore ?? []) : [];
    const ignored = (path: string): boolean => ignore.some(pattern => pattern.test(path));

    expect(ignored('/.well-known/appspecific/com.chrome.devtools.json')).toBe(true);
    expect(ignored('/uk/vacancies')).toBe(false);
    expect(ignored('/uk/vacancies?q=.well-known')).toBe(false);
  });

  it('lets the dev server be opened by the machine itself always', () => {
    expect(nextConfig.allowedDevOrigins).toEqual(expect.arrayContaining(['127.0.0.1', 'localhost']));
  });

  describe('with WEB_ALLOWED_DEV_ORIGINS', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    it('adds the addresses of the variable, trimmed, each once', async () => {
      vi.stubEnv('WEB_ALLOWED_DEV_ORIGINS', ' macbook.local ,localhost,, office.example.test');
      vi.resetModules();

      const { default: config } = await import('./next.config');

      expect(config.allowedDevOrigins).toEqual(['127.0.0.1', 'localhost', 'macbook.local', 'office.example.test']);
    });
  });
});
