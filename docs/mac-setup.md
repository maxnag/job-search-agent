# The owner's Mac: the mini-production

The project runs only on the owner's Mac (ADR-024): the API and the web UI on the host, Postgres, Redis, Loki,
Prometheus, the OpenTelemetry collector and Grafana in Docker. This page is the order of things to set up once, and how to start, stop and update the
mini-production. Why it looks like this: ADR-025 in [decisions.md](decisions.md).

## Once

### Power

The queues are long jobs; a Mac asleep in the middle of one loses the lock of BullMQ and the job fails as stalled.

- On the power adapter the Mac never sleeps: `sudo pmset -c sleep 0` (System Settings → Battery → Options →
  *Prevent automatic sleeping on power adapter when the display is off*); check with `pmset -g custom`
- A closed lid without an external display still puts it to sleep — a job then stalls at most once and is retried

### Docker, Ollama, browsers

- Docker Desktop is running before the mini-production starts: `docker compose up -d` once, then the containers come
  back by themselves (`restart: unless-stopped`)
- Ollama with its models (`ollama pull qwen3.8:27b-mlx`) when `LLM_PROVIDER=ollama`
- `npx playwright install chromium` once
- Filling in ATS forms (ADR-028): `APPLY_BROWSER_ENABLED=true` and `APPLY_BROWSER_CHANNEL=chrome` in `.env` — the
  window opens on the screen of the Mac with its own profile in `APPLY_BROWSER_PROFILE_DIR`

### Tailscale

The web UI is opened from the owner's phone and tablet through Tailscale; nothing of the project listens on a network
interface.

1. Install Tailscale from its site (the standalone app, it brings the `tailscale` command) and sign in
2. In the admin console of the tailnet: *DNS* → MagicDNS and HTTPS Certificates on
3. Give the Mac a neutral machine name (*Machines* → the Mac → *Edit machine name*), never a person's name: the name
   and the tailnet go into the public log of certificates (Certificate Transparency) with the first HTTPS request
4. Publish the web UI to the tailnet — the setting survives a reboot:

   ```bash
   tailscale serve --bg http://127.0.0.1:<WEB_PORT>
   tailscale serve status        # https://<machine>.<tailnet>.ts.net (tailnet only) → the web UI
   ```

5. Put the name of the Mac into `.env` — without `https://` and the port — and start the web UI again. It answers 403 to
   a name it does not know, the one of the tailnet too:

   ```bash
   WEB_ALLOWED_HOSTS=<machine>.<tailnet>.ts.net
   ```

6. Install Tailscale on the phone and sign in with the same account; `tailscale status` on the Mac lists it

- **Never `tailscale funnel`** — it opens the address to the internet
- After renaming the Mac, set the serve again: `tailscale serve reset`, then steps 4 and 5
- Devices of other people in the tailnet need an ACL that gives port 443 of the Mac to the owner's devices only
- Until the web UI runs, the address answers 502

### Browser extension

A side panel of Chrome that analyses the pasted text of a vacancy page (ADR-044).

1. `pnpm extension:build` — it prints the folder and the address of the web UI
2. `chrome://extensions` → *Developer mode* on → *Load unpacked* → `apps/extension/dist`
3. Open the panel by the icon or `Cmd+Shift+Y` (`chrome://extensions/shortcuts` changes the keys); on the page of a
   vacancy press `Cmd+A`, `Cmd+C`, then `Cmd+V` in the panel

After an update, or a change of `WEB_PORT`, build it again and press *Reload* on its card in `chrome://extensions`. The
language of the panel is the one of Chrome: Ukrainian or English.

## Start, stop, status

The API and the web UI run as two launchd services, started only by a command — never at login:

```bash
pnpm mac:start     # build, then start the services that are not running; refuses when a port is taken (a dev server)
pnpm mac:stop      # stop the web UI, then the API, each waited for until it has ended; launchd no longer brings them back
pnpm mac:status    # running or not, PID, the last exit code, the address and the log of each
```

- A running service does not depend on a terminal; launchd starts it again 30 s after a crash — the API waiting for
  Postgres and Redis keeps restarting until they are up
