import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

/**
 * Starts, stops and shows the API and the web UI on the owner's Mac as two launchd services. They start only by
 * command, never at login: the plist files live outside ~/Library/LaunchAgents and are loaded by `start`, unloaded
 * by `stop`. A running service does not depend on a terminal and launchd brings it back after a crash. `stop` returns
 * once each process has ended and its port is free, the web UI first: it holds the event stream of the API.
 * The containers serve the mini-production and development alike, so `start` and `stop` also give the collector the
 * environment its metrics carry.
 *
 * Usage: node --env-file-if-exists=.env scripts/launchd.mjs start | stop | status
 */

/**
 * Root of the repository
 *
 * @type {string}
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Folder of the generated plist files — not ~/Library/LaunchAgents, which macOS loads at login
 *
 * @type {string}
 */
const PLIST_DIRECTORY = join(homedir(), 'Library', 'Application Support', 'job-search-agent');

/**
 * Folder of the stdout and stderr files of the services
 *
 * @type {string}
 */
const LOG_DIRECTORY = join(homedir(), 'Library', 'Logs', 'job-search-agent');

/**
 * launchd domain of the logged-in user
 *
 * @type {string}
 */
const DOMAIN = `gui/${process.getuid?.() ?? 0}`;

/**
 * Milliseconds launchd waits before it starts a crashed service again — 30 seconds; the plist takes whole seconds
 *
 * @type {number}
 */
const THROTTLE_INTERVAL_MS = 30_000;

/**
 * Milliseconds launchd waits for a stopping service before it kills it — 30 seconds: more than the API waits for its
 * running jobs (`SHUTDOWN_JOB_WAIT_MS`, 10 seconds by default) and closes its connections; the plist takes whole
 * seconds
 *
 * @type {number}
 */
const EXIT_TIMEOUT_MS = 30_000;

/**
 * Milliseconds the script waits for a service to end before it gives up — 45 seconds, more than launchd waits before
 * the kill
 *
 * @type {number}
 */
const STOP_TIMEOUT_MS = EXIT_TIMEOUT_MS + 15_000;

/**
 * Milliseconds between two checks whether a stopping service has ended — half a second
 *
 * @type {number}
 */
const STOP_POLL_MS = 500;

/**
 * Milliseconds in a second
 *
 * @type {number}
 */
const MS_PER_SECOND = 1000;

/**
 * Milliseconds to wait for an answer when checking whether a port is taken — 1 second
 *
 * @type {number}
 */
const PORT_CHECK_TIMEOUT_MS = 1000;

/**
 * Directories of the system commands a service may call, after the one of its Node.js
 *
 * @type {string[]}
 */
const SYSTEM_PATH = ['/usr/bin', '/bin', '/usr/sbin', '/sbin'];

/**
 * launchctl by its absolute path — never looked up in PATH
 *
 * @type {string}
 */
const LAUNCHCTL = '/bin/launchctl';

/**
 * Settings of the mini-production, given to both services over `.env`: `--env-file` never replaces a variable the
 * process already has, so `.env` stays the one of development and keeps everything else — ports, keys, the API address.
 * The log lines of the services carry the environment `production`, those of development `local`; the resource
 * attributes are one variable, so the namespace is repeated here
 *
 * @type {Readonly<Record<string, string>>}
 */
const PRODUCTION_ENV = Object.freeze({
  NODE_ENV: 'production',
  APP_HOST: '127.0.0.1',
  WEB_HOST: '127.0.0.1',
  WEB_ALLOWED_DEV_ORIGINS: '',
  OTEL_RESOURCE_ATTRIBUTES: 'service.namespace=job-agent,deployment.environment.name=production'
});

/**
 * Service of docker-compose.yml that measures the containers
 *
 * @type {string}
 */
const COLLECTOR = 'otel-collector';

/**
 * The docker command of Docker Desktop by its absolute path — never looked up in PATH: in the home folder when it is
 * installed for the user, in the system one otherwise
 *
 * @type {string}
 */
const DOCKER = [join(homedir(), '.docker', 'bin', 'docker'), '/usr/local/bin/docker'].find(existsSync) ?? '/usr/local/bin/docker';

/**
 * Milliseconds a command of Docker may take — one minute
 *
 * @type {number}
 */
const DOCKER_TIMEOUT_MS = 60_000;

/**
 * Builds run before the services start: the API with its packages, then the web UI
 *
 * @type {string[][]}
 */
