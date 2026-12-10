import { readFile } from 'node:fs/promises';

import { Injectable, Logger } from '@nestjs/common';

import { LLMStepEnum } from '@job-agent/shared';

import { localDay } from '../../applications/helpers/local-day.helper.js';
import { vacancyPageText } from '../../extraction/helpers/vacancy-text.helper.js';
import { LLMClient } from '../../llm/clients/l-l-m.client.js';
import { fenceUntrusted } from '../../llm/helpers/untrusted-text.helper.js';
import { clipText } from '../../vacancies/helpers/vacancy-fields.helper.js';
import { senderDomain } from '../helpers/job-mail-address.helper.js';
import type { IJobMailMessage } from '../interfaces/job-mail-message.interface.js';
import type { IMailReply } from '../interfaces/mail-reply.interface.js';
import { mailReplySchema } from '../schemas/mail-reply.schema.js';

/**
 * Prompt of the reply step, copied next to the compiled code by the build
 *
 * @type {URL}
 */
const PROMPT_URL = new URL('../prompts/mail-reply.md', import.meta.url);

/**
 * Tag the e-mail is fenced in — the prompt names it
 *
 * @type {string}
 */
const MAIL_TAG = 'mail';

/**
 * Longest parts of the e-mail sent to the LLM, and of the answer kept
 *
 * @type {Readonly<{ name: number; subject: number; body: number; company: number; position: number; summary: number }>}
 */
const LIMITS = { name: 80, subject: 300, body: 6000, company: 120, position: 200, summary: 300 } as const;

/**
 * A day as `YYYY-MM-DD`
 *
 * @type {RegExp}
 */
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads what a reply about an application says — the kind, the company, the position, a day and one sentence. The
 * body goes to the LLM fenced, the step has no tools; nothing of the e-mail is stored but the answer
 */
@Injectable()
export class MailReplyService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(MailReplyService.name);

  /**
   * @param {LLMClient} llmClient
   */
  constructor(private readonly llmClient: LLMClient) {}

  /**
   * What the e-mail says
   *
   * @param {IJobMailMessage} message
   *
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the answer does not match the schema
   *
   * @returns {Promise<IMailReply>}
   */
  async read(message: IJobMailMessage): Promise<IMailReply> {
    const { data, model } = await this.llmClient.generateBySchema({
      step: LLMStepEnum.MAIL_REPLY,
      system: await readFile(PROMPT_URL, 'utf8'),
      prompt: fenceUntrusted(MAIL_TAG, this.render(message)),
      schema: mailReplySchema
    });

    this.logger.debug({ message: 'Mail reply read', model, provider_id: message.providerId, kind: data.kind });

    return {
      company: this.clipped(data.company, LIMITS.company),
      position: this.clipped(data.position, LIMITS.position),
      kind: data.kind,
      eventDate: data.event_date && DAY_PATTERN.test(data.event_date) ? data.event_date : null,
      summary: clipText(data.summary.trim(), LIMITS.summary)
    };
  }

  /**
   * The sender, the subject, the day and the body as text — the text part, or the HTML one turned into text
   *
   * @param {IJobMailMessage} message
   *
   * @returns {string}
   */
  private render(message: IJobMailMessage): string {
    const name = message.senderName ? `${clipText(message.senderName, LIMITS.name)} ` : '';
    const body = message.text
      ? message.text
          .split('\n')
          .map(line => line.replace(/\s+/g, ' ').trim())
          .filter(line => line !== '')
          .join('\n')
          .slice(0, LIMITS.body)
      : vacancyPageText(message.html ?? '', LIMITS.body);

    return [
      `from: ${name}(${senderDomain(message.senderAddress) || 'unknown'})`,
      `subject: ${clipText(message.subject, LIMITS.subject) || '(no subject)'}`,
      `received: ${localDay(message.receivedAt)}`,
      '',
      body || '(empty body)'
    ].join('\n');
  }

  /**
   * A text of the answer, trimmed and clipped; empty is null
   *
   * @param {string | null} value
   * @param {number} limit
   *
   * @returns {string | null}
   */
  private clipped(value: string | null, limit: number): string | null {
    const text = value?.trim();

    return text ? clipText(text, limit) : null;
  }
}
