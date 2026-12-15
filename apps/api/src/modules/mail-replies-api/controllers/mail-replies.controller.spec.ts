import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MailRepliesAPIService } from '../services/mail-replies-a-p-i.service.js';
import { MailRepliesController } from './mail-replies.controller.js';

describe('MailRepliesController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: MailRepliesController;
  let service: DeepMocked<MailRepliesAPIService>;

  beforeEach(async () => {
    service = createMock<MailRepliesAPIService>();
    service.count.mockResolvedValue({ total: 1 });
    moduleFixture = await Test.createTestingModule({
      controllers: [MailRepliesController],
      providers: [{ provide: MailRepliesAPIService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(MailRepliesController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('answers the list and the count', async () => {
    service.findAll.mockResolvedValue({ total: 0, mail_replies: [] });

    await expect(subjectUnderTest.findAll()).resolves.toEqual({ total: 0, mail_replies: [] });
    await expect(subjectUnderTest.count()).resolves.toEqual({ total: 1 });
  });

  it('ties a reply to the vacancy of the body and answers the replies left', async () => {
    await expect(subjectUnderTest.bind(9, { vacancyId: 40 })).resolves.toEqual({ total: 1 });
    expect(service.bind).toHaveBeenCalledWith(9, 40);
    expect(service.bindByURL).not.toHaveBeenCalled();
  });

  it('ties a reply to the vacancy of the link of the body and answers the replies left', async () => {
    await expect(subjectUnderTest.bind(9, { url: 'https://jobs.board.example/northwind/8' })).resolves.toEqual({ total: 1 });
    expect(service.bindByURL).toHaveBeenCalledWith(9, 'https://jobs.board.example/northwind/8');
    expect(service.bind).not.toHaveBeenCalled();
  });

  it('sets aside and unties a reply, answering the replies left', async () => {
    await expect(subjectUnderTest.dismiss(9)).resolves.toEqual({ total: 1 });
    await expect(subjectUnderTest.unbind(9)).resolves.toEqual({ total: 1 });
    expect(service.dismiss).toHaveBeenCalledWith(9);
    expect(service.unbind).toHaveBeenCalledWith(9);
  });

  it('passes a refusal on, counting nothing', async () => {
    service.dismiss.mockRejectedValue(new NotFoundException({ code: 'MAIL_REPLY_NOT_FOUND' }));

    await expect(subjectUnderTest.dismiss(9)).rejects.toBeInstanceOf(NotFoundException);
    expect(service.count).not.toHaveBeenCalled();
  });
});
