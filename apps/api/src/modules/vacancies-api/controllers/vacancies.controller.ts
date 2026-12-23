import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';

import type { IApplyFormAnswer, IVacancyActionAnswer, IVacancyCard, IVacancyFilterOptions, IVacancyListPage } from '@job-agent/shared';

import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { ApplyFormService } from '../../apply-form/services/apply-form.service.js';
import { type ApplyFormBodyType, applyFormBodySchema } from '../schemas/apply-form-body.schema.js';
import { type VacancyActionBodyType, vacancyActionBodySchema } from '../schemas/vacancy-action-body.schema.js';
import { type VacancyFromTextBodyType, vacancyFromTextBodySchema } from '../schemas/vacancy-from-text-body.schema.js';
import { type VacancyListQueryType, vacancyListQuerySchema } from '../schemas/vacancy-list-query.schema.js';
import { PastedVacancyService } from '../services/pasted-vacancy.service.js';
import { VacanciesAPIService } from '../services/vacancies-a-p-i.service.js';

/**
 * The vacancies for the web UI: the list, the values of its filters, the card, the owner's choices
 */
@Controller('api/vacancies')
export class VacanciesController {
  /**
   * @param {VacanciesAPIService} vacanciesAPIService
   * @param {ApplyFormService} applyFormService
   * @param {PastedVacancyService} pastedVacancyService
   */
  constructor(
    private readonly vacanciesAPIService: VacanciesAPIService,
    private readonly applyFormService: ApplyFormService,
    private readonly pastedVacancyService: PastedVacancyService
  ) {}

  /**
   * One page of the vacancies the filter selects
   *
   * @param {VacancyListQueryType} query
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong value of the query
   *
   * @returns {Promise<IVacancyListPage>}
   */
  @Get()
  async findAll(@Query(new ZodValidationPipe(vacancyListQuerySchema)) query: VacancyListQueryType): Promise<IVacancyListPage> {
    return this.vacanciesAPIService.findAll(query);
  }

  /**
   * The values the filters of the list offer
   *
   * @returns {Promise<IVacancyFilterOptions>}
   */
  @Get('filters')
  async findFilterOptions(): Promise<IVacancyFilterOptions> {
    return this.vacanciesAPIService.findFilterOptions();
  }

  /**
   * A vacancy with its extraction, verdicts and the owner's choices
   *
   * @param {number} vacancyId
   *
   * @throws {NotFoundException} `VACANCY_NOT_FOUND` if there is no such vacancy
   *
   * @returns {Promise<IVacancyCard>}
   */
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) vacancyId: number): Promise<IVacancyCard> {
    return this.vacanciesAPIService.findOne(vacancyId);
  }

  /**
   * Read a vacancy from the text the owner copied from its page, and give its card with the verdicts; the vacancy is
   * found by its address, or by its company and title, or added
   *
   * @param {VacancyFromTextBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong body, `VACANCY_TEXT_TOO_SHORT`
   * @throws {UnprocessableEntityException} `VACANCY_URL_UNKNOWN` for a page of LinkedIn or Glassdoor without a vacancy,
   *   `VACANCY_NOT_POSTING` for a text that is not an open vacancy
   * @throws {BadGatewayException} `VACANCY_EXTRACTION_FAILED` if the LLM did not read the text
   *
   * @returns {Promise<IVacancyCard>}
   */
  @Post('from-text')
  @HttpCode(HttpStatus.OK)
  async addFromText(@Body(new ZodValidationPipe(vacancyFromTextBodySchema)) body: VacancyFromTextBodyType): Promise<IVacancyCard> {
    return this.vacanciesAPIService.findOne(await this.pastedVacancyService.add(body));
  }

  /**
   * Store the owner's choice about a vacancy, as a button under its Telegram card does; `applied` opens its application
   *
   * @param {number} vacancyId
   * @param {VacancyActionBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for an unknown choice, or a channel or a profile without `applied`
   * @throws {NotFoundException} `VACANCY_NOT_FOUND` if there is no such vacancy
   *
   * @returns {Promise<IVacancyActionAnswer>}
   */
  @Post(':id/actions')
  @HttpCode(HttpStatus.OK)
  async recordAction(
    @Param('id', ParseIntPipe) vacancyId: number,
    @Body(new ZodValidationPipe(vacancyActionBodySchema)) body: VacancyActionBodyType
  ): Promise<IVacancyActionAnswer> {
    return this.vacanciesAPIService.recordAction(vacancyId, body);
  }

  /**
   * Open the application form of a vacancy in the browser on this machine and fill it in from the current resume of a
   * profile — never sent: the owner checks it and sends it
   *
   * @param {number} vacancyId
   * @param {ApplyFormBodyType} body
   *
   * @throws {BadRequestException} `REQUEST_INVALID` for a wrong profile id
   * @throws {ConflictException} `APPLY_BROWSER_DISABLED` if filling is off on this machine
   * @throws {NotFoundException} `VACANCY_NOT_FOUND`, `APPLY_RESUME_NOT_FOUND`
   * @throws {UnprocessableEntityException} `APPLY_FORM_UNSUPPORTED`, `APPLY_NO_CONTACTS`
   * @throws {ServiceUnavailableException} `APPLY_BROWSER_FAILED` if the browser does not start
   * @throws {BadGatewayException} `APPLY_FORM_NOT_FOUND` if the form does not appear
   *
   * @returns {Promise<IApplyFormAnswer>}
   */
  @Post(':id/apply-form')
  @HttpCode(HttpStatus.OK)
  async fillApplyForm(
    @Param('id', ParseIntPipe) vacancyId: number,
    @Body(new ZodValidationPipe(applyFormBodySchema)) body: ApplyFormBodyType
  ): Promise<IApplyFormAnswer> {
    return this.applyFormService.fill(vacancyId, body.profileId);
  }
}
