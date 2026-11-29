import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

import { type Browser, type BrowserContext, type Locator, type Page, type Route, chromium } from 'playwright';

import type { IFormFillInput, IFormFillLimits } from '../src/modules/apply-form/interfaces/form-filler.interface.js';
import type { IReceivedFile, IReceivedForm } from './received-form.interface.js';

/**
 * Address the fixture forms are sent to — the receiver of the harness answers it instead of a server
 *
 * @type {string}
 */
export const RECEIVER_URL = 'https://receiver.test/submit';

/**
 * Bytes of a fictional resume: a PDF header, bytes no text encoding keeps, and enough of them to be split in transit
 *
 * @type {Buffer}
 */
export const RESUME_BYTES = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from([0, 1, 2, 13, 10, 254, 255]), Buffer.alloc(200_000, 7)]);

/**
 * What a fictional resume fills a form with
 *
 * @type {IFormFillInput}
 */
export const FORM_INPUT: IFormFillInput = {
  firstName: 'Olena',
  lastName: 'Kovalenko',
  fullName: 'Olena Kovalenko',
  email: 'olena@example.com',
  phone: '+972 50 123 4567',
  country: 'Israel',
  city: 'Haifa',
  linkedin: 'https://www.linkedin.com/in/olena-example',
  github: 'https://github.com/olena-example',
  resume: { name: 'olena-kovalenko.pdf', mimeType: 'application/pdf', buffer: RESUME_BYTES }
};

/**
 * Short limits of the specs: the fixture pages answer at once, and a wait that runs out runs out quickly
 *
 * @type {IFormFillLimits}
 */
export const TEST_LIMITS: IFormFillLimits = { formMs: 10_000, settleMs: 2000, suggestionMs: 500, resumeReadMs: 2000 };

/**
 * SHA-256 of bytes, in hex
 *
 * @param {Uint8Array} bytes
 *
 * @returns {string}
 */
export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Send a form of a page as its submit button would
 *
 * @param {Locator} form
 *
 * @returns {Promise<void>}
 */
export async function submitForm(form: Locator): Promise<void> {
  await form.evaluate(element => {
    (element as unknown as { requestSubmit: () => void }).requestSubmit();
  });
}

/**
 * Name of the file attached to a file field, if any
 *
 * @param {Locator} field
 *
 * @returns {Promise<string | undefined>}
 */
export async function attachedFileName(field: Locator): Promise<string | undefined> {
  return field.evaluate(element => (element as unknown as { files: ArrayLike<{ name: string }> }).files[0]?.name);
}

/**
 * The fields and files of a `multipart/form-data` body
 *
 * @param {Buffer} body
 * @param {string} contentType
 *
 * @returns {IReceivedForm}
 */
function parseMultipart(body: Buffer, contentType: string): IReceivedForm {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  const delimiter = Buffer.from(`--${boundary?.[1] ?? boundary?.[2] ?? ''}`);
  const fields: Record<string, string> = {};
  const files: Record<string, IReceivedFile> = {};
  let start = body.indexOf(delimiter) + delimiter.length;

  while (start >= delimiter.length && body.subarray(start, start + 2).toString() !== '--') {
    const end = body.indexOf(delimiter, start + 2);
    const part = body.subarray(start + 2, end - 2);
    const headerEnd = part.indexOf('\r\n\r\n');
    const headers = part.subarray(0, headerEnd).toString();
    const content = part.subarray(headerEnd + 4);
    const name = /name="([^"]*)"/.exec(headers)?.[1] ?? '';
    const fileName = /filename="([^"]*)"/.exec(headers)?.[1];

    if (fileName === undefined) {
      fields[name] = content.toString();
    } else {
      files[name] = { name: fileName, type: /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1], bytes: Buffer.from(content) };
    }

    start = end + delimiter.length;
  }

  return { fields, files };
}

/**
 * A headless browser that never reaches the network: every page comes from the fixtures by its address without the
 * query, a request for any other address is aborted, and a form sent to `RECEIVER_URL` is kept as it arrived — the
 * test reads the fields and the bytes of the files the page sent
 */
export class ApplyFormPagesHarness {
  /**
   * The browser, started once per spec
   *
   * @var {Browser | undefined}
   */
  private browser?: Browser;

  /**
   * Contexts opened by the tests, closed with the harness
   *
   * @var {BrowserContext[]}
   */
  private readonly contexts: BrowserContext[] = [];

  /**
   * The forms that arrived, in order
   *
   * @var {IReceivedForm[]}
   */
  private readonly received: IReceivedForm[] = [];

  /**
   * Who waits for the next form
   *
   * @var {Array<(form: IReceivedForm) => void>}
   */
  private readonly waiting: Array<(form: IReceivedForm) => void> = [];

  /**
   * Start the browser
   *
   * @returns {Promise<void>}
   */
  async start(): Promise<void> {
    this.browser = await chromium.launch({ headless: true });
  }

  /**
   * Open a page of the fixtures in a new context
   *
   * @param {Readonly<Record<string, string>>} pages Body by address without the query — HTML, or a script for an address
   * ending in `.js`
   * @param {string} url
   * @param {Readonly<Record<string, number>>} delaysMs How long an address keeps the page waiting, as a slow server
   *
   * @throws {Error} If the browser was not started
   *
   * @returns {Promise<Page>}
   */
  async open(pages: Readonly<Record<string, string>>, url: string, delaysMs: Readonly<Record<string, number>> = {}): Promise<Page> {
    if (!this.browser) {
      throw new Error('The browser of the harness is not started');
    }

    const context = await this.browser.newContext();

    this.contexts.push(context);
    await context.route('**/*', async route => this.answer(route, pages, delaysMs));

    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'domcontentloaded' });

    return page;
  }

  /**
   * The next form that arrives, or one that already arrived and was not taken
   *
   * @returns {Promise<IReceivedForm>}
   */
  async nextForm(): Promise<IReceivedForm> {
    const arrived = this.received.shift();

    if (arrived) {
      return arrived;
    }

    return new Promise(resolve => {
      this.waiting.push(resolve);
    });
  }

  /**
   * Close every context and the browser
   *
   * @returns {Promise<void>}
   */
  async close(): Promise<void> {
    await Promise.allSettled(this.contexts.map(context => context.close()));
    await this.browser?.close();
  }

  /**
   * Answer a request of a page: a fixture, the receiver, or an abort
   *
   * @param {Route} route
   * @param {Readonly<Record<string, string>>} pages
   * @param {Readonly<Record<string, number>>} delaysMs
   *
   * @returns {Promise<void>}
   */
  private async answer(route: Route, pages: Readonly<Record<string, string>>, delaysMs: Readonly<Record<string, number>>): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const address = `${url.origin}${url.pathname}`;

    if (address === RECEIVER_URL) {
      const body = request.postDataBuffer() ?? Buffer.alloc(0);

      this.deliver(parseMultipart(body, (await request.headerValue('content-type')) ?? ''));

      return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Received</p>' });
    }

    const body = pages[address];

    if (body === undefined) {
      return route.abort('blockedbyclient');
    }

    await setTimeout(delaysMs[address] ?? 0);

    return route.fulfill({ status: 200, contentType: address.endsWith('.js') ? 'text/javascript' : 'text/html', body });
  }

  /**
   * Hand a form to who waits for it, or keep it
   *
   * @param {IReceivedForm} form
   *
   * @returns {void}
   */
  private deliver(form: IReceivedForm): void {
    const waiter = this.waiting.shift();

    if (waiter) {
      waiter(form);

      return;
    }

    this.received.push(form);
  }
}
