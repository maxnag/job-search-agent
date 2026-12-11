import { describe, expect, it } from 'vitest';

import {
  SeniorityLevelEnum,
  SortOrderEnum,
  VacancyLastActionEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import { queryRecord } from '@/search/query-record.helper';

import { parseVacancySearch, sourceVacanciesHref, toVacancyAPIQuery, toVacancyQuery } from './vacancy-search.helper';
import { VACANCY_SEARCH_COMPANY, VACANCY_SEARCH_DEFAULTS, VACANCY_SEARCH_NONE, VACANCY_SEARCH_NOT_FIT } from './vacancy-search.schema';

/**
 * The filters of an address with no query — the defaults
 */
const DEFAULTS = parseVacancySearch({});

describe('the opened vacancies', () => {
  it('are hidden by default, shown when asked, and a wrong value is the default', () => {
    expect(DEFAULTS.viewed).toBe(false);
    expect(parseVacancySearch({ viewed: 'true' }).viewed).toBe(true);
    expect(parseVacancySearch({ viewed: 'nope' }).viewed).toBe(false);
    expect(parseVacancySearch({}, VACANCY_SEARCH_NONE).viewed).toBe(true);
  });

  it('are written into the address only against the default of the list', () => {
    expect(toVacancyQuery(DEFAULTS).has('viewed')).toBe(false);
    expect(toVacancyQuery({ ...DEFAULTS, viewed: true }).get('viewed')).toBe('true');
    expect(toVacancyQuery(parseVacancySearch({}, VACANCY_SEARCH_NONE), VACANCY_SEARCH_NONE).has('viewed')).toBe(false);
  });

  it('are asked of the API only to be hidden', () => {
    expect(toVacancyAPIQuery(DEFAULTS).get('viewed')).toBe('false');
    expect(toVacancyAPIQuery({ ...DEFAULTS, viewed: true }).has('viewed')).toBe(false);
  });

  it('show behind the count of a source', () => {
    expect(new URLSearchParams(sourceVacanciesHref(3).split('?')[1]).get('viewed')).toBe('true');
  });
});

describe('parseVacancySearch', () => {
  it('gives the defaults for an address without filters', () => {
    expect(DEFAULTS).toEqual({
      stage: [VacancyStageEnum.LISTED, VacancyStageEnum.EXTRACTED],
      verdict: [VacancyMatchVerdictEnum.FIT, VacancyMatchVerdictEnum.ALMOST],
      country: ['none', 'IL', 'UA'],
      level: [SeniorityLevelEnum.SENIOR, SeniorityLevelEnum.STAFF, SeniorityLevelEnum.PRINCIPAL],
      lastAction: [VacancyLastActionEnum.INTERESTED, VacancyLastActionEnum.APPLIED, VacancyLastActionEnum.NONE],
      sinceDays: 3,
      viewed: false,
      sort: VacancySortEnum.FIRST_SEEN_AT,
      order: SortOrderEnum.DESC,
      page: 1,
      pageSize: 25
    });
  });

  it('reads an empty value as "any", apart from the default', () => {
    expect(parseVacancySearch({ country: '', since_days: '', last_action: '' })).toMatchObject({
      country: [],
      sinceDays: undefined,
      lastAction: []
    });
  });

  it('reads the filters of a query of the address, a country in upper case', () => {
    const query = queryRecord('stage=closed&country=ua&country=il&level=junior&q=%20react%20&page=3');

    expect(parseVacancySearch(query)).toMatchObject({
      stage: [VacancyStageEnum.CLOSED],
      country: ['UA', 'IL'],
      level: [SeniorityLevelEnum.JUNIOR],
      q: 'react',
      page: 3
    });
    expect(parseVacancySearch({ stage: 'closed', country: ['ua', 'il'] })).toMatchObject({
      stage: [VacancyStageEnum.CLOSED],
      country: ['UA', 'IL']
    });
  });

  it.each([
    ['an unknown value of a list is dropped', { stage: ['listed', 'archived'] }, { stage: [VacancyStageEnum.LISTED] }],
    ['a period the list does not offer is "any"', { since_days: '5' }, { sinceDays: undefined }],
    ['a wrong page is the first', { page: '-2' }, { page: 1 }],
    ['a page size the list does not offer is the default', { page_size: '30' }, { pageSize: 25 }],
    ['an unknown sort is the default', { sort: 'salary' }, { sort: VacancySortEnum.FIRST_SEEN_AT }],
    ['an unknown work mode is no filter', { work_mode: 'office' }, { workMode: undefined }],
    ['an empty text is no filter', { q: '   ', city: '' }, { q: undefined, city: undefined }],
    ['a name of the old camelCase address is no filter', { sourceId: '3', sinceDays: '30' }, { sourceId: undefined, sinceDays: 3 }]
  ])('never breaks on a hand-edited link: %s', (_case, query, expected) => {
    expect(parseVacancySearch(query)).toMatchObject(expected);
  });

  it('drops a key the list has no filter for', () => {
    expect(parseVacancySearch({ closed: 'true' })).not.toHaveProperty('closed');
  });
});

describe('toVacancyQuery', () => {
  it('writes nothing for the defaults', () => {
    expect(toVacancyQuery(DEFAULTS).toString()).toBe('');
  });

  it('writes an emptied list and period as an empty value, so they do not fall back to the defaults', () => {
    const query = toVacancyQuery({ ...DEFAULTS, country: [], sinceDays: undefined });

    expect(query.toString()).toBe('country=&since_days=');
    expect(parseVacancySearch(queryRecord(query))).toMatchObject({ country: [], sinceDays: undefined });
  });

  it('writes the default list in another order as the default', () => {
    expect(toVacancyQuery({ ...DEFAULTS, country: ['UA', 'none', 'IL'] }).toString()).toBe('');
  });

  it('writes every filter that differs, and reads back the same filters', () => {
    const search = {
      ...DEFAULTS,
      stage: [VacancyStageEnum.CLOSED],
      workMode: WorkModeEnum.REMOTE,
      sourceId: 3,
      city: 'Tel Aviv',
      company: 'Northwind',
      sort: VacancySortEnum.TITLE,
      order: SortOrderEnum.ASC,
      page: 2,
      pageSize: 50
    };
    const query = toVacancyQuery(search);

    expect(query.toString()).toBe(
      'stage=closed&source_id=3&city=Tel+Aviv&work_mode=remote&company=Northwind&sort=title&order=asc&page=2&page_size=50'
    );
    expect(parseVacancySearch(queryRecord(query))).toEqual(search);
  });
});

describe('toVacancyAPIQuery', () => {
  it('writes every filter in force, the defaults included, as the API knows no defaults of the page', () => {
    const query = toVacancyAPIQuery(DEFAULTS);

    expect(query.getAll('stage')).toEqual([...VACANCY_SEARCH_DEFAULTS.stage]);
    expect(query.getAll('country')).toEqual(['none', 'IL', 'UA']);
    expect(query.getAll('last_action')).toEqual([...VACANCY_SEARCH_DEFAULTS.lastAction]);
    expect(query.get('since_days')).toBe('3');
    expect(query.get('sort')).toBe('firstSeenAt');
    expect(query.get('page')).toBe('1');
    expect(query.get('page_size')).toBe('25');
  });

  it('writes nothing for a filter set to any', () => {
    const query = toVacancyAPIQuery({ ...DEFAULTS, country: [], sinceDays: undefined });

    expect(query.has('country')).toBe(false);
    expect(query.has('since_days')).toBe(false);
  });
});

describe('the defaults of a list', () => {
  it('reads an address of a company page as the countries of the search, every other filter empty', () => {
    const search = parseVacancySearch({}, VACANCY_SEARCH_COMPANY);

    expect(search).toMatchObject({ stage: [], verdict: [], country: ['none', 'IL', 'UA'], level: [], lastAction: [], viewed: true });
    expect(search.sinceDays).toBeUndefined();
  });

  it('writes a company page without its countries as a clean address, and cleared countries as cleared', () => {
    const company = parseVacancySearch({}, VACANCY_SEARCH_COMPANY);

    expect(toVacancyQuery(company, VACANCY_SEARCH_COMPANY).toString()).toBe('');
    expect(toVacancyQuery({ ...company, country: [] }, VACANCY_SEARCH_COMPANY).toString()).toBe('country=');
    expect(parseVacancySearch({ country: '' }, VACANCY_SEARCH_COMPANY).country).toEqual([]);
  });

  it('reads an address with no defaults at all for a reset', () => {
    const search = parseVacancySearch({}, VACANCY_SEARCH_NONE);

    expect(search).toMatchObject({ stage: [], verdict: [], country: [], level: [], lastAction: [] });
    expect(search.sinceDays).toBeUndefined();
  });

  it('leaves the defaults of the list out of its address, whatever they are', () => {
    const none = parseVacancySearch({}, VACANCY_SEARCH_NONE);

    expect(toVacancyQuery(none, VACANCY_SEARCH_NONE).toString()).toBe('');
    expect(toVacancyQuery({ ...none, verdict: [VacancyMatchVerdictEnum.FIT] }, VACANCY_SEARCH_NONE).toString()).toBe('verdict=fit');
  });

  it('makes Not Fit the defaults with any stage and any verdict', () => {
    expect(VACANCY_SEARCH_NOT_FIT).toEqual({ ...VACANCY_SEARCH_DEFAULTS, stage: [], verdict: [] });
    expect(toVacancyQuery(parseVacancySearch({}, VACANCY_SEARCH_NOT_FIT)).toString()).toBe('stage=&verdict=');
  });

  it('drops a reason left in an old address, from the address and from the API', () => {
    const search = parseVacancySearch({ reason: 'hebrew', q: '1234' });

    expect(toVacancyQuery(search).toString()).toBe('q=1234');
    expect(toVacancyAPIQuery(search).has('reason')).toBe(false);
    expect(toVacancyAPIQuery(search).get('q')).toBe('1234');
  });

  it('sends the key of a company page to the API', () => {
    expect(toVacancyAPIQuery(parseVacancySearch({}, VACANCY_SEARCH_NONE), 'acme').get('company_key')).toBe('acme');
    expect(toVacancyAPIQuery(DEFAULTS).has('company_key')).toBe(false);
  });
});

describe('sourceVacanciesHref', () => {
  it('opens the vacancies of a source in the default countries, every other default cleared', () => {
    const href = sourceVacanciesHref(7);
    const search = parseVacancySearch(queryRecord(href.split('?')[1] ?? ''));

    expect(href.startsWith('/vacancies?')).toBe(true);
    expect(href).toContain('source_id=7');
    expect(search).toMatchObject({ sourceId: 7, country: ['none', 'IL', 'UA'], stage: [], verdict: [], level: [], lastAction: [] });
    expect(search.sinceDays).toBeUndefined();
  });
});
