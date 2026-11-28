import { describe, expect, it } from 'vitest';

import { SourceAddErrorEnum } from './source-add-error.enum';
import { validateSourceForm } from './source-form.validator';

describe('validateSourceForm', () => {
  it('takes an http(s) link and a trimmed name, an empty name being none', () => {
    expect(validateSourceForm(' https://careers.example.com/jobs ', ' Example ')).toEqual({
      url: 'https://careers.example.com/jobs',
      name: 'Example'
    });
    expect(validateSourceForm('http://careers.example.com', '')).toEqual({ url: 'http://careers.example.com' });
  });

  it.each([
    ['no link', null, null, SourceAddErrorEnum.URL_REQUIRED],
    ['an empty link', '  ', null, SourceAddErrorEnum.URL_REQUIRED],
    ['a link of another protocol', 'ftp://careers.example.com', null, SourceAddErrorEnum.URL_INVALID],
    ['text that is not a link', 'careers', null, SourceAddErrorEnum.URL_INVALID],
    ['a name of 201 characters', 'https://careers.example.com', 'x'.repeat(201), SourceAddErrorEnum.NAME_TOO_LONG]
  ])('refuses %s', (_case, url, name, error) => {
    expect(validateSourceForm(url, name)).toBe(error);
  });

  it('takes a name of 200 characters', () => {
    expect(validateSourceForm('https://careers.example.com', 'x'.repeat(200))).toMatchObject({ name: 'x'.repeat(200) });
  });
});
