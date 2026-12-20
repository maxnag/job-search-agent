import { Logger } from '@nestjs/common';
import { Ollama } from 'ollama';
import { z } from 'zod';

import { LLMProviderEnum } from '@job-agent/shared';

import { parseSchemaAnswer } from '../helpers/schema-answer.helper.js';
import type { ILLMUsage } from '../interfaces/l-l-m-call.interface.js';
import type { IOllamaLLMClientOptions } from '../interfaces/l-l-m-client-options.interface.js';
import type { ILLMHealth, ISchemaRequest, ISchemaResult } from '../interfaces/l-l-m-client.interface.js';
import type { ILLMStepSettings } from '../interfaces/l-l-m-step-settings.interface.js';
import { type OllamaParamsType, ollamaParamsSchema } from '../schemas/ollama-params.schema.js';
import type { LLMCallRecorderService } from '../services/l-l-m-call-recorder.service.js';
import type { LLMSettingsService } from '../services/l-l-m-settings.service.js';
import { LLMClient } from './l-l-m.client.js';

/**
 * Tag Ollama adds to a model pulled without one
 *
 * @type {string}
 */
const DEFAULT_TAG = ':latest';

/**
 * `done_reason` of an answer cut by `num_predict` (or the context window)
 *
 * @type {string}
 */
const DONE_REASON_LENGTH = 'length';

/**
 * Whitespace characters of an answer — a truncated answer made mostly of them is a generation loop
 *
 * @type {RegExp}
 */
const WHITESPACE = /\s/g;

/**
 * Multiplier of a share into percent
 *
 * @type {number}
 */
const PERCENT = 100;

/**
 * LLM port adapter for a local Ollama — structured output through the `format` parameter
 */
export class OllamaLLMClient extends LLMClient {
  /**
   * Logger of the adapter
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(OllamaLLMClient.name);

  /**
   * Ollama server URL
   *
   * @var {string}
   */
  private readonly url: string;

  /**
   * Timeout of one generation request
   *
   * @var {number}
   */
  private readonly timeoutMs: number;

  /**
   * @param {IOllamaLLMClientOptions} options
   * @param {LLMSettingsService} llmSettingsService
   * @param {LLMCallRecorderService} llmCallRecorder
   */
  constructor(
    options: IOllamaLLMClientOptions,
    private readonly llmSettingsService: LLMSettingsService,
    private readonly llmCallRecorder: LLMCallRecorderService
  ) {
    super();
    this.url = options.url;
    this.timeoutMs = options.timeoutMs;
  }

  /**
   * Ask the step model for an answer constrained by the request schema and validate it
   *
   * @param {ISchemaRequest<TOutput>} request
   *
   * @template TOutput
   *
   * @throws {Error} `LLM_OUTPUT_TRUNCATED` if the answer was cut by `num_predict`
   * @throws {Error} `LLM_OUTPUT_SCHEMA_INVALID` if the answer does not match the schema
   *
   * @returns {Promise<ISchemaResult<TOutput>>}
   */
  async generateBySchema<TOutput>(request: ISchemaRequest<TOutput>): Promise<ISchemaResult<TOutput>> {
    const settings = await this.llmSettingsService.findOne(request.step, ollamaParamsSchema);
    const target = { provider: LLMProviderEnum.OLLAMA, model: settings.model, step: request.step };

    return this.llmCallRecorder.measure(target, async report => this.ask(request, settings, report));
  }

  /**
   * Send the request, report its tokens and validate the answer
   *
   * @param {ISchemaRequest<TOutput>} request
   * @param {ILLMStepSettings<OllamaParamsType>} settings
   * @param {(usage: ILLMUsage) => void} report
   *
   * @template TOutput
   *
   * @throws {Error} See `generateBySchema`
   *
   * @returns {Promise<ISchemaResult<TOutput>>}
   */
  private async ask<TOutput>(
    request: ISchemaRequest<TOutput>,
    settings: ILLMStepSettings<OllamaParamsType>,
    report: (usage: ILLMUsage) => void
  ): Promise<ISchemaResult<TOutput>> {
    const { think, keep_alive, ...options } = settings.params;
    const messages = request.system ? [{ role: 'system', content: request.system }] : [];
    const response = await this.createClient(this.timeoutMs).chat({
      model: settings.model,
      messages: [...messages, { role: 'user', content: request.prompt }],
      format: z.toJSONSchema(request.schema),
      think,
      keep_alive,
      options,
      stream: false
    });

    /** The server may leave a count out, whatever the type says */
    report({
      inputTokens: response.prompt_eval_count ?? 0,
      outputTokens: response.eval_count ?? 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0
    });

    if (response.done_reason === DONE_REASON_LENGTH) {
      const limit = options.num_predict === undefined ? 'the context window' : `num_predict ${options.num_predict}`;
      const { content, thinking } = response.message;
      const whitespace = content.length - content.replace(WHITESPACE, '').length;
      const whitespaceShare = content.length === 0 ? 0 : Math.round((whitespace / content.length) * PERCENT);

      throw new Error(
        `LLM_OUTPUT_TRUNCATED: ${request.step} answer reached ${limit} ` +
          `(${response.eval_count} tokens, ${content.length} chars, ${whitespaceShare}% whitespace, ` +
          `${thinking?.length ?? 0} thinking chars)`
      );
    }

    return { data: parseSchemaAnswer(request.schema, response.message.content), model: settings.model };
  }

  /**
   * List the local models and check that every configured one is pulled
   *
   * @param {number} timeoutMs
   *
   * @returns {Promise<ILLMHealth>}
   */
  async checkHealth(timeoutMs: number): Promise<ILLMHealth> {
    const { models, missingSteps } = await this.llmSettingsService.findAll();
    const health = { provider: LLMProviderEnum.OLLAMA, missingSettings: missingSteps };

    try {
      const { models: pulled } = await this.createClient(timeoutMs).list();
      const names = new Set(pulled.map(model => model.name));
      const missingModels = models.filter(model => !names.has(model) && !names.has(`${model}${DEFAULT_TAG}`));

      return { ...health, up: missingModels.length === 0 && missingSteps.length === 0, missingModels };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';

      this.logger.debug({ message: 'Ollama health check failed', reason });

      return { ...health, up: false, missingModels: models, reason };
    }
  }

  /**
   * Ollama client whose every request is aborted after the timeout
   *
   * @param {number} timeoutMs
   *
   * @returns {Ollama}
   */
  private createClient(timeoutMs: number): Ollama {
    return new Ollama({
      host: this.url,
      fetch: async (input, init) => {
        const signals = [AbortSignal.timeout(timeoutMs), init?.signal].filter(signal => signal instanceof AbortSignal);

        return fetch(input, { ...init, signal: AbortSignal.any(signals) });
      }
    });
  }
}
