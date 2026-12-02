import vitestPlugin from '@vitest/eslint-plugin';
import tseslint from 'typescript-eslint';

import base from './eslint/base.mjs';
import nestjs from './eslint/nestjs.mjs';
import nextjs from './eslint/nextjs.mjs';
import vitest from './eslint/vitest.mjs';

export default [
  ...base({ rootDir: import.meta.dirname }),
  ...nestjs({ dir: 'apps/api' }),
  ...nextjs({ dir: 'apps/web' }),
  ...vitest(),
  {
    files: ['apps/web/*.ts'],
    ...tseslint.configs.disableTypeChecked
  },
  {
    files: ['**/scripts/*.mjs'],
    rules: { 'import-x/no-named-as-default': 'off' }
  },
  {
    files: ['**/crawler/helpers/public-address.helper.ts', '**/crawler/**/*.spec.ts'],
    rules: { 'sonarjs/no-hardcoded-ip': 'off' }
  },
  {
    files: ['apps/web/src/global.ts'],
    rules: { '@typescript-eslint/naming-convention': 'off' }
  },
  { ...vitestPlugin.configs.recommended, files: ['apps/web/test/**/*.{ts,tsx}'] }
];
