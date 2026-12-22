import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ATSKindEnum, ATSRegionEnum, SourceFetchModeEnum, WorkModeEnum } from '@job-agent/shared';

import { CrawlErrorCodeEnum } from '../../crawler/enums/crawl-error-code.enum.js';
import { CrawlPaceEnum } from '../../crawler/enums/crawl-pace.enum.js';
import { CrawlerService } from '../../crawler/services/crawler.service.js';
import type { IATSBoard } from '../interfaces/a-t-s-board.interface.js';
import type { IATSPostingRequest } from '../interfaces/a-t-s-client.interface.js';
import { WorkableClient } from './workable.client.js';

/**
 * A board the specs read
 *
 * @type {IATSBoard}
 */
const BOARD: IATSBoard = { kind: ATSKindEnum.WORKABLE, board: 'fabrikam', region: ATSRegionEnum.MAIN };

/**
 * The posting the specs read
 *
 * @type {IATSPostingRequest}
 */
const REQUEST: IATSPostingRequest = { board: BOARD, externalId: 'A1B2C3', url: 'https://apply.workable.com/fabrikam/j/A1B2C3/' };

const HAIFA = { country: 'Israel', countryCode: 'IL', region: 'Haifa District', city: 'Haifa', hidden: false };

const KYIV = { country: 'Ukraine', countryCode: 'UA', region: null, city: 'Kyiv', hidden: false };

/**
 * A page of the crawler with the jobs of an account
 *
 * @param {readonly unknown[]} jobs
 * @param {string | null} name
 *
 * @returns {{ url: string; status: number; headers: Record<string, string>; html: string }}
 */
function page(
  jobs: readonly unknown[],
  name: string | null = 'Fabrikam'
): { url: string; status: number; headers: Record<string, string>; html: string } {
  return { url: 'https://apply.workable.com', status: 200, headers: {}, html: JSON.stringify({ name, jobs }) };
}

/**
 * A row of the job list
 *
 * @param {Record<string, unknown>} changes
 *
 * @returns {Record<string, unknown>}
 */
function row(changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: 'Backend Developer',
    shortcode: 'A1B2C3',
    department: 'R&D',
    employment_type: 'Full-time',
    telecommuting: true,
    locations: [HAIFA],
    ...changes
  };
}

