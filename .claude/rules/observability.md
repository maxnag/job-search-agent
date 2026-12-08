# Logging & Error Handling — what this project adds

## Levels here

- `error`: Ollama down, a recipe broken and the agent could not repair it
- `warn`: a site timeout, an LLM answer repaired by validation
- `log`: a search run finished (N links), an e-mail classified, a card sent
- `debug`: each browser step, each extracted field, queue ticks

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
- [ ] A new field of a line that people search by becomes a filter or a column of the dashboard
      (`docker/grafana/dashboards/job-agent-logs.json`); a field that is not a label is a text filter, never a
      `label_values` list
- [ ] Loki labels are only the resource attributes (`service_name`, `service_namespace`, environment). A vacancy id,
      a mail `providerId`, a request id or a site are **fields**, never labels — a label per value explodes the index
- [ ] A consumer extends `QueueWorkerHost` and implements `handle(job)`: every line inside a job, in any class,
      carries `queue`, `job_name` and `job_id` — never write them by hand; an event of the worker
      (`@OnWorkerEvent`) logs inside `inJobContext(job, …)`
- [ ] A job is queued with `requestContext.jobData(data)`, never bare data: the job goes on with the `request_id` of
      the chain; the data interface of a job extends `IJobTraceData`
- [ ] A new start of a chain outside HTTP and the queues (a bot handler, an MCP tool, a command) runs inside
      `requestContext.run(…)` — one `request_id` per press, call or run
- [ ] The text of an error is said once: it is the message of the line, `err` keeps the type, the code and the stack
      frames
- [ ] A request line carries `context=HTTP`, method, url, status and duration only — never headers or bodies;
      `/health`, the event stream and everything under `BULL_BOARD_PATH` are not logged
- [ ] Secret-shaped keys are redacted by `LOG_REDACT_PATHS` (`@job-agent/shared`) — a new secret field goes there

## Personal data

- [ ] A mail is identified by its `providerId`, a vacancy by its id
- [ ] On a browser failure, save the screenshot and page snapshot to the local error folder (gitignored), and log only its path

## Job errors

- [ ] Every job error is either retried (transient: timeout, 429, Ollama busy) or failed with a clear reason
      (permanent: schema mismatch after repair, recipe broken) — never silently dropped
- [ ] A job throws through `toJobError(error, jobErrorOptions(configService))`, never `UnrecoverableError` directly — a
      permanent code goes into `PERMANENT_CODES`; in production an error whose message starts with its code keeps one
      line in Bull Board, any other error its stack
- [ ] Codes in use: `RECIPE_BROKEN`, `EXTRACTION_SCHEMA_INVALID`, `LLM_OUTPUT_TRUNCATED`, `LLM_OUTPUT_SCHEMA_INVALID`
