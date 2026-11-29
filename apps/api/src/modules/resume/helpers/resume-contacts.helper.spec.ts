import { describe, expect, it } from 'vitest';

import { findResumeContacts, readResumeContacts } from './resume-contacts.helper.js';

describe('findResumeContacts', () => {
  describe('e-mail', () => {
    it.each([
      ['a plain address', 'Contact: olena.k@example.co.il', 'olena.k@example.co.il'],
      ['an address in angle brackets and a comma', 'Olena <olena@example.com>, Haifa', 'olena@example.com'],
      ['an address at the end of a sentence', 'Write to olena@example.com.', 'olena@example.com'],
      ['the first of two addresses', 'olena@example.com or o.k@example.org', 'olena@example.com']
    ])('finds %s', (_case, text, email) => {
      expect(findResumeContacts(text).email).toBe(email);
    });

    it.each([
      ['a domain without a dot', 'olena@localhost'],
      ['two @', 'olena@home@example.com'],
      ['no local part', 'twitter: @example.com'],
      ['a domain that starts with a dot', 'olena@.example.com'],
      ['no address at all', 'Backend developer, Haifa']
    ])('finds none in %s', (_case, text) => {
      expect(findResumeContacts(text).email).toBeNull();
    });
  });

  describe('phone', () => {
    it.each([
      ['an international number with dashes', 'Phone: +972 50-123-4567', '+972 50-123-4567'],
      ['a local number', 'Phone: 050 123 4567', '050 123 4567'],
      ['a number broken over lines, the spaces made one', 'Tel 050  123\n4567', '050 123 4567'],
      ['the number with + before an earlier local one', 'Office 03 123 4567, mobile +380 67 123 45 67', '+380 67 123 45 67']
    ])('finds %s', (_case, text, phone) => {
      expect(findResumeContacts(text).phone).toBe(phone);
    });

    it.each([
      ['a range of years — 8 digits', '2019 - 2024'],
      ['a run of 16 digits', '1234 5678 9012 3456'],
      ['no digits at all', 'Backend developer']
    ])('finds none in %s', (_case, text) => {
      expect(findResumeContacts(text).phone).toBeNull();
    });

    it('takes 9 and 15 digits, the bounds of a number', () => {
      expect(findResumeContacts('Tel 050 123 456').phone).toBe('050 123 456');
      expect(findResumeContacts('Tel +123 456 789 012 345').phone).toBe('+123 456 789 012 345');
      expect(findResumeContacts('Tel 05 012 345').phone).toBeNull();
    });
  });

  describe('links', () => {
    it('finds the LinkedIn and GitHub profiles with or without a scheme, the scheme added', () => {
      const contacts = findResumeContacts('linkedin.com/in/olena-k · https://github.com/olena-k');

      expect(contacts.linkedin).toBe('https://linkedin.com/in/olena-k');
      expect(contacts.github).toBe('https://github.com/olena-k');
    });

    it('finds a LinkedIn profile on a country host', () => {
      expect(findResumeContacts('il.linkedin.com/in/olena-k').linkedin).toBe('https://il.linkedin.com/in/olena-k');
    });

    it('keeps the other links with a scheme once each, without the punctuation after them and without the profiles', () => {
      const text =
        'Site: https://olena.example.dev. Blog (https://blog.example.dev/posts), https://olena.example.dev; ' +
        'https://www.linkedin.com/in/olena-k https://github.com/olena-k';

      expect(findResumeContacts(text).links).toEqual(['https://olena.example.dev', 'https://blog.example.dev/posts']);
    });

    it('takes no link without a scheme for the other links', () => {
      expect(findResumeContacts('Portfolio: olena.example.dev').links).toEqual([]);
    });

    it('finds nothing in a text without contacts', () => {
      expect(findResumeContacts('Backend developer with 7 years of Node.js')).toEqual({
        email: null,
        phone: null,
        linkedin: null,
        github: null,
        links: []
      });
    });
  });
});

describe('readResumeContacts', () => {
  const contacts = {
    name: 'Olena Kovalenko',
    email: 'olena@example.com',
    phone: null,
    city: 'Haifa',
    linkedin: null,
    github: null,
    links: []
  };

  it('reads the contacts stored with the extraction', () => {
    expect(readResumeContacts({ is_resume: true, contacts })).toEqual(contacts);
  });

  it('gives none for a version read before contacts were kept', () => {
    expect(readResumeContacts({ is_resume: true })).toBeNull();
  });

  it('gives none for contacts of an unknown shape', () => {
    expect(readResumeContacts({ contacts: { email: 'olena@example.com' } })).toBeNull();
  });
});
