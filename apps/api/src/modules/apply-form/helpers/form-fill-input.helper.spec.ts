import { describe, expect, it } from 'vitest';

import { formFillInput } from './form-fill-input.helper.js';

const RESUME = { name: 'olena-kovalenko.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') };

describe('formFillInput', () => {
  it('fills the form from the contacts of the resume and attaches its file', () => {
    expect(
      formFillInput(
        {
          name: 'Olena Kovalenko',
          email: 'olena@example.com',
          phone: '+972 50 123 4567',
          city: 'Haifa',
          linkedin: 'https://www.linkedin.com/in/olena-example',
          github: 'https://github.com/olena-example',
          links: ['https://olena.example.com']
        },
        RESUME
      )
    ).toEqual({
      firstName: 'Olena',
      lastName: 'Kovalenko',
      fullName: 'Olena Kovalenko',
      email: 'olena@example.com',
      phone: '+972 50 123 4567',
      country: 'Israel',
      city: 'Haifa',
      linkedin: 'https://www.linkedin.com/in/olena-example',
      github: 'https://github.com/olena-example',
      resume: RESUME
    });
  });

  it('leaves empty what the resume does not have', () => {
    expect(formFillInput({ name: null, email: null, phone: null, city: null, linkedin: null, github: null, links: [] }, RESUME)).toEqual({
      firstName: null,
      lastName: null,
      fullName: null,
      email: null,
      phone: null,
      country: null,
      city: null,
      linkedin: null,
      github: null,
      resume: RESUME
    });
  });
});
