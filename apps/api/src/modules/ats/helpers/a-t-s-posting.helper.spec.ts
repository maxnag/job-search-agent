import { describe, expect, it } from 'vitest';

import { ATSKindEnum } from '@job-agent/shared';

import { isPostingId } from './a-t-s-name.helper.js';
import { parseATSPosting } from './a-t-s-posting.helper.js';

describe('parseATSPosting', () => {
  it.each([
    ['https://job-boards.greenhouse.io/northwind/jobs/4012345', '4012345'],
    ['https://boards.greenhouse.io/northwind/jobs/4012345?gh_src=feed', '4012345'],
    ['https://job-boards.greenhouse.io/northwind?gh_jid=4012345', '4012345'],
    ['https://job-boards.greenhouse.io/northwind?token=4012345', '4012345']
  ])('reads the Greenhouse posting of %s', (url, externalId) => {
    expect(parseATSPosting(url)).toEqual({ kind: ATSKindEnum.GREENHOUSE, board: 'northwind', externalId });
  });

  it.each(['https://job-boards.eu.greenhouse.io/northwind/jobs/4012345', 'https://boards.eu.greenhouse.io/northwind/jobs/4012345'])(
    'reads a posting of the European Greenhouse %s as one of its board',
    url => {
      expect(parseATSPosting(url)).toEqual({ kind: ATSKindEnum.GREENHOUSE, board: 'northwind', externalId: '4012345' });
    }
  );

  it.each([
    'https://jobs.lever.co/Contoso/1c2d3e4f-0000-4000-8000-000000000001',
    'https://jobs.lever.co/Contoso/1c2d3e4f-0000-4000-8000-000000000001/apply'
  ])('reads the Lever posting of %s', url => {
    expect(parseATSPosting(url)).toEqual({
      kind: ATSKindEnum.LEVER,
      board: 'Contoso',
      externalId: '1c2d3e4f-0000-4000-8000-000000000001'
    });
  });

  it('reads the Comeet posting after its title', () => {
    expect(parseATSPosting('https://www.comeet.com/jobs/fabrikam/A1.00B/backend-engineer/C2.D41')).toEqual({
      kind: ATSKindEnum.COMEET,
      board: 'fabrikam/A1.00B',
      externalId: 'C2.D41'
    });
  });

  it.each([
    ['a Greenhouse board', 'https://job-boards.greenhouse.io/northwind'],
    ['a Lever board', 'https://jobs.lever.co/Contoso'],
    ['a Comeet board', 'https://www.comeet.com/jobs/fabrikam/A1.00B'],
    ['a Comeet title without the position', 'https://www.comeet.com/jobs/fabrikam/A1.00B/backend-engineer'],
    ['an id that starts with a dash', 'https://job-boards.greenhouse.io/northwind/jobs/-4012345'],
    ['an id with a space', 'https://jobs.lever.co/Contoso/1c2d%203e4f'],
    ['a career page', 'https://careers.northwind.example/jobs/4012345'],
    ['not a link', 'not a link']
  ])('finds no posting in %s', (_case, url) => {
    expect(parseATSPosting(url)).toBeUndefined();
  });
});

describe('isPostingId', () => {
  it.each(['4012345', 'C2.D41', '1c2d3e4f-0000-4000-8000-000000000001', 'a_b', 'a'.repeat(100)])('takes %s', id => {
    expect(isPostingId(id)).toBe(true);
  });

  it.each(['', '-4012345', '.hidden', '../4012345', 'a/b', 'a b', 'a'.repeat(101)])('refuses "%s"', id => {
    expect(isPostingId(id)).toBe(false);
  });
});
