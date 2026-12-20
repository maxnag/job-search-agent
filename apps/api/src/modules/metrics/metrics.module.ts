import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';

import { HostResourceMetrics } from './services/host-resource.metrics.js';
import { HostResourceService } from './services/host-resource.service.js';
import { JobMetrics } from './services/job.metrics.js';
import { MetricsService } from './services/metrics.service.js';
import { PipelineMetrics } from './services/pipeline.metrics.js';
import { QueueStateService } from './services/queue-state.service.js';
import { QueueMetrics } from './services/queue.metrics.js';

/**
 * Metrics of the API process, the machine, the queues with their jobs and the pipeline, sent to Prometheus, and the
 * readers of the machine and the queues the page "System" shares with them. Only the API imports it: a command or an MCP
 * server lives too briefly — its counters would start from zero under the same labels every time
 */
@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [MetricsService, HostResourceService, QueueStateService, HostResourceMetrics, QueueMetrics, JobMetrics, PipelineMetrics],
  exports: [PipelineMetrics, HostResourceService, QueueStateService]
})
export class MetricsModule {}
