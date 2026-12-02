import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

import { within } from './files.mjs';

/**
 * Add after `base`.
 *
 * @param {{ dir?: string }} [options] folder of the Next.js part inside the project
 *
 * @returns {import('eslint').Linter.Config[]}
 */
export default function nextjs({ dir = '.' } = {}) {
  const files = within(dir, ['**/*.{ts,tsx}']);

  return [
    { ignores: ['**/.next/**', '**/next-env.d.ts'] },
    { ...nextPlugin.configs['core-web-vitals'], files },
    { ...reactHooks.configs.flat['recommended-latest'], files },
    {
      files,
      languageOptions: { globals: { ...globals.browser, React: 'readonly' } },
      settings: { next: { rootDir: dir } }
    }
  ];
}
