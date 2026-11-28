import { describe, expect, it } from 'vitest';

import { sourceAddBodySchema } from './source-add-body.schema.js';

describe('sourceAddBodySchema', () => {
  it('takes an http(s) link and a trimmed name', () => {
    expect(sourceAddBodySchema.parse({ url: ' https://careers.example.com/jobs ', name: ' Example ' })).toEqual({
      url: 'https://careers.example.com/jobs',
      name: 'Example'
    });
  });

  it('drops an empty name', () => {
    expect(sourceAddBodySchema.parse({ url: 'http://careers.example.com', name: '  ' })).toEqual({ url: 'http://careers.example.com' });
  });

  it.each([
    ['no link', {}],
    ['a link of another protocol', { url: 'ftp://careers.example.com/jobs' }],
    ['text that is not a link', { url: 'careers' }],
    ['a name too long', { url: 'https://careers.example.com', name: 'x'.repeat(201) }]
  ])('refuses %s', (_case, body) => {
    expect(sourceAddBodySchema.safeParse(body).success).toBe(false);
  });
});
