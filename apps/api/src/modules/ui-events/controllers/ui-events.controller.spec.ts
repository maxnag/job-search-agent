import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import type { MessageEvent } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UIChangeStreamService } from '../services/ui-change-stream.service.js';
import { UIEventsController } from './ui-events.controller.js';

describe('UIEventsController (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: UIEventsController;
  let service: DeepMocked<UIChangeStreamService>;

  beforeEach(async () => {
    service = createMock<UIChangeStreamService>();
    moduleFixture = await Test.createTestingModule({
      controllers: [UIEventsController],
      providers: [{ provide: UIChangeStreamService, useValue: service }]
    }).compile();

    subjectUnderTest = moduleFixture.get(UIEventsController);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it("streams the owner's changes", () => {
    const events$ = of<MessageEvent>({ type: 'change', data: { topic: 'sources' } });

    service.stream.mockReturnValue(events$);

    expect(subjectUnderTest.stream()).toBe(events$);
    expect(service.stream).toHaveBeenCalledWith('owner');
  });
});
