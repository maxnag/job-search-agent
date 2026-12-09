import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ATSKindEnum,
  ApplicationChannelEnum,
  ApplicationStatusEnum,
  HebrewRequirementEnum,
  SortOrderEnum,
  VacancyActionKindEnum,
  VacancyMatchVerdictEnum,
  VacancySortEnum,
  VacancyStageEnum,
  WorkModeEnum
} from '@job-agent/shared';

import type { IApplicationRow } from '../../applications/interfaces/application-filter.interface.js';
import { ApplicationRepository } from '../../applications/repositories/application.repository.js';
import { ApplicationService } from '../../applications/services/application.service.js';
import { ApplyFormService } from '../../apply-form/services/apply-form.service.js';
import type { IJobsDBVacancy } from '../../jobs-db/interfaces/jobs-db-vacancy.interface.js';
import { JobsDBRepository } from '../../jobs-db/repositories/jobs-db.repository.js';
import { MatchRuleEnum } from '../../matching/enums/match-rule.enum.js';
import { VacancyActionService } from '../../notify/services/vacancy-action.service.js';
import { VacancyReportRepository } from '../../report/repositories/vacancy-report.repository.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { VacancyFilterOptionsRepository } from '../repositories/vacancy-filter-options.repository.js';
import { vacancyListQuerySchema } from '../schemas/vacancy-list-query.schema.js';
import { VacanciesAPIService } from './vacancies-a-p-i.service.js';

const FIRST_SEEN = new Date('2026-11-20T10:00:00Z');

const CONTACTS = {
  name: 'Olena Kovalenko',
  email: 'olena@example.com',
  phone: '+972 50 123 4567',
  city: 'Haifa',
  linkedin: null,
  github: null,
  links: []
};

const APPLICATION = {
  applicationId: 12,
  vacancyId: 7,
  status: ApplicationStatusEnum.INTERVIEW,
  channel: ApplicationChannelEnum.FORM,
  appliedAt: new Date('2026-11-21T09:00:00Z'),
  statusAt: '2026-11-25',
  resumeId: 5
} as IApplicationRow;

const VACANCY: IJobsDBVacancy = {
  vacancyId: 7,
  sourceName: 'Northwind',
  title: 'Backend Developer',
  company: 'Northwind',
  companyKey: 'northwind',
  city: 'Haifa',
  country: 'IL',
  workMode: WorkModeEnum.HYBRID,
  roleFamily: null,
  level: null,
  stage: VacancyStageEnum.EXTRACTED,
  skipReason: null,
  url: 'https://careers.example.com/jobs/7',
  textURL: null,
  data: {
    title: 'Backend Developer',
    required_languages: [{ key: 'typescript', name: 'TypeScript', is_unknown: false }],
    preferred_languages: [{ key: 'go', name: 'Go', is_unknown: false }],
    frameworks: [{ key: 'nestjs', name: 'NestJS', is_unknown: false }],
    years_required: 5,
    hebrew: HebrewRequirementEnum.NONE,
    summary: 'Builds the services of a fictional shop.'
  },
  firstSeenAt: FIRST_SEEN,
  lastSeenAt: FIRST_SEEN,
  closedAt: null,
  isViewed: false
};

