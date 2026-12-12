import type { MessageEvent } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { Subject, type Subscription } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type IUIChange, UIChangeTopicEnum } from '@job-agent/shared';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { UIChangeSource } from '../sources/ui-change.source.js';
import { UIChangeStreamService } from './ui-change-stream.service.js';

describe('UIChangeStreamService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: UIChangeStreamService;
  let changes: Subject<IUIChange>;
  let subscription: Subscription | undefined;
  let events: MessageEvent[];

  /**
   * Listen to the stream of a scope, collecting its events
   *
   * @param {string} scope
   *
   * @returns {void}
   */
  const listen = (scope: string): void => {
    subscription = subjectUnderTest.stream(scope).subscribe(event => events.push(event));
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    changes = new Subject<IUIChange>();
    events = [];
    moduleFixture = await Test.createTestingModule({
      providers: [
        UIChangeStreamService,
        { provide: UIChangeSource, useValue: { changes$: changes.asObservable() } },
        { provide: ConfigService, useValue: createConfigMock({ UI_EVENTS_COALESCE_MS: 700, UI_EVENTS_HEARTBEAT_MS: 25_000 }) }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(UIChangeStreamService);
  });

  afterEach(async () => {
    subscription?.unsubscribe();
    subscription = undefined;
    vi.useRealTimers();
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('tells a change of its scope at once as a change event with the topic', () => {
    listen('owner');
    changes.next({ scope: 'owner', topic: UIChangeTopicEnum.SOURCES });

    expect(events).toEqual([{ type: 'change', data: { topic: 'sources' } }]);
  });

  it('tells a burst of one topic once at its start and once at its end', () => {
    listen('owner');

    for (let index = 0; index < 50; index++) {
      changes.next({ scope: 'owner', topic: UIChangeTopicEnum.VACANCIES });
    }

    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(699);
    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(events).toEqual([
      { type: 'change', data: { topic: 'vacancies' } },
      { type: 'change', data: { topic: 'vacancies' } }
    ]);
  });

  it('tells a single change once, without a trailing copy', () => {
    listen('owner');
    changes.next({ scope: 'owner', topic: UIChangeTopicEnum.VACANCIES });
    vi.advanceTimersByTime(700);

    expect(events).toHaveLength(1);
  });

  it('coalesces each topic on its own', () => {
    listen('owner');
    changes.next({ scope: 'owner', topic: UIChangeTopicEnum.VACANCIES });
    changes.next({ scope: 'owner', topic: UIChangeTopicEnum.APPLICATIONS });

    expect(events.map(event => (event.data as { topic: string }).topic)).toEqual(['vacancies', 'applications']);
  });

  it('leaves out the changes of another scope', () => {
    listen('owner');
    changes.next({ scope: 'user:7', topic: UIChangeTopicEnum.SOURCES });

    expect(events).toEqual([]);
  });

  it('sends a heartbeat every 25 seconds and nothing before', () => {
    listen('owner');

    vi.advanceTimersByTime(24_999);
    expect(events).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(events).toEqual([{ type: 'heartbeat', data: '' }]);
  });
  it('ends the stream, heartbeat included, when the changes end — the HTTP server does not wait for it on a stop', () => {
    let completed = false;

    subscription = subjectUnderTest.stream('owner').subscribe({ next: event => events.push(event), complete: () => (completed = true) });
    changes.complete();
    vi.advanceTimersByTime(25_000);

    expect(completed).toBe(true);
    expect(events).toEqual([]);
  });
});
