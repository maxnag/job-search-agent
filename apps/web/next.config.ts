import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { routing } from './src/i18n/routing';

/**
 * Addresses of the machine itself, always allowed — with `WEB_HOST=0.0.0.0` Next no longer takes them for its own
 *
 * @type {readonly string[]}
 */
const LOOPBACK_ORIGINS: readonly string[] = ['127.0.0.1', 'localhost'];

/**
 * Addresses the dev server may be opened by: the loopback and the ones of `WEB_ALLOWED_DEV_ORIGINS` — the IP of the
 * machine when the web listens on the network. The config runs before the app and its env module, so it reads the
 * variable itself
 *
 * @type {string[]}
 */
const allowedDevOrigins = [
  ...new Set([
    ...LOOPBACK_ORIGINS,
    ...(process.env.WEB_ALLOWED_DEV_ORIGINS ?? '')
      .split(',')
      .map(origin => origin.trim())
      .filter(Boolean)
  ])
];

/**
 * Largest body of a Server Action — a resume upload: `RESUME_UPLOAD_MAX_BYTES` of the API (10 MB by default) and the
 * rest of the form. A larger file is refused by Next before the action runs. The proxy buffers the body of every page
 * request up to its own limit, so it gets the same one
 *
 * @type {`${number}mb`}
 */
const SERVER_ACTION_BODY_LIMIT = '11mb';

/**
 * Next.js settings of the web UI
 *
 * @type {NextConfig}
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  logging: {
    incomingRequests: { ignore: [/^\/\.well-known\//] }
  },
  agentRules: false,
  allowedDevOrigins,
  async redirects() {
    return [{ source: `/:locale(${routing.locales.join('|')})`, destination: '/:locale/vacancies', permanent: false }];
  },
  experimental: {
    optimizePackageImports: ['@mantine/core', '@mantine/hooks', '@tabler/icons-react'],
    serverActions: { bodySizeLimit: SERVER_ACTION_BODY_LIMIT },
    proxyClientMaxBodySize: SERVER_ACTION_BODY_LIMIT
  }
};

export default createNextIntlPlugin()(nextConfig);
