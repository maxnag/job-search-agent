import { type DeepMocked, createMock } from '@golevelup/ts-vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { LLMProviderEnum, LLMStepEnum } from '@job-agent/shared';

import { createLLMCallRecorderMock } from '../../../../test/llm-call-recorder.mock.js';
import { LLMSettingsService } from '../services/l-l-m-settings.service.js';
import { OllamaLLMClient } from './ollama-l-l-m.client.js';

const ollama = vi.hoisted(() => ({ chat: vi.fn(), list: vi.fn() }));

vi.mock('ollama', () => ({
  Ollama: class {
    /**
     * Fake `chat`
     *
     * @var {Mock}
     */
    chat = ollama.chat;

    /**
     * Fake `list`
     *
     * @var {Mock}
     */
    list = ollama.list;
  }
}));

const schema = z.object({ title: z.string() });

describe('OllamaLLMClient (unit)', () => {
  let settings: DeepMocked<LLMSettingsService>;
  const report = vi.fn();
  let subjectUnderTest: OllamaLLMClient;

  beforeEach(() => {
    vi.clearAllMocks();
    settings = createMock<LLMSettingsService>();
    subjectUnderTest = new OllamaLLMClient({ url: 'http://localhost:11434', timeoutMs: 5000 }, settings, createLLMCallRecorderMock(report));
  });

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  describe('generateBySchema', () => {
    it('reports the tokens of an answer, zero for a count the server left out', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.MAIL, model: 'qwen3.8:27b-mlx', params: {} });
      ollama.chat.mockResolvedValueOnce({ prompt_eval_count: 40, eval_count: 7, message: { content: '{"title":"Developer"}' } });
      ollama.chat.mockResolvedValueOnce({ eval_count: 7, message: { content: '{"title":"Developer"}' } });
      report.mockClear();

      await subjectUnderTest.generateBySchema({ step: LLMStepEnum.MAIL, prompt: 'mail', schema });
      await subjectUnderTest.generateBySchema({ step: LLMStepEnum.MAIL, prompt: 'mail', schema });

      expect(report.mock.calls).toEqual([
        [{ inputTokens: 40, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 }],
        [{ inputTokens: 0, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 }]
      ]);
    });

    it('sends the schema as format, the params as options, and validates the answer', async () => {
      settings.findOne.mockResolvedValue({
        step: LLMStepEnum.MAIL,
        model: 'qwen3.8:27b-mlx',
        params: { num_predict: 512, temperature: 0 }
      });
      ollama.chat.mockResolvedValue({ message: { content: '{"title":"Developer"}' } });

      await expect(
        subjectUnderTest.generateBySchema({ step: LLMStepEnum.MAIL, system: 'classify', prompt: 'mail', schema })
      ).resolves.toEqual({
        data: { title: 'Developer' },
        model: 'qwen3.8:27b-mlx'
      });
      expect(ollama.chat).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'qwen3.8:27b-mlx',
          options: { num_predict: 512, temperature: 0 },
          stream: false,
          messages: [
            { role: 'system', content: 'classify' },
            { role: 'user', content: 'mail' }
          ]
        })
      );
    });

    it('sends no system message without system instructions', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.MAIL, model: 'qwen3.8:27b-mlx', params: {} });
      ollama.chat.mockResolvedValue({ message: { content: '{"title":"Developer"}' } });

      await subjectUnderTest.generateBySchema({ step: LLMStepEnum.MAIL, prompt: 'mail', schema });

      expect(ollama.chat).toHaveBeenCalledWith(expect.objectContaining({ messages: [{ role: 'user', content: 'mail' }] }));
    });

    it('parses an answer that stopped on its own', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.LISTING, model: 'qwen3:27b', params: { num_predict: 8192 } });
      ollama.chat.mockResolvedValue({ done_reason: 'stop', eval_count: 12, message: { content: '{"title":"Developer"}' } });

      await expect(subjectUnderTest.generateBySchema({ step: LLMStepEnum.LISTING, prompt: 'links', schema })).resolves.toEqual({
        data: { title: 'Developer' },
        model: 'qwen3:27b'
      });
    });

    it('fails an answer cut by num_predict with its sizes, without parsing it', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.LISTING, model: 'qwen3:27b', params: { num_predict: 8192 } });
      ollama.chat.mockResolvedValue({ done_reason: 'length', eval_count: 8192, message: { content: `{"title":${' '.repeat(16)}` } });

      await expect(subjectUnderTest.generateBySchema({ step: LLMStepEnum.LISTING, prompt: 'links', schema })).rejects.toThrow(
        'LLM_OUTPUT_TRUNCATED: listing answer reached num_predict 8192 (8192 tokens, 25 chars, 64% whitespace, 0 thinking chars)'
      );
    });

    it('names the length of the thinking that spent the output budget', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.LISTING, model: 'qwen3:27b', params: { num_predict: 8192, think: false } });
      ollama.chat.mockResolvedValue({
        done_reason: 'length',
        eval_count: 8192,
        message: { content: '{"positions":[', thinking: 'x'.repeat(31153) }
      });

      await expect(subjectUnderTest.generateBySchema({ step: LLMStepEnum.LISTING, prompt: 'links', schema })).rejects.toThrow(
        'LLM_OUTPUT_TRUNCATED: listing answer reached num_predict 8192 (8192 tokens, 14 chars, 0% whitespace, 31153 thinking chars)'
      );
    });

    it('names the context window when the step has no num_predict', async () => {
      settings.findOne.mockResolvedValue({ step: LLMStepEnum.LISTING, model: 'qwen3:27b', params: {} });
      ollama.chat.mockResolvedValue({ done_reason: 'length', eval_count: 4096, message: { content: '' } });

      await expect(subjectUnderTest.generateBySchema({ step: LLMStepEnum.LISTING, prompt: 'links', schema })).rejects.toThrow(
        'LLM_OUTPUT_TRUNCATED: listing answer reached the context window (4096 tokens, 0 chars, 0% whitespace, 0 thinking chars)'
      );
    });
  });

  describe('checkHealth', () => {
    it('accepts a model pulled with the latest tag', async () => {
      settings.findAll.mockResolvedValue({ models: ['qwen3.8:27b-mlx', 'llama3'], missingSteps: [] });
      ollama.list.mockResolvedValue({ models: [{ name: 'qwen3.8:27b-mlx' }, { name: 'llama3:latest' }] });

      await expect(subjectUnderTest.checkHealth(3000)).resolves.toEqual({
        provider: LLMProviderEnum.OLLAMA,
        up: true,
        missingModels: [],
        missingSettings: []
      });
    });

    it('is down with the models not pulled', async () => {
      settings.findAll.mockResolvedValue({ models: ['qwen3:27b'], missingSteps: [] });
      ollama.list.mockResolvedValue({ models: [] });

      await expect(subjectUnderTest.checkHealth(3000)).resolves.toMatchObject({ up: false, missingModels: ['qwen3:27b'] });
    });

    it('is down with every model when Ollama does not answer', async () => {
      settings.findAll.mockResolvedValue({ models: ['qwen3.8:27b-mlx'], missingSteps: [] });
      ollama.list.mockRejectedValue(new Error('fetch failed'));

      await expect(subjectUnderTest.checkHealth(3000)).resolves.toMatchObject({
        up: false,
        missingModels: ['qwen3.8:27b-mlx'],
        reason: 'fetch failed'
      });
    });
  });
});
