import { describe, expect, it } from 'vitest';

import type { IListedPosition } from '../../search/interfaces/listed-position.interface.js';
import { jobAlertCandidate, jobAlertCards, withCardNames } from './job-alert-text.helper.js';

const SEPARATOR = '---------------------------------------------------------';

/**
 * Plain text of a job alert from its blocks
 *
 * @param {string[][]} blocks
 *
 * @returns {string}
 */
function alertText(blocks: string[][]): string {
  return blocks.map(lines => lines.join('\n')).join(`\n${SEPARATOR}\n`);
}

describe('job-alert-text.helper', () => {
  describe('jobAlertCards', () => {
    it('reads the title, the company, the place and the canonical link of each card', () => {
      const text = alertText([
        ['Your job alert for Backend Developer', ''],
        [
          ' ',
          'Senior Backend Engineer',
          'Example Systems - Israel',
          'Haifa',
          '',
          'This company is actively hiring',
          'View job: https://www.linkedin.com/comm/jobs/view/4100000001/?trackingId=abc%3D&trk=eml'
        ],
        [
          'Staff Software Engineer',
          'Sample Labs',
          'Tel Aviv-Yafo (Hybrid)',
          'View job: https://www.linkedin.com/comm/jobs/view/4100000002/'
        ]
      ]);

      expect(jobAlertCards(text)).toEqual({
        cards: [
          {
            url: 'https://www.linkedin.com/jobs/view/4100000001/',
            title: 'Senior Backend Engineer',
            company: 'Example Systems - Israel',
            place: 'Haifa'
          },
          {
            url: 'https://www.linkedin.com/jobs/view/4100000002/',
            title: 'Staff Software Engineer',
            company: 'Sample Labs',
            place: 'Tel Aviv-Yafo (Hybrid)'
          }
        ],
        malformed: 0
      });
    });

    it('reads a card with no place line and lines ending in CRLF', () => {
      const text = ['Backend Developer\r', 'Sample Labs\r', 'View job: https://www.linkedin.com/comm/jobs/view/4100000003/\r'].join('\n');

      expect(jobAlertCards(text).cards).toEqual([
        { url: 'https://www.linkedin.com/jobs/view/4100000003/', title: 'Backend Developer', company: 'Sample Labs', place: '' }
      ]);
    });

    it('keeps the first card of a vacancy linked twice', () => {
      const text = alertText([
        ['First Title', 'Sample Labs', 'View job: https://www.linkedin.com/comm/jobs/view/4100000004/?trk=a'],
        ['Second Title', 'Sample Labs', 'View job: https://www.linkedin.com/jobs/view/4100000004/']
      ]);

      expect(jobAlertCards(text).cards.map(card => card.title)).toEqual(['First Title']);
    });

    it('counts a block with a vacancy link but only one line before it as malformed', () => {
      const text = alertText([
        ['Only a title', 'View job: https://www.linkedin.com/comm/jobs/view/4100000005/'],
        ['Backend Developer', 'Sample Labs', 'View job: https://www.linkedin.com/comm/jobs/view/4100000006/']
      ]);

      expect(jobAlertCards(text)).toMatchObject({ cards: [{ title: 'Backend Developer' }], malformed: 1 });
    });

    it('takes no card from a block whose link is not a LinkedIn vacancy, nor from text without blocks', () => {
      const text = alertText([
        ['See all jobs', 'Sample Labs', 'View job: https://www.linkedin.com/comm/jobs/search/?keywords=backend'],
        ['Backend Developer', 'Sample Labs', 'View job: https://jobs.example.com/job/7'],
        ['Hello, here is a plain letter without any vacancy']
      ]);

      expect(jobAlertCards(text)).toEqual({ cards: [], malformed: 0 });
      expect(jobAlertCards('')).toEqual({ cards: [], malformed: 0 });
    });

    it('drops the greeting and the sentence of introduction above the first card', () => {
      const text = alertText([
        [
          'Hi Taras,',
          'Northwind is hiring for a Backend Engineer role. This is based on your alert for “node”.',
          'Backend Engineer',
          'Northwind',
          'Tel Aviv-Yafo',
          '',
          'This company is actively hiring',
          'Apply with resume & profile',
          'View job: https://www.linkedin.com/comm/jobs/view/4100000009/?trackingId=abc'
        ],
        [
          'Frontend Developer',
          'Sample Labs',
          'Haifa',
          'Apply with resume & profile',
          'View job: https://www.linkedin.com/comm/jobs/view/4100000010/'
        ]
      ]);

      expect(jobAlertCards(text)).toEqual({
        cards: [
          {
            url: 'https://www.linkedin.com/jobs/view/4100000009/',
            title: 'Backend Engineer',
            company: 'Northwind',
            place: 'Tel Aviv-Yafo'
          },
          { url: 'https://www.linkedin.com/jobs/view/4100000010/', title: 'Frontend Developer', company: 'Sample Labs', place: 'Haifa' }
        ],
        malformed: 0
      });
    });

    it('keeps a title with a full stop inside when the block has no greeting', () => {
      const text = ['Sr. Developer', 'Sample Labs', 'Haifa', 'View job: https://www.linkedin.com/comm/jobs/view/4100000011/'].join('\n');

      expect(jobAlertCards(text).cards).toEqual([
        { url: 'https://www.linkedin.com/jobs/view/4100000011/', title: 'Sr. Developer', company: 'Sample Labs', place: 'Haifa' }
      ]);
    });

    it('counts a block with only the introduction above its link as malformed', () => {
      const text = alertText([
        ['Hi Taras,', 'Northwind is hiring for a Backend Engineer role.', 'View job: https://www.linkedin.com/comm/jobs/view/4100000012/']
      ]);

      expect(jobAlertCards(text)).toEqual({ cards: [], malformed: 1 });
    });

    it('drops only the greeting when no sentence follows it', () => {
      const text = [
        'Hello Taras,',
        'Backend Engineer',
        'Northwind',
        'Haifa',
        'View job: https://www.linkedin.com/comm/jobs/view/4100000013/'
      ].join('\n');

      expect(jobAlertCards(text).cards).toEqual([
        { url: 'https://www.linkedin.com/jobs/view/4100000013/', title: 'Backend Engineer', company: 'Northwind', place: 'Haifa' }
      ]);
    });

    it('takes a separator only from ten dashes on', () => {
      const text = [
        'Backend Developer',
        'Sample Labs',
        'View job: https://www.linkedin.com/comm/jobs/view/4100000007/',
        '---------',
        'Frontend Developer',
        'Sample Labs',
        'View job: https://www.linkedin.com/comm/jobs/view/4100000008/'
      ].join('\n');

      expect(jobAlertCards(text).cards).toEqual([
        { url: 'https://www.linkedin.com/jobs/view/4100000007/', title: 'Backend Developer', company: 'Sample Labs', place: '' }
      ]);
    });
  });

  describe('jobAlertCandidate', () => {
    it('is the title as the text, and the title, company and place as the text around it', () => {
      expect(
        jobAlertCandidate({
          url: 'https://www.linkedin.com/jobs/view/1/',
          title: 'Backend Developer',
          company: 'Sample Labs',
          place: 'Haifa'
        })
      ).toEqual({
        url: 'https://www.linkedin.com/jobs/view/1/',
        text: 'Backend Developer',
        context: 'Backend Developer · Sample Labs · Haifa'
      });
    });

    it('leaves out an empty place', () => {
      expect(
        jobAlertCandidate({ url: 'https://www.linkedin.com/jobs/view/1/', title: 'Backend Developer', company: 'Sample Labs', place: '' })
          .context
      ).toBe('Backend Developer · Sample Labs');
    });
  });

  describe('withCardNames', () => {
    const position = (url: string, title: string, company: string): IListedPosition => ({
      url,
      title,
      company,
      country: 'IL',
      city: null,
      workMode: null,
      roleFamily: null,
      level: null,
      listingReadAt: new Date('2026-12-05T10:00:00Z')
    });

    it('takes the title and the company from the card of the same link and keeps the rest of the position', () => {
      const [named, other] = withCardNames(
        [
          position('https://www.linkedin.com/jobs/view/1/', 'Staff Software Engineer Sample Labs', 'Unknown'),
          position('https://www.linkedin.com/jobs/view/2/', 'Data Engineer', 'Example Systems')
        ],
        [{ url: 'https://www.linkedin.com/jobs/view/1/', title: 'Staff Software Engineer', company: 'Sample Labs', place: 'Haifa' }]
      );

      expect(named).toMatchObject({ title: 'Staff Software Engineer', company: 'Sample Labs', country: 'IL' });
      expect(other).toMatchObject({ title: 'Data Engineer', company: 'Example Systems' });
    });
  });
});
