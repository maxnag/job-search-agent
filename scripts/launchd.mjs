import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Starts, stops and shows the API and the web UI on the owner's Mac as two launchd services. They start only by
 * command, never at login: the plist files live outside ~/Library/LaunchAgents and are loaded by `start`, unloaded
 * by `stop`. A running service does not depend on a terminal and launchd brings it back after a crash.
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
 * Seconds launchd waits before it starts a crashed service again
 *
 * @type {number}
 */
const THROTTLE_INTERVAL_SECONDS = 30;

/**
 * Milliseconds to wait for an answer when checking whether a port is taken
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
 * process already has, so `.env` stays the one of development and keeps everything else — ports, keys, the API address
 *
 * @type {Readonly<Record<string, string>>}
 */
const PRODUCTION_ENV = Object.freeze({
  NODE_ENV: 'production',
  APP_HOST: '127.0.0.1',
  WEB_HOST: '127.0.0.1',
  WEB_ALLOWED_DEV_ORIGINS: ''
});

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
    `  <key>ThrottleInterval</key><integer>${THROTTLE_INTERVAL_SECONDS}</integer>`,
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
 * Build the project, then load the services that are not running yet
 *
 * @returns {Promise<void>}
 */
async function start() {
  const pending = SERVICES.filter(service => !isLoaded(service));

  for (const service of SERVICES.filter(service => !pending.includes(service))) {
    console.log(`${service.name}: already running — pnpm mac:stop first to start it anew`);
  }

  if (pending.length === 0) {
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
}

/**
 * Unload the running services: launchd stops them and no longer brings them back
 *
 * @returns {Promise<void>}
 */
async function stop() {
  for (const service of SERVICES) {
    if (!isLoaded(service)) {
      console.log(`${service.name}: not running`);

      continue;
    }

    const result = launchctl(['bootout', `${DOMAIN}/${service.label}`]);

    if (result.code !== 0) {
      console.error(`${service.name}: launchctl bootout failed — ${result.output.trim()}`);
      process.exitCode = 1;

      continue;
    }

    console.log(`${service.name}: stopped`);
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