- `mac:stop` prints `stopping, please wait…` and returns only when the process has ended and its port is free, so
  `pnpm mac:stop && pnpm mac:start` brings both up. The web UI goes first: it holds the event stream of the API. A
  stopping API waits for its running jobs at most `SHUTDOWN_JOB_WAIT_MS` (10 s), then leaves them to the next start;
  launchd kills a service still running 30 s after the stop. `mac:start` run while a service is still stopping waits
  for it
- The plist files are written on every start to `~/Library/Application Support/job-search-agent/`, not to
  `~/Library/LaunchAgents`, which macOS loads at login. They run the Node.js of the shell that ran `mac:start` by its
  absolute path, so a new Node.js version is picked up by the next start
- The containers serve the mini-production and development alike, so both commands also give `otel-collector` the
  environment of the metrics of Docker: `mac:start` — `production`, `mac:stop` — `local`. Only that container is
  recreated, and only when the environment changes; without Docker there is a warning, the services do not depend on it.
  A `docker compose up -d` by hand while the services run gives `local` back: run `pnpm mac:start` again, it does not
  touch the running services
- Logs: `~/Library/Logs/job-search-agent/{api,web}.log`; each start keeps the previous one as `*.log.1`. The lines
  of the API and the web are in Grafana too, their metrics in its folder *Metrics* once
  `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` is set in `.env`. The page *System* of the web UI tells at a glance whether
  everything runs

### `.env` stays the one of development

The services get the settings of the mini-production from the script, over `.env` — `--env-file` never replaces a
variable the process already has:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `APP_HOST`, `WEB_HOST` | `127.0.0.1` |
| `WEB_ALLOWED_DEV_ORIGINS` | empty |
| `OTEL_RESOURCE_ATTRIBUTES` | `service.namespace=job-agent,deployment.environment.name=production` |

Everything else — the ports, the keys, `WEB_API_URL`, `WEB_ALLOWED_HOSTS` — comes from `.env`. The log lines and the metrics of the services
carry `deployment_environment_name="production"` in Loki and Prometheus, those of `pnpm api:dev` and `pnpm web:dev`, and
the lines of the commands, `local` from `.env`; the dashboards choose the environment.

## Update

```bash
pnpm mac:stop
git pull           # a git hook runs pnpm install when the manifests changed
pnpm db:migrate
pnpm mac:start     # builds anew
```

## Redis: after a crash and from a snapshot

Redis keeps the queues in `DOCKER_DATA_DIRECTORY/redis`: the append-only file in `appendonlydir/` and the last snapshot,
`dump.rdb` (ADR-039).

- **After a restart or a crash** — nothing to do: Redis reads the append-only file and cuts off a torn end by itself
- **Redis does not start, its log names a bad append-only file** — copy the `redis` folder aside, then cut off
  the broken end:

  ```bash
  docker compose run --rm redis redis-check-aof --fix /data/appendonlydir/appendonly.aof.manifest
  ```

- **`appendonlydir/` is gone or Redis came up empty** — stop the API and Redis at once, before a new snapshot
  overwrites the old one, and restore. With the append-only file on, Redis never reads `dump.rdb` by itself:

  ```bash
  pnpm mac:stop && docker compose stop redis
  # copy the redis folder aside; in the original leave only the right dump.rdb, without appendonlydir/
  docker compose run -d --name redis-restore redis redis-server /usr/local/etc/redis/redis.conf --appendonly no
  docker exec redis-restore redis-cli DBSIZE                       # the keys are back
  docker exec redis-restore redis-cli CONFIG SET appendonly yes    # writes a new appendonlydir/
  docker exec redis-restore redis-cli INFO persistence             # wait for aof_rewrite_in_progress:0
  docker stop redis-restore && docker rm redis-restore
  docker compose up -d redis && pnpm mac:start                     # the API creates the schedules again
  ```

## Check

- `pnpm mac:status` shows both services running on `127.0.0.1`
- `https://<machine>.<tailnet>.ts.net` opens the vacancies on the phone, a card button is stored
- From another device of the tailnet, `http://<tailnet IP of the Mac>:<APP_PORT>` and `:<WEB_PORT>` do not answer