describe('WorkableClient (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: WorkableClient;
  let crawlerService: DeepMocked<CrawlerService>;

  beforeEach(async () => {
    moduleFixture = await Test.createTestingModule({
      providers: [WorkableClient, { provide: CrawlerService, useValue: createMock<CrawlerService>() }]
    }).compile();

    subjectUnderTest = moduleFixture.get(WorkableClient);
    crawlerService = moduleFixture.get(CrawlerService);
  });

  afterEach(async () => {
    await moduleFixture.close();
    vi.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
    expect(subjectUnderTest.kind).toBe('workable');
  });

  describe('listPositions', () => {
    it('reads the account at the API pace and maps a job', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row()]));

      const listing = await subjectUnderTest.listPositions(BOARD, 4000);

      expect(crawlerService.fetchPage).toHaveBeenCalledWith('https://www.workable.com/api/accounts/fabrikam', SourceFetchModeEnum.HTML, {
        timeoutMs: 4000,
        pace: CrawlPaceEnum.API
      });
      expect(listing).toEqual({
        company: 'Fabrikam',
        positions: [
          {
            externalId: 'A1B2C3',
            url: 'https://apply.workable.com/fabrikam/j/A1B2C3/',
            title: 'Backend Developer',
            country: 'IL',
            city: 'Haifa',
            places: [{ country: 'IL', city: 'Haifa' }],
            workMode: WorkModeEnum.REMOTE,
            location: 'Haifa, Haifa District, Israel',
            department: 'R&D'
          }
        ]
      });
    });

    it('joins the rows of one job into one position with all its places', async () => {
      crawlerService.fetchPage.mockResolvedValue(
        page([row(), row({ shortcode: 'D4E5F6', title: 'QA Engineer' }), row({ locations: [KYIV] })])
      );

      const { positions } = await subjectUnderTest.listPositions(BOARD);

      expect(positions.map(position => position.externalId)).toEqual(['A1B2C3', 'D4E5F6']);
      expect(positions[0]).toEqual(
        expect.objectContaining({
          country: 'IL',
          places: [
            { country: 'IL', city: 'Haifa' },
            { country: 'UA', city: 'Kyiv' }
          ],
          location: 'Haifa, Haifa District, Israel; Kyiv, Ukraine'
        })
      );
    });

    it('names a place the rows repeat once in the location', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row(), row()]));

      expect((await subjectUnderTest.listPositions(BOARD)).positions[0]?.location).toBe('Haifa, Haifa District, Israel');
    });

    it('leaves out the locations the company hides', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row({ locations: [{ ...HAIFA, hidden: true }, KYIV] })]));

      expect((await subjectUnderTest.listPositions(BOARD)).positions[0]).toEqual(
        expect.objectContaining({ country: 'UA', places: [{ country: 'UA', city: 'Kyiv' }], location: 'Kyiv, Ukraine' })
      );
    });

    it('leaves the work mode unknown for a job that is not remote — an office and a hybrid one look the same', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row({ telecommuting: false })]));

      expect((await subjectUnderTest.listPositions(BOARD)).positions[0]?.workMode).toBeNull();
    });

    it('keeps a job without places, department and the name of the company', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row({ locations: null, department: null })], null));

      const listing = await subjectUnderTest.listPositions(BOARD);

      expect(listing.company).toBeNull();
      expect(listing.positions[0]).toEqual(
        expect.objectContaining({ country: null, city: null, places: [], location: null, department: null })
      );
    });

    it('drops a row that does not match the schema and warns', async () => {
      const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      crawlerService.fetchPage.mockResolvedValue(page([row(), { title: 'No shortcode' }]));

      expect((await subjectUnderTest.listPositions(BOARD)).positions).toHaveLength(1);
      expect(warnSpy).toHaveBeenCalledWith(expect.objectContaining({ board: 'fabrikam', dropped: 1 }));
    });

    it('throws ATS_RESPONSE_INVALID when the answer is not the job list', async () => {
      crawlerService.fetchPage.mockResolvedValue({ ...page([]), html: '{"ok":false}' });

      await expect(subjectUnderTest.listPositions(BOARD)).rejects.toThrow('ATS_RESPONSE_INVALID: Workable board fabrikam');
    });
  });

  describe('fetchPosting', () => {
    it('reads the list with descriptions and builds the HTML of the job with all its places', async () => {
      crawlerService.fetchPage.mockResolvedValue(
        page([
          row({ shortcode: 'D4E5F6', description: '<p>Another job</p>' }),
          row({ description: '<p>About the team</p>' }),
          row({ locations: [KYIV], description: '<p>About the team</p>' })
        ])
      );

      const html = await subjectUnderTest.fetchPosting(REQUEST);

      expect(crawlerService.fetchPage).toHaveBeenCalledWith(
        'https://www.workable.com/api/accounts/fabrikam?details=true',
        SourceFetchModeEnum.HTML,
        { pace: CrawlPaceEnum.API }
      );
      expect(html).toBe(
        '<main><p>Backend Developer</p><p>Fabrikam</p><p>Haifa, Haifa District, Israel; Kyiv, Ukraine</p><p>Full-time</p>' +
          '<p>remote</p><p>R&amp;D</p><section><p>About the team</p></section></main>'
      );
    });

    it('builds an empty section for a job without a description', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row()]));

      expect(await subjectUnderTest.fetchPosting(REQUEST)).toContain('<section></section>');
    });

    it('fails like a missing page when the board has no such job', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([row({ shortcode: 'D4E5F6' })]));

      await expect(subjectUnderTest.fetchPosting(REQUEST)).rejects.toMatchObject({ code: CrawlErrorCodeEnum.FETCH_HTTP_ERROR });
    });

    it('does not take a job for gone while some rows do not match the schema', async () => {
      crawlerService.fetchPage.mockResolvedValue(page([{ shortcode: 'A1B2C3' }]));

      await expect(subjectUnderTest.fetchPosting(REQUEST)).rejects.toThrow('ATS_RESPONSE_INVALID: Workable job fabrikam/A1B2C3');
    });
  });
});