describe('VacanciesAPIService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: VacanciesAPIService;
  let actions: DeepMocked<VacancyActionService>;
  let events: DeepMocked<PipelineEventsService>;
  let report: DeepMocked<VacancyReportRepository>;
  let jobsDB: DeepMocked<JobsDBRepository>;
  let options: DeepMocked<VacancyFilterOptionsRepository>;
  let applications: DeepMocked<ApplicationRepository>;
  let applicationService: DeepMocked<ApplicationService>;
  let applyForm: DeepMocked<ApplyFormService>;

  beforeEach(async () => {
    applications = createMock<ApplicationRepository>();
    applications.findByVacancy.mockResolvedValue(undefined);
    applications.findFittingResumes.mockResolvedValue([]);
    applicationService = createMock<ApplicationService>();
    applicationService.findSimilar.mockResolvedValue([]);
    actions = createMock<VacancyActionService>();
    events = createMock<PipelineEventsService>();
    report = createMock<VacancyReportRepository>();
    jobsDB = createMock<JobsDBRepository>();
    options = createMock<VacancyFilterOptionsRepository>();
    applyForm = createMock<ApplyFormService>();
    applyForm.findAutofill.mockResolvedValue(null);
    moduleFixture = await Test.createTestingModule({
      providers: [
        VacanciesAPIService,
        { provide: ApplyFormService, useValue: applyForm },
        { provide: ApplicationService, useValue: applicationService },
        { provide: VacancyActionService, useValue: actions },
        { provide: PipelineEventsService, useValue: events },
        { provide: VacancyReportRepository, useValue: report },
        { provide: JobsDBRepository, useValue: jobsDB },
        { provide: VacancyFilterOptionsRepository, useValue: options },
        { provide: ApplicationRepository, useValue: applications }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(VacanciesAPIService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('findAll', () => {
    it('maps the query onto the filter of the report and shapes the page with the findings of each verdict', async () => {
      report.findPage.mockResolvedValue({
        total: 41,
        vacancies: [
          {
            vacancyId: 7,
            title: 'Backend Developer',
            company: 'Northwind',
            companyKey: 'northwind',
            city: 'Haifa',
            country: 'IL',
            workMode: WorkModeEnum.HYBRID,
            level: null,
            stage: VacancyStageEnum.EXTRACTED,
            skipReason: null,
            sourceName: 'Northwind',
            firstSeenAt: FIRST_SEEN,
            lastAction: VacancyActionKindEnum.INTERESTED,
            isViewed: false
          }
        ],
        matches: [
          {
            vacancyId: 7,
            profileName: 'developer',
            verdict: VacancyMatchVerdictEnum.ALMOST,
            reasons: [
              { rule: MatchRuleEnum.LANGUAGES, effect: VacancyMatchVerdictEnum.FIT, message: 'TypeScript matches' },
              { rule: MatchRuleEnum.EXPERIENCE, effect: VacancyMatchVerdictEnum.ALMOST, message: 'asks for 5 years' }
            ]
          }
        ]
      });

      const page = await subjectUnderTest.findAll(
        vacancyListQuerySchema.parse({
          stage: 'extracted',
          verdict: 'almost',
          source_id: '3',
          country: 'IL',
          q: 'backend',
          sort: 'title',
          order: 'asc',
          page: '2'
        })
      );

      expect(report.findPage).toHaveBeenCalledWith(
        {
          stages: [VacancyStageEnum.EXTRACTED],
          verdicts: [VacancyMatchVerdictEnum.ALMOST],
          sourceIds: [3],
          countries: ['IL'],
          levels: undefined,
          lastActions: undefined,
          query: 'backend'
        },
        { page: 2, pageSize: 25, sort: VacancySortEnum.TITLE, order: SortOrderEnum.ASC }
      );
      expect(page).toEqual({
        total: 41,
        page: 2,
        page_size: 25,
        vacancies: [
          {
            vacancy_id: 7,
            title: 'Backend Developer',
            company: 'Northwind',
            company_key: 'northwind',
            city: 'Haifa',
            country: 'IL',
            work_mode: WorkModeEnum.HYBRID,
            level: null,
            stage: VacancyStageEnum.EXTRACTED,
            skip_reason: null,
            source: 'Northwind',
            first_seen_at: '2026-11-20T10:00:00.000Z',
            last_action: VacancyActionKindEnum.INTERESTED,
            is_viewed: false,
            verdicts: [{ profile: 'developer', verdict: VacancyMatchVerdictEnum.ALMOST, findings: ['asks for 5 years'] }]
          }
        ]
      });
    });

    it('gives a vacancy without verdicts an empty list', async () => {
      report.findPage.mockResolvedValue({
        total: 1,
        vacancies: [
          {
            vacancyId: 8,
            title: 'QA Engineer',
            company: 'Contoso',
            companyKey: 'contoso',
            city: null,
            country: null,
            workMode: null,
            level: null,
            stage: VacancyStageEnum.LISTED,
            skipReason: null,
            sourceName: 'Contoso',
            firstSeenAt: FIRST_SEEN,
            lastAction: null,
            isViewed: false
          }
        ],
        matches: []
      });

      const page = await subjectUnderTest.findAll(vacancyListQuerySchema.parse({}));

      expect(page.vacancies[0]?.verdicts).toEqual([]);
    });
  });

  it('answers the values of the filters', async () => {
    options.findAll.mockResolvedValue({ sources: [{ sourceId: 3, name: 'Northwind' }], countries: ['IL'], cities: [] });

    await expect(subjectUnderTest.findFilterOptions()).resolves.toEqual({
      sources: [{ source_id: 3, name: 'Northwind' }],
      countries: ['IL'],
      cities: []
    });
  });

  describe('findOne', () => {
    it('shapes the card with the extraction, the verdicts and the choices', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      jobsDB.findVacancyMatches.mockResolvedValue([
        {
          profileName: 'developer',
          verdict: VacancyMatchVerdictEnum.FIT,
          reasons: [{ rule: MatchRuleEnum.LANGUAGES, effect: VacancyMatchVerdictEnum.FIT, message: 'TypeScript matches' }],
          notifiedAt: FIRST_SEEN
        }
      ]);
      jobsDB.findVacancyActions.mockResolvedValue([{ kind: VacancyActionKindEnum.APPLIED, at: FIRST_SEEN }]);

      const card = await subjectUnderTest.findOne(7);

      expect(card.extraction).toEqual({
        summary: 'Builds the services of a fictional shop.',
        programming_languages: [
          { name: 'TypeScript', required: true },
          { name: 'Go', required: false }
        ],
        frameworks: ['NestJS'],
        years_required: 5,
        hebrew: HebrewRequirementEnum.NONE
      });
      expect(card.matches).toEqual([
        {
          profile: 'developer',
          verdict: VacancyMatchVerdictEnum.FIT,
          findings: [{ rule: MatchRuleEnum.LANGUAGES, effect: VacancyMatchVerdictEnum.FIT, message: 'TypeScript matches' }],
          notified_at: '2026-11-20T10:00:00.000Z'
        }
      ]);
      expect(card.actions).toEqual([{ kind: VacancyActionKindEnum.APPLIED, at: '2026-11-20T10:00:00.000Z' }]);
      expect(card).toMatchObject({
        vacancy_id: 7,
        company_key: 'northwind',
        work_mode: 'hybrid',
        skip_reason: null,
        source: 'Northwind',
        text_url: null,
        first_seen_at: '2026-11-20T10:00:00.000Z',
        last_seen_at: '2026-11-20T10:00:00.000Z',
        closed_at: null,
        is_viewed: false
      });
      expect(card.application).toBeNull();
      expect(card.similar_applications).toEqual([]);
      expect(card.apply).toEqual({
        url: 'https://careers.example.com/jobs/7',
        channel: ApplicationChannelEnum.FORM,
        profiles: [],
        autofill: null
      });
    });

    it('tells the board whose form the agent can fill in', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);
      applyForm.findAutofill.mockResolvedValue({ ats: ATSKindEnum.LEVER });

      await expect(subjectUnderTest.findOne(7)).resolves.toMatchObject({ apply: { autofill: { ats: ATSKindEnum.LEVER } } });
      expect(applyForm.findAutofill).toHaveBeenCalledWith(7);
    });

    it('lists the applications to other vacancies that may be the same position, with the page of each', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);
      applicationService.findSimilar.mockResolvedValue([
        {
          applicationId: 3,
          vacancyId: 5,
          title: 'Backend Developer',
          company: 'Northwind.io',
          url: 'https://boards.example.com/northwind/5',
          appliedAt: new Date('2026-11-18T08:00:00.000Z'),
          status: ApplicationStatusEnum.RESPONDED
        }
      ]);

      const card = await subjectUnderTest.findOne(7);

      expect(applicationService.findSimilar).toHaveBeenCalledWith(7);
      expect(card.similar_applications).toEqual([
        {
          application_id: 3,
          vacancy_id: 5,
          title: 'Backend Developer',
          company: 'Northwind.io',
          url: 'https://boards.example.com/northwind/5',
          applied_at: '2026-11-18T08:00:00.000Z',
          status: 'responded'
        }
      ]);
    });

    it('shows the application of the vacancy in short', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);
      applications.findByVacancy.mockResolvedValue(APPLICATION);

      await expect(subjectUnderTest.findOne(7)).resolves.toMatchObject({
        application: {
          application_id: 12,
          status: ApplicationStatusEnum.INTERVIEW,
          channel: ApplicationChannelEnum.FORM,
          applied_at: '2026-11-21T09:00:00.000Z'
        }
      });
    });

    it('offers the profiles that fit with the contacts of their resumes; none for a resume read before contacts', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);
      applications.findFittingResumes.mockResolvedValue([
        {
          profileId: 1,
          profile: 'developer',
          verdict: VacancyMatchVerdictEnum.FIT,
          resumeId: 5,
          fileName: 'cv.pdf',
          data: { is_resume: true, contacts: CONTACTS }
        },
        {
          profileId: 2,
          profile: 'lead',
          verdict: VacancyMatchVerdictEnum.ALMOST,
          resumeId: 6,
          fileName: 'lead.pdf',
          data: { is_resume: true }
        }
      ]);

      const card = await subjectUnderTest.findOne(7);

      expect(applications.findFittingResumes).toHaveBeenCalledWith(7);
      expect(card.apply.profiles).toEqual([
        {
          profile_id: 1,
          profile: 'developer',
          verdict: VacancyMatchVerdictEnum.FIT,
          resume_id: 5,
          file_name: 'cv.pdf',
          contacts: CONTACTS
        },
        { profile_id: 2, profile: 'lead', verdict: VacancyMatchVerdictEnum.ALMOST, resume_id: 6, file_name: 'lead.pdf', contacts: null }
      ]);
    });

    it.each([
      [
        'the page of the position when the page is opened',
        'https://www.linkedin.com/jobs/view/1',
        null,
        'https://www.linkedin.com/jobs/view/1',
        ApplicationChannelEnum.LINKEDIN
      ],
      [
        'the copy on the board when the page is never opened',
        'https://www.linkedin.com/jobs/view/1',
        'https://boards.example.com/northwind/1',
        'https://boards.example.com/northwind/1',
        ApplicationChannelEnum.FORM
      ],
      ['a job site', 'https://www.drushim.co.il/job/1', null, 'https://www.drushim.co.il/job/1', ApplicationChannelEnum.PLATFORM]
    ])('applies on %s and suggests its channel', async (_case, url, textURL, applyAt, channel) => {
      jobsDB.findVacancy.mockResolvedValue({ ...VACANCY, url, textURL });
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);

      await expect(subjectUnderTest.findOne(7)).resolves.toMatchObject({ apply: { url: applyAt, channel } });
    });

    it('gives a vacancy that was never extracted no extraction', async () => {
      jobsDB.findVacancy.mockResolvedValue({ ...VACANCY, data: null, stage: VacancyStageEnum.LISTED });
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);

      await expect(subjectUnderTest.findOne(7)).resolves.toMatchObject({ extraction: null, matches: [], actions: [] });
    });

    it('answers VACANCY_NOT_FOUND for a vacancy that does not exist', async () => {
      jobsDB.findVacancy.mockResolvedValue(undefined);
      jobsDB.findVacancyMatches.mockResolvedValue([]);
      jobsDB.findVacancyActions.mockResolvedValue([]);

      await expect(subjectUnderTest.findOne(7)).rejects.toThrow(NotFoundException);
    });
  });

  describe('recordAction', () => {
    it('answers no application for a choice that opens none', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      actions.record.mockResolvedValue(true);

      await expect(subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.SKIPPED, profileId: undefined })).resolves.toEqual({
        kind: VacancyActionKindEnum.SKIPPED,
        recorded: true,
        application_id: null
      });
    });

    it('stores a new choice and queues the tick under its Telegram messages', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      actions.record.mockResolvedValue(true);

      applications.findByVacancy.mockResolvedValue(APPLICATION);

      await expect(
        subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, channel: ApplicationChannelEnum.FORM, profileId: 1 })
      ).resolves.toEqual({ kind: VacancyActionKindEnum.APPLIED, recorded: true, application_id: 12 });
      expect(actions.record).toHaveBeenCalledWith(7, VacancyActionKindEnum.APPLIED, { channel: ApplicationChannelEnum.FORM, profileId: 1 });
      expect(events.vacancyActionRecorded).toHaveBeenCalledWith(7);
    });

    it('queues nothing for a repeat of the latest choice', async () => {
      jobsDB.findVacancy.mockResolvedValue(VACANCY);
      actions.record.mockResolvedValue(false);

      applications.findByVacancy.mockResolvedValue(APPLICATION);

      await expect(subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, profileId: undefined })).resolves.toEqual({
        kind: VacancyActionKindEnum.APPLIED,
        recorded: false,
        application_id: 12
      });
      expect(events.vacancyActionRecorded).not.toHaveBeenCalled();
    });

    it('stores nothing for a vacancy that does not exist', async () => {
      jobsDB.findVacancy.mockResolvedValue(undefined);

      await expect(subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, profileId: undefined })).rejects.toThrow(
        NotFoundException
      );
      expect(actions.record).not.toHaveBeenCalled();
    });
  });
});
