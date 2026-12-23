import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { BadGatewayException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ATSKindEnum, ApplyFormFieldEnum, type IVacancyCard, type IVacancyListPage, VacancyActionKindEnum } from '@job-agent/shared';

import { ApplyFormService } from '../../apply-form/services/apply-form.service.js';
import { vacancyListQuerySchema } from '../schemas/vacancy-list-query.schema.js';
import { PastedVacancyService } from '../services/pasted-vacancy.service.js';
import { VacanciesAPIService } from '../services/vacancies-a-p-i.service.js';
import { VacanciesController } from './vacancies.controller.js';

describe('VacanciesController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: VacanciesController;
  let service: DeepMocked<VacanciesAPIService>;
  let applyForm: DeepMocked<ApplyFormService>;
  let pastedVacancy: DeepMocked<PastedVacancyService>;

  beforeEach(async () => {
    service = createMock<VacanciesAPIService>();
    applyForm = createMock<ApplyFormService>();
    pastedVacancy = createMock<PastedVacancyService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [VacanciesController],
      providers: [
        { provide: VacanciesAPIService, useValue: service },
        { provide: ApplyFormService, useValue: applyForm },
        { provide: PastedVacancyService, useValue: pastedVacancy }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(VacanciesController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers a page of the list', async () => {
    const page: IVacancyListPage = { total: 0, page: 1, page_size: 25, vacancies: [] };
    const query = vacancyListQuerySchema.parse({ sort: 'title', order: 'asc' });

    service.findAll.mockResolvedValue(page);

    await expect(subjectUnderTest.findAll(query)).resolves.toBe(page);
    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('answers the values of the filters', async () => {
    service.findFilterOptions.mockResolvedValue({ sources: [], countries: ['IL'], cities: [] });

    await expect(subjectUnderTest.findFilterOptions()).resolves.toEqual({ sources: [], countries: ['IL'], cities: [] });
  });

  it('answers a card', async () => {
    const card = { vacancy_id: 7 } as IVacancyCard;

    service.findOne.mockResolvedValue(card);

    await expect(subjectUnderTest.findOne(7)).resolves.toBe(card);
  });

  it('passes "not found" of a card on', async () => {
    service.findOne.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.findOne(7)).rejects.toThrow(NotFoundException);
  });

  it('answers the card of a vacancy read from a pasted text', async () => {
    const card = { vacancy_id: 7 } as IVacancyCard;
    const body = { url: 'https://jobs.board.example/northwind/8', pageTitle: 'Data Engineer', text: 'Northwind is hiring' };

    pastedVacancy.add.mockResolvedValue(7);
    service.findOne.mockResolvedValue(card);

    await expect(subjectUnderTest.addFromText(body)).resolves.toBe(card);
    expect(pastedVacancy.add).toHaveBeenCalledWith(body);
    expect(service.findOne).toHaveBeenCalledWith(7);
  });

  it('passes a refused text on', async () => {
    pastedVacancy.add.mockRejectedValue(new UnprocessableEntityException());

    await expect(subjectUnderTest.addFromText({ url: 'https://jobs.board.example', pageTitle: '', text: '' })).rejects.toThrow(
      UnprocessableEntityException
    );
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('records a choice', async () => {
    service.recordAction.mockResolvedValue({ kind: VacancyActionKindEnum.APPLIED, recorded: true, application_id: 12 });

    await expect(subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, profileId: undefined })).resolves.toEqual({
      kind: VacancyActionKindEnum.APPLIED,
      recorded: true,
      application_id: 12
    });
    expect(service.recordAction).toHaveBeenCalledWith(7, { kind: VacancyActionKindEnum.APPLIED, profileId: undefined });
  });

  it('passes "not found" of a choice on', async () => {
    service.recordAction.mockRejectedValue(new NotFoundException());

    await expect(subjectUnderTest.recordAction(7, { kind: VacancyActionKindEnum.APPLIED, profileId: undefined })).rejects.toThrow(
      NotFoundException
    );
  });

  it('fills in the form of a vacancy from the resume of a profile', async () => {
    const answer = { ats: ATSKindEnum.GREENHOUSE, filled: [ApplyFormFieldEnum.EMAIL], missing: [ApplyFormFieldEnum.GITHUB] };

    applyForm.fill.mockResolvedValue(answer);

    await expect(subjectUnderTest.fillApplyForm(7, { profileId: 3 })).resolves.toBe(answer);
    expect(applyForm.fill).toHaveBeenCalledWith(7, 3);
  });

  it('passes a form that did not appear on', async () => {
    applyForm.fill.mockRejectedValue(new BadGatewayException());

    await expect(subjectUnderTest.fillApplyForm(7, { profileId: 3 })).rejects.toThrow(BadGatewayException);
  });
});
