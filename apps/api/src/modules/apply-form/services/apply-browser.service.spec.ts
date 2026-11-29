import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { chromium } from 'playwright';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { BrowserChannelEnum } from '../../crawler/enums/browser-channel.enum.js';
import { ApplyBrowserService } from './apply-browser.service.js';

vi.mock('playwright', () => ({ chromium: { launchPersistentContext: vi.fn() } }));

const PROFILE_DIR = '/srv/job-agent/storage/apply-browser';

/**
 * A tab of the fake browser
 */
interface IFakePage {
  /**
   * Address of the tab
   *
   * @var {() => string}
   */
  readonly url: () => string;

  /**
   * Bring the tab to the front
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly bringToFront: ReturnType<typeof vi.fn>;
}

/**
 * The fake browser window with its profile
 */
interface IFakeContext {
  /**
   * The open tabs
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly pages: ReturnType<typeof vi.fn>;

  /**
   * Open a tab
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly newPage: ReturnType<typeof vi.fn>;

  /**
   * Listen to an event of the window
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly on: ReturnType<typeof vi.fn>;

  /**
   * Close the window
   *
   * @var {ReturnType<typeof vi.fn>}
   */
  readonly close: ReturnType<typeof vi.fn>;
}

/**
 * A fake tab at an address
 *
 * @param {string} url
 *
 * @returns {IFakePage}
 */
function fakePage(url: string): IFakePage {
  return { url: () => url, bringToFront: vi.fn().mockResolvedValue(undefined) };
}

/**
 * A fake window with its tabs
 *
 * @param {IFakePage[]} pages
 *
 * @returns {IFakeContext}
 */
function fakeContext(pages: IFakePage[]): IFakeContext {
  return {
    pages: vi.fn().mockReturnValue(pages),
    newPage: vi.fn().mockResolvedValue(fakePage('about:blank')),
    on: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined)
  };
}

describe('ApplyBrowserService (unit)', () => {
  let moduleFixture: TestingModule;
  let subjectUnderTest: ApplyBrowserService;
  const launch = vi.mocked(chromium.launchPersistentContext);

  beforeEach(async () => {
    launch.mockReset();
    moduleFixture = await Test.createTestingModule({
      providers: [
        ApplyBrowserService,
        {
          provide: ConfigService,
          useValue: createConfigMock({ APPLY_BROWSER_PROFILE_DIR: PROFILE_DIR, APPLY_BROWSER_CHANNEL: BrowserChannelEnum.CHROME })
        }
      ]
    }).compile();

    subjectUnderTest = moduleFixture.get(ApplyBrowserService);
  });

  afterEach(async () => {
    await moduleFixture.close();
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('openTab', () => {
    it('starts a visible window with the profile and takes its blank tab', async () => {
      const blank = fakePage('about:blank');
      const context = fakeContext([blank]);

      launch.mockResolvedValue(context as never);

      await expect(subjectUnderTest.openTab()).resolves.toBe(blank);
      expect(launch).toHaveBeenCalledWith(PROFILE_DIR, { headless: false, channel: BrowserChannelEnum.CHROME, viewport: null });
      expect(blank.bringToFront).toHaveBeenCalled();
      expect(context.newPage).not.toHaveBeenCalled();
    });

    it('opens a new tab in the running window when every tab is in use', async () => {
      const context = fakeContext([fakePage('https://jobs.lever.co/Contoso/1/apply')]);

      launch.mockResolvedValue(context as never);
      await subjectUnderTest.openTab();
      await subjectUnderTest.openTab();

      expect(launch).toHaveBeenCalledTimes(1);
      expect(context.newPage).toHaveBeenCalledTimes(2);
    });

    it('starts the window again once the owner closed it', async () => {
      const first = fakeContext([]);

      launch.mockResolvedValueOnce(first as never).mockResolvedValueOnce(fakeContext([]) as never);
      await subjectUnderTest.openTab();

      const onClose = first.on.mock.calls.find(([event]) => event === 'close')?.[1] as () => void;

      onClose();
      await subjectUnderTest.openTab();

      expect(launch).toHaveBeenCalledTimes(2);
    });

    it('tries to start again after a start that failed', async () => {
      launch.mockRejectedValueOnce(new Error('Chrome is not installed')).mockResolvedValueOnce(fakeContext([]) as never);

      await expect(subjectUnderTest.openTab()).rejects.toThrow('Chrome is not installed');
      await expect(subjectUnderTest.openTab()).resolves.toBeDefined();
      expect(launch).toHaveBeenCalledTimes(2);
    });
  });

  describe('exclusive', () => {
    it('runs one work at a time, in order, and goes on after one that failed', async () => {
      const order: string[] = [];
      const { promise: firstDone, resolve: finishFirst } = Promise.withResolvers<void>();

      const first = subjectUnderTest.exclusive(async () => {
        order.push('first started');
        await firstDone;
        order.push('first finished');

        throw new Error('The form did not appear');
      });
      const second = subjectUnderTest.exclusive(() => {
        order.push('second started');

        return Promise.resolve('filled');
      });

      await Promise.resolve();
      finishFirst();

      await expect(first).rejects.toThrow('The form did not appear');
      await expect(second).resolves.toBe('filled');
      expect(order).toEqual(['first started', 'first finished', 'second started']);
    });
  });

  describe('onApplicationShutdown', () => {
    it('closes the running window', async () => {
      const context = fakeContext([]);

      launch.mockResolvedValue(context as never);
      await subjectUnderTest.openTab();
      await subjectUnderTest.onApplicationShutdown();

      expect(context.close).toHaveBeenCalled();
    });

    it('has nothing to close when no window was started', async () => {
      await expect(subjectUnderTest.onApplicationShutdown()).resolves.toBeUndefined();
      expect(launch).not.toHaveBeenCalled();
    });

    it('has nothing to close when the window is starting and fails', async () => {
      const { promise: started, reject: failStart } = Promise.withResolvers<never>();

      launch.mockReturnValue(started);

      const tab = subjectUnderTest.openTab();
      const shutdown = subjectUnderTest.onApplicationShutdown();

      failStart(new Error('Chrome is not installed'));

      await expect(tab).rejects.toThrow('Chrome is not installed');
      await expect(shutdown).resolves.toBeUndefined();
    });
  });
});