const BUILDS = [['build'], ['web:build']];

/**
 * The services: launchd label, working directory, Node.js arguments and the address it listens on
 *
 * @type {{ name: string, label: string, cwd: string, args: string[], host: string, port: string }[]}
 */
const SERVICES = [
  {
    name: 'api',
    label: 'local.job-search-agent.api',
    cwd: join(ROOT, 'apps', 'api'),
    args: [`--env-file-if-exists=${join(ROOT, '.env')}`, '--enable-source-maps', join(ROOT, 'apps', 'api', 'dist', 'main.js')],
    host: PRODUCTION_ENV.APP_HOST,
    port: process.env.APP_PORT ?? '3000'
  },
  {
    name: 'web',
    label: 'local.job-search-agent.web',
    cwd: join(ROOT, 'apps', 'web'),
    args: [`--env-file-if-exists=${join(ROOT, '.env')}`, join(ROOT, 'apps', 'web', 'scripts', 'next.mjs'), 'start'],
    host: PRODUCTION_ENV.WEB_HOST,
    port: process.env.WEB_PORT ?? '3001'
  }
];

/**
 * Commands of the script
 *
 * @type {Record<string, () => Promise<void>>}
 */
const COMMANDS = { start, stop, status };

/**
 * Whole seconds of a duration in milliseconds, for launchd and for the owner to read
 *
 * @param {number} ms
 *
 * @returns {number}
 */
function toSeconds(ms) {
  return Math.round(ms / MS_PER_SECOND);
}

/**
 * Path of the stdout and stderr file of a service
 *
 * @param {{ name: string }} service
 *
 * @returns {string}
 */
function logPath(service) {
  return join(LOG_DIRECTORY, `${service.name}.log`);
}

/**
 * Path of the plist file of a service
 *
 * @param {{ label: string }} service
 *
 * @returns {string}
 */
function plistPath(service) {
  return join(PLIST_DIRECTORY, `${service.label}.plist`);
}

/**
 * Run launchctl and return its exit code and output
 *
 * @param {string[]} args
 *
 * @returns {{ code: number, output: string }}
 */
