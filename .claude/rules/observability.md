---
paths:
  - "apps/**"
  - "packages/**"
  - "docker/**"
  - "docker-compose.yml"
  - "scripts/**"
---

# Logging & Error Handling — what this project adds

## Levels here

- `error`: a job failed after its last attempt, a schedule not set up (`… not scheduled`), an MCP tool failed,
  Telegram polling stopped, the browser of the apply forms did not start, an uploaded resume not imported
- `warn`: a job will be retried, a site refused the crawler or `robots.txt` disallowed a path, a page not read, a
  source stopped, Redis or IMAP lost its connection, an LLM answer named links the page does not have, Telegram is
  not configured
- `log`: one event per operation — a source scanned, a card sent, job mail read, an application opened, a source
  added, a schedule set up, a job completed
- `debug`: a step inside an operation — a card not due, each link and field of a reading

## Where the lines go

- [ ] The web server logs through `serverLogger(<context>)` (`apps/web/src/server/logger.ts`): every line carries
      `context` and the `request_id` of its request; the web code never writes to `console`, a client component
      excepted
- [ ] The API, the MCP servers and the commands log through `nestjs-pino`; code keeps `new Logger(ClassName.name)`
      from `@nestjs/common` — the class name becomes the field `context`
- [ ] `service_name` is the process: `api`, `mcp-<server>`, `cli`, `web` (`LogServiceNameEnum`, ADR-034) — never a
      class; a new process gets its name there
- [ ] An MCP server writes to stderr (stdout is the protocol); a command writes readable lines of its own level to
      stderr (stdout is its result), and Loki gets `LOG_LEVEL`
- [ ] Development: one readable line per event (`pino-pretty`); elsewhere JSON on stdout. With
      `OTEL_EXPORTER_OTLP_ENDPOINT` set, lines also go to Loki over OTLP — view them in Grafana (`GRAFANA_PORT`)
- [ ] The logger code of `@job-agent/shared` (`logging/`), of `modules/logging`, of `QueueWorkerHost` and
      `logJobFailure`, and of `apps/web/src/server` follows the shared `logging-setup` templates (ADR-037): a change to
      how a line is built goes there first, then is copied here
- [ ] The code names the process only (`service.name`); the project and the environment come from
      `OTEL_RESOURCE_ATTRIBUTES`, and `OTEL_NODE_RESOURCE_DETECTORS=env` keeps the host and the process off every line
- [ ] The dashboards in `docker/grafana/dashboards/` (`logs-overview`, `logs-http`, `logs-jobs`) are copies of the
      shared templates and are never edited; a panel only this project needs goes into a dashboard of its own,
      `job-agent-logs.json`, next to them. A field that is not a label is a text filter, never a `label_values` list
- [ ] Loki labels are only the resource attributes (`service_name`, `service_namespace`, `deployment_environment_name`).
      A vacancy id, a mail `provider_id`, a request id or a site are **fields**, never labels — a label per value
      explodes the index

## Fields of a line

- [ ] Every field of a line is snake_case at the top of the object: `this.logger.warn({ message, vacancy_id: vacancyId })`,
      never `vacancyId`. A summary spread into a line (`...summary`) has snake_case keys, or its camelCase ones are
      renamed in the line
- [ ] The text of an error is said once: it is the message of the line. The error is passed as `err`, and the logger
      puts `exception_type`, `exception_stacktrace` (the frames only) and `error_code` at the top of the line
- [ ] A request line carries `context=HTTP`, `http_request_method`, `http_route` (the route template, `unmatched` for
      a path no route answers), `http_response_status_code` and `duration_ms` only — never the path, headers or
      bodies; `/health`, the event stream and everything under `BULL_BOARD_PATH` are not logged
- [ ] Secret-shaped keys are redacted by `LOG_REDACT_PATHS`, built from `LOG_SECRET_FIELDS` (`@job-agent/shared`, a
      copy of the template) — a new secret field goes into the template first

## Chains and jobs

- [ ] A consumer extends `QueueWorkerHost` and implements `handle(job)`: every line inside a job, in any class,
      carries `queue`, `job_name`, `job_id` and `job_attempt` — never write them by hand
- [ ] A job that succeeds ends with one `info` line, `Job completed` with `duration_ms`, written by `QueueWorkerHost`
      under the class of the consumer; a consumer writes no line of its own on `completed`
- [ ] A failed attempt is logged by `onFailed` → `inJobContext(job, () => logJobFailure(…))`: `warn` while retries
      remain, `error` with the error as `err` once the job is given up
- [ ] A job is queued with `requestContext.jobData(data)`, never bare data: the job goes on with the `request_id` of
      the chain; the data interface of a job extends `IJobTraceData`
- [ ] A new start of a chain outside HTTP and the queues (a bot handler, an MCP tool, a command) runs inside
      `requestContext.run(…)` — one `request_id` per press, call or run
- [ ] A stopping process sends its last lines first: `LogFlushService` of `LoggingModule` ends the transport on
      shutdown

## Metrics (ADR-040)

- [ ] Only a long-lived process sends metrics: the API and the web, through `startMetrics` of `@job-agent/metrics`. A
      command or an MCP server sends none — its counters would start from zero under the same labels on every run
- [ ] An instrument of the API is created from `MetricsService.meter` in `apps/api/src/modules/metrics`; its name is
      `job_agent.<object>.<what>`, or the OpenTelemetry name where there is one. A duration is in seconds, the unit of
      Prometheus, turned from milliseconds where it is recorded
- [ ] A service of the pipeline counts through `PipelineMetrics`, an `@Optional()` dependency: only the API has it
- [ ] What runs in Docker is measured by the collector (`docker/otel-collector`), never by the API; its receivers of
      Postgres and Docker name their own start as the start of the counters, so `transform/no-start` drops it
- [ ] The collector sends the same names as the API does for the Mac (`system_memory_usage_bytes`): a query about the Mac
      names `service_name="api"`, one about the Docker machine `service_name="docker"`,
      one about a store `postgresql` or `redis`
- [ ] `metrics-docker.json` and the provisioning of the metrics are copies of the shared `metrics-setup` templates and are
      never edited; so are `metrics-postgresql.json`, `metrics-redis.json` and the configs of
      the collector and of Prometheus
- [ ] A label has a handful of values known in advance: a queue, a job name, an outcome, a state — never a vacancy id, a
      request id, a site or an address; those are fields of a log line
- [ ] A counter by outcome starts with `add(0)` for every outcome; a value that could not be read is observed as `NaN` —
      the SDK would otherwise send the last one again and again
- [ ] A dashboard of metrics lives in `docker/grafana/dashboards-metrics/`, has the tag `metrics` and names its data
      source variable `metrics_datasource` — the menus between the logs and the metrics pass the variables on by name

## Personal data

- [ ] A mail is identified by its `provider_id`, a vacancy, a source or an application by its id — never an e-mail
      address, a name or the text of a mail
- [ ] The browser agent, when it comes: on a failure it saves the screenshot and the page snapshot to the local error
      folder (gitignored) and logs only its path

## Job errors

- [ ] Every job error is either retried (transient: a timeout, `429`, a crawl error marked retryable) or failed with
      a clear reason (permanent) — never silently dropped
- [ ] A job throws through `toJobError(error, jobErrorOptions(configService))`, never `UnrecoverableError` directly.
      An error is permanent when its message starts with a code of `PERMANENT_CODES`
      (`modules/queues/helpers/job-error.helper.ts`) — a new permanent code goes there — or when it is a `CrawlError`
      that is not retryable; in production an error whose message starts with its code keeps one line in Bull Board,
      any other error its stack
