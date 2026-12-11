import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  type IOutOfFundsEntry,
  OUT_OF_FUNDS_REDIS_KEY,
  OutOfFundsProviderEnum,
  type OutOfFundsReasonEnum,
  QueueNameEnum
} from '@job-agent/shared';

import { RedisService } from '../../redis/services/redis.service.js';
import { PipelineEventsService } from '../../vacancies/services/pipeline-events.service.js';
import { outOfFundsFlagSchema } from '../schemas/out-of-funds-flag.schema.js';

/**
 * Queues that cannot work without each paid API: they wait while its flag is set. Discovery is the only user of the
 * web search and refuses at its first query, so no queue waits for it
 *
 * @type {Readonly<Record<OutOfFundsProviderEnum, readonly QueueNameEnum[]>>}
 */
const DEPENDENT_QUEUES: Readonly<Record<OutOfFundsProviderEnum, readonly QueueNameEnum[]>> = {
  [OutOfFundsProviderEnum.ANTHROPIC]: [QueueNameEnum.SEARCH, QueueNameEnum.EMAIL, QueueNameEnum.EXTRACT],
  [OutOfFundsProviderEnum.BRAVE]: []
};

/**
 * Flags of the paid APIs out of funds, one per provider in a Redis hash. The first refusal sets the flag, tells the
 * owner once and pauses the queues that need the API; the owner clears it from the Telegram notice after topping up
 */
@Injectable()
export class OutOfFundsService {
  /**
   * Logger
   *
   * @var {Logger}
   */
  private readonly logger = new Logger(OutOfFundsService.name);

  /**
   * Queues by name, to pause and resume
   *
   * @var {ReadonlyMap<QueueNameEnum, Queue>}
   */
  private readonly queues: ReadonlyMap<QueueNameEnum, Queue>;

  /**
   * @param {PipelineEventsService} pipelineEventsService
   * @param {RedisService} redisService
   * @param {Queue} searchQueue
   * @param {Queue} emailQueue
   * @param {Queue} extractQueue
   */
  constructor(
    private readonly pipelineEventsService: PipelineEventsService,
    private readonly redisService: RedisService,
    @InjectQueue('search') searchQueue: Queue,
    @InjectQueue('email') emailQueue: Queue,
    @InjectQueue('extract') extractQueue: Queue
  ) {
    this.queues = new Map([
      [QueueNameEnum.SEARCH, searchQueue],
      [QueueNameEnum.EMAIL, emailQueue],
      [QueueNameEnum.EXTRACT, extractQueue]
    ]);
  }

  /**
   * The flag of one API, when it is set
   *
   * @param {OutOfFundsProviderEnum} provider
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<IOutOfFundsEntry | undefined>}
   */
  async findOne(provider: OutOfFundsProviderEnum): Promise<IOutOfFundsEntry | undefined> {
    return (await this.findAll()).find(entry => entry.provider === provider);
  }

  /**
   * Every API out of funds; a value Redis holds in another shape is left out
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<IOutOfFundsEntry[]>}
   */
  async findAll(): Promise<IOutOfFundsEntry[]> {
    const fields = await this.redisService.hashGetAll(OUT_OF_FUNDS_REDIS_KEY);

    return Object.values(OutOfFundsProviderEnum).flatMap(provider => {
      const flag = outOfFundsFlagSchema.safeParse(parseJSON(fields[provider]));

      return flag.success ? [{ provider, reason: flag.data.reason, since: flag.data.since }] : [];
    });
  }

  /**
   * Set the flag of an API that refused for money; only the call that sets it pauses the queues and tells the owner
   *
   * @param {OutOfFundsProviderEnum} provider
   * @param {OutOfFundsReasonEnum} reason
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<boolean>} True when this call set the flag
   */
  async block(provider: OutOfFundsProviderEnum, reason: OutOfFundsReasonEnum): Promise<boolean> {
    const since = new Date().toISOString();
    const set = await this.redisService.hashSetIfAbsent(OUT_OF_FUNDS_REDIS_KEY, provider, JSON.stringify({ reason, since }));

    if (!set) {
      return false;
    }

    await Promise.all(this.dependentQueues(provider).map(async queue => queue.pause()));
    await this.pipelineEventsService.outOfFunds({ provider, reason, since });
    this.logger.warn({ message: 'Paid API out of funds, its queues paused', provider, reason });

    return true;
  }

  /**
   * Clear the flag of an API after the owner topped it up and resume the queues that need it — unless another API
   * they need is still out of funds
   *
   * @param {OutOfFundsProviderEnum} provider
   *
   * @throws {Error} If Redis does not answer
   *
   * @returns {Promise<boolean>} True when the flag was set
   */
  async release(provider: OutOfFundsProviderEnum): Promise<boolean> {
    const cleared = await this.redisService.hashDelete(OUT_OF_FUNDS_REDIS_KEY, provider);
    const stillBlocked = new Set((await this.findAll()).flatMap(entry => DEPENDENT_QUEUES[entry.provider]));
    const resumed = this.dependentQueues(provider).filter(queue => !stillBlocked.has(queue.name as QueueNameEnum));

    await Promise.all(resumed.map(async queue => queue.resume()));

    if (cleared) {
      this.logger.log({ message: 'Paid API topped up, its queues resumed', provider });
    }

    return cleared;
  }

  /**
   * Queues that wait while the API is out of funds
   *
   * @param {OutOfFundsProviderEnum} provider
   *
   * @returns {Queue[]}
   */
  private dependentQueues(provider: OutOfFundsProviderEnum): Queue[] {
    return DEPENDENT_QUEUES[provider].flatMap(name => this.queues.get(name) ?? []);
  }
}

/**
 * Value of a flag as JSON; text that is not JSON gives undefined, which the schema refuses
 *
 * @param {string | undefined} value
 *
 * @returns {unknown}
 */
function parseJSON(value: string | undefined): unknown {
  if (value === undefined) {
    return undefined;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}