function launchctl(args) {
  const result = spawnSync(LAUNCHCTL, args, { encoding: 'utf8' });

  return { code: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

/**
 * Run docker compose in the project and return its exit code and output
 *
 * @param {string[]} args
 * @param {Record<string, string>} [env] Variables over those of this process
 *
 * @returns {{ code: number, output: string }}
 */
function compose(args, env = {}) {
  const result = spawnSync(DOCKER, ['compose', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: DOCKER_TIMEOUT_MS
  });

  return { code: result.status ?? 1, output: result.error?.message ?? `${result.stdout}${result.stderr}` };
}

/**
 * Give the metrics of the containers an environment: compose recreates the running collector when it has another one.
 * A collector that does not run is left alone, and a failure is only a warning — the services do not depend on it
 *
 * @param {'production' | 'local'} environment
 *
 * @returns {void}
 */
function labelContainers(environment) {
  const running = compose(['ps', '--quiet', '--status', 'running', COLLECTOR]);

  if (running.code === 0 && running.output.trim() === '') {
    console.warn(`${COLLECTOR}: not running — the containers are not measured`);

    return;
  }

  const result =
    running.code === 0 ? compose(['up', '--detach', '--no-deps', COLLECTOR], { DEPLOYMENT_ENVIRONMENT: environment }) : running;

  if (result.code !== 0) {
    console.warn(`${COLLECTOR}: environment ${environment} not set — ${result.output.trim()}`);

    return;
  }

  console.log(`${COLLECTOR}: the metrics of the containers carry the environment ${environment}`);
}

/**
 * Whether launchd has the service loaded
 *
 * @param {{ label: string }} service
 *
 * @returns {boolean}
 */
function isLoaded(service) {
  return launchctl(['print', `${DOMAIN}/${service.label}`]).code === 0;
}

/**
 * The start of the line of `launchctl print` that names the process of a service
 *
 * @type {string}
 */
const PID_FIELD = 'pid = ';

/**
 * PID of the running process of a service, if launchd has one
 *
 * @param {{ label: string }} service
 *
 * @returns {number | undefined}
 */
function pidOf(service) {
  const { code, output } = launchctl(['print', `${DOMAIN}/${service.label}`]);
  const line = code === 0 ? output.split('\n').find(text => text.trim().startsWith(PID_FIELD)) : undefined;
  const pid = line?.trim().slice(PID_FIELD.length);

  return pid && /^\d+$/.test(pid) ? +pid : undefined;
}

/**
 * Whether a process is still alive
 *
 * @param {number | undefined} pid
 *
 * @returns {boolean}
 */
function isAlive(pid) {
  if (pid === undefined) {
    return false;
  }

  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/**
 * Whether a service is being stopped: `stop` removes its plist before it unloads it, so a loaded service without
 * one is on its way out
 *
 * @param {{ label: string }} service
 *
 * @returns {boolean}
 */
function isStopping(service) {
  return isLoaded(service) && !existsSync(plistPath(service));
}

/**
 * Wait until a stopping service is unloaded, its process has ended and its port is free, at most
 * `STOP_TIMEOUT_MS`
 *
 * @param {{ name: string, label: string, host: string, port: string }} service
 * @param {number | undefined} pid Process of the service before the stop
 *
 * @returns {Promise<number | undefined>} Milliseconds the stop took, undefined if it did not end in time
 */
async function waitForStop(service, pid) {
  const started = Date.now();

  console.log(`${service.name}: stopping, please wait…`);

  while (Date.now() - started < STOP_TIMEOUT_MS) {
    if (!isLoaded(service) && !isAlive(pid) && !(await isPortTaken(service))) {
      return Date.now() - started;
    }

    await sleep(STOP_POLL_MS);
  }

  return undefined;
}

/**
 * Whether something already listens on the address of a service — a dev server left running, for one
 *
 * @param {{ host: string, port: string }} service
 *
 * @returns {Promise<boolean>}
 */
function isPortTaken(service) {
  const host = service.host === '0.0.0.0' ? '127.0.0.1' : service.host;

  return new Promise(done => {
    const socket = connect({ host, port: +service.port });

    /**
     * Close the socket and give the answer
     *
     * @param {boolean} taken
     *
     * @returns {void}
     */
    function finish(taken) {
      socket.destroy();
      done(taken);
    }

    socket.setTimeout(PORT_CHECK_TIMEOUT_MS, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

/**
 * Escape a value for the XML of a plist
 *
 * @param {string} value
 *
 * @returns {string}
 */
function escapeXML(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * The plist of a service: Node.js of this run by its absolute path, as launchd knows no nvm; the settings of the
 * mini-production; started on load, brought back after a crash
 *
 * @param {{ label: string, cwd: string, args: string[], name: string }} service
 *
 * @returns {string}
 */
function plist(service) {
  const string = value => `<string>${escapeXML(value)}</string>`;
  const environment = { ...PRODUCTION_ENV, PATH: [dirname(process.execPath), ...SYSTEM_PATH].join(':') };

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key>${string(service.label)}`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    ...[process.execPath, ...service.args].map(arg => `    ${string(arg)}`),
    '  </array>',
    `  <key>WorkingDirectory</key>${string(service.cwd)}`,
    '  <key>EnvironmentVariables</key>',
    '  <dict>',
    ...Object.entries(environment).map(([key, value]) => `    <key>${key}</key>${string(value)}`),
    '  </dict>',
    '  <key>RunAtLoad</key><true/>',
    '  <key>KeepAlive</key><true/>',
    `  <key>ThrottleInterval</key><integer>${toSeconds(THROTTLE_INTERVAL_MS)}</integer>`,
    `  <key>ExitTimeOut</key><integer>${toSeconds(EXIT_TIMEOUT_MS)}</integer>`,
    `  <key>StandardOutPath</key>${string(logPath(service))}`,
    `  <key>StandardErrorPath</key>${string(logPath(service))}`,
    '</dict>',
    '</plist>',
    ''
  ].join('\n');
}

/**
 * Build the project with the pnpm that runs this script, by its absolute path; exit when the script was not run
 * through pnpm or a build fails
 *
 * @returns {void}
 */
function build() {
  const pnpm = process.env.npm_execpath;

  if (!pnpm) {
    console.error('Run it through pnpm (pnpm mac:start) — nothing built, nothing started');
    process.exit(1);
  }

  for (const script of BUILDS) {
    const result = spawnSync(pnpm, script, { cwd: ROOT, stdio: 'inherit' });

    if (result.status !== 0) {
      console.error(`pnpm ${script.join(' ')} failed — nothing started`);
      process.exit(result.status ?? 1);
    }
  }
}

/**
 * Keep the last log of a service as `<name>.log.1` and start a new one
 *
 * @param {{ name: string }} service
 *
 * @returns {void}
 */
function rotateLog(service) {
  const path = logPath(service);

  if (existsSync(path)) {
    renameSync(path, `${path}.1`);
  }
}

/**
 * Build the project, then load the services that are not running yet; a service still stopping is waited for first. The
 * metrics of the containers become those of `production`, also when everything runs already
 *
 * @returns {Promise<void>}
 */
async function start() {
  for (const service of SERVICES.filter(isStopping)) {
    if ((await waitForStop(service, pidOf(service))) === undefined) {
      console.error(`${service.name}: still stopping after ${toSeconds(STOP_TIMEOUT_MS)} s — nothing started`);
      process.exit(1);
    }
  }

  const pending = SERVICES.filter(service => !isLoaded(service));

  for (const service of SERVICES.filter(service => !pending.includes(service))) {
    console.log(`${service.name}: already running — pnpm mac:stop first to start it anew`);
  }

  if (pending.length === 0) {
    labelContainers('production');

    return;
  }

  const taken = [];

  for (const service of pending) {
    if (await isPortTaken(service)) {
      taken.push(service);
    }
  }

  if (taken.length > 0) {
    for (const service of taken) {
      console.error(`${service.name}: ${service.host}:${service.port} is taken — stop the process on it (a dev server?)`);
    }

    process.exit(1);
  }

  build();
  mkdirSync(PLIST_DIRECTORY, { recursive: true });
  mkdirSync(LOG_DIRECTORY, { recursive: true });

  for (const service of pending) {
    rotateLog(service);
    writeFileSync(plistPath(service), plist(service));

    const result = launchctl(['bootstrap', DOMAIN, plistPath(service)]);

    if (result.code !== 0) {
      console.error(`${service.name}: launchctl bootstrap failed — ${result.output.trim()}`);
      process.exitCode = 1;

      continue;
    }

    console.log(`${service.name}: started, log ${logPath(service)}`);
  }

  if (!process.exitCode) {
    labelContainers('production');
  }
}

/**
 * Unload the running services, the web UI first, and wait for each to end: launchd stops them and no longer brings
 * them back. Once all have ended, the metrics of the containers become those of `local`
 *
 * @returns {Promise<void>}
 */
async function stop() {
  for (const service of [...SERVICES].reverse()) {
    if (!isLoaded(service)) {
      console.log(`${service.name}: not running`);

      continue;
    }

    const pid = pidOf(service);

    rmSync(plistPath(service), { force: true });

    const result = launchctl(['bootout', `${DOMAIN}/${service.label}`]);

    if (result.code !== 0 && isLoaded(service)) {
      writeFileSync(plistPath(service), plist(service));
      console.error(`${service.name}: launchctl bootout failed — ${result.output.trim()}`);
      process.exitCode = 1;

      continue;
    }

    const tookMs = await waitForStop(service, pid);

    if (tookMs === undefined) {
      console.error(`${service.name}: still running after ${toSeconds(STOP_TIMEOUT_MS)} s — see pnpm mac:status`);
      process.exitCode = 1;

      continue;
    }

    console.log(`${service.name}: stopped in ${toSeconds(tookMs)} s`);
  }

  if (!process.exitCode) {
    labelContainers('local');
  }
}

/**
 * Show each service: running or not, its PID, the code of its last exit and its log
 *
 * @returns {Promise<void>}
 */
async function status() {
  for (const service of SERVICES) {
    const { code, output } = launchctl(['print', `${DOMAIN}/${service.label}`]);

    if (code !== 0) {
      console.log(`${service.name}: not running`);

      continue;
    }

    const field = name => output.match(new RegExp(`^\\s*${name} = (.+)$`, 'm'))?.[1] ?? '—';

    console.log(
      `${service.name}: ${field('state')}, pid ${field('pid')}, last exit ${field('last exit code')}, ` +
        `${service.host}:${service.port}, log ${logPath(service)}`
    );
  }
}

const command = COMMANDS[process.argv[2] ?? ''];

if (process.platform !== 'darwin') {
  console.error('The services run only on macOS (launchd)');
  process.exit(1);
}

if (!command) {
  console.error(`Usage: scripts/launchd.mjs ${Object.keys(COMMANDS).join(' | ')}`);
  process.exit(1);
}

await command();
