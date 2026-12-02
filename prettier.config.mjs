import nextjs from './prettier/nextjs.mjs';

export default {
  ...nextjs,
  importOrder: ['^node:', '<THIRD_PARTY_MODULES>', '^@job-agent/(.*)$', '^@/(.*)$', '^[./]']
};
