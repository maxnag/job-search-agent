import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type BrowserContext, type Page, chromium } from 'playwright';

import type { IEnv } from '../../../config/env.schema.js';

/**
 * Address of the empty tab a new browser window opens with
 *
 * @type {string}
 */
const BLANK_PAGE = 'about:blank';

/**
 * The visible browser window on the owner's machine that application forms open in — one window with a profile of its
 * own, so cookies and solved captchas stay between forms. Started on the first form, every next form is a new tab;
 * the window the owner closed is started again by the next form. It is the owner's browser: nothing is blocked, the
 * window shows itself as automated and nothing hides it
 */
@Injectable()
export class ApplyBrowserService implements OnApplicationShutdown {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(ApplyBrowserService.name);

  /**
   * The window being started or open; cleared when it fails to start or the owner closes it
   *
   * @var {Promise<BrowserContext> | undefined}
   */
  private context?: Promise<BrowserContext>;

  /**
   * The end of the work queued in the window
   *
   * @var {Promise<void>}
   */
  private queue: Promise<void> = Promise.resolve();

  /**
   * @param {ConfigService<IEnv, true>} configService
   */
  constructor(private readonly configService: ConfigService<IEnv, true>) {}

  /**
   * Run a piece of work in the window after the work before it — one form is filled in at a time, a second click waits
   * for the first form
   *
   * @param {() => Promise<T>} work
   *
   * @template T
   *
   * @returns {Promise<T>}
   */
  async exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);

    this.queue = run.then(
      () => undefined,
      () => undefined
    );

    return run;
  }

  /**
   * A tab of the window to open a form in — the empty tab of a window just started, else a new one — brought to the
   * front. The tab stays open for the owner whatever comes next
   *
   * @throws {Error} If the browser does not start
   *
   * @returns {Promise<Page>}
   */
  async openTab(): Promise<Page> {
    const context = await this.launch();
    const blank = context.pages().find(page => page.url() === BLANK_PAGE);
    const page = blank ?? (await context.newPage());

    await page.bringToFront();

    return page;
  }

  /**
   * Close the window with the API
   *
   * @returns {Promise<void>}
   */
  async onApplicationShutdown(): Promise<void> {
    if (!this.context) {
      return;
    }

    const [started] = await Promise.allSettled([this.context]);

    if (started.status === 'fulfilled') {
      await started.value.close();
    }
  }

  /**
   * The open window, started on first use
   *
   * @returns {Promise<BrowserContext>}
   */
  private async launch(): Promise<BrowserContext> {
    this.context ??= this.start();

    return this.context;
  }

  /**
   * Start the visible browser with the profile of `APPLY_BROWSER_PROFILE_DIR` — Playwright's own, or the system one of
   * `APPLY_BROWSER_CHANNEL`; the page takes the size of the window
   *
   * @throws {Error} If the browser cannot start; the next form tries again
   *
   * @returns {Promise<BrowserContext>}
   */
  private async start(): Promise<BrowserContext> {
    const channel = this.configService.get('APPLY_BROWSER_CHANNEL', { infer: true });

    try {
      const context = await chromium.launchPersistentContext(this.configService.get('APPLY_BROWSER_PROFILE_DIR', { infer: true }), {
        headless: false,
        channel,
        viewport: null
      });

      context.on('close', () => {
        this.context = undefined;
      });

      this.logger.log({ message: 'Apply browser started', channel: channel ?? 'playwright' });

      return context;
    } catch (error) {
      this.context = undefined;

      throw error;
    }
  }
}
