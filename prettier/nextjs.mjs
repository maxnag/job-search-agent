import base from './base.mjs';

export default {
  ...base,
  importOrder: ['^node:', '<THIRD_PARTY_MODULES>', '^@/(.*)$', '^[./]'],
  importOrderParserPlugins: ['typescript', 'jsx', 'decorators-legacy']
};
