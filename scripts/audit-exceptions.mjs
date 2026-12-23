import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

/**
 * Checks that every advisory `pnpm-workspace.yaml` tells `pnpm audit` to ignore is still found in the production
 * dependencies. `pnpm audit` says nothing about an exception that is no longer needed, so CI fails here until it is
 * removed.
 *
 * Usage: node scripts/audit-exceptions.mjs
 */

/**
 * Limit of one pnpm call in milliseconds
 *
 * @type {number}
 */
const PNPM_TIMEOUT_MS = 60_000;

/**
 * The pnpm of the PATH by its full address
 *
 * @type {string | undefined}
 */
const PNPM = (process.env.PATH ?? '')
  .split(delimiter)
  .map(directory => join(directory, 'pnpm'))
  .find(path => existsSync(path));

/**
 * Run pnpm and read its JSON answer
 *
 * @param {string[]} args
 * @param {string} cwd
 *
 * @throws {Error} If pnpm is not found, does not start, does not end in time or answers no JSON
 *
 * @returns {Record<string, unknown>}
 */
function pnpmJSON(args, cwd) {
  if (!PNPM) {
    throw new Error('pnpm is not found in the PATH');
  }

  const { stdout, stderr, error } = spawnSync(PNPM, args, { cwd, encoding: 'utf8', timeout: PNPM_TIMEOUT_MS });

  if (error) {
    throw error;
  }

  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(`pnpm ${args.join(' ')} answered no JSON: ${stderr || stdout}`);
  }
}

/**
 * Advisories of the production dependencies with no exception applied: the audit reads the lock file from a folder
 * without `pnpm-workspace.yaml`
 *
 * @throws {Error} If the registry gives no list of advisories
 *
 * @returns {Set<string>}
 */
function foundAdvisories() {
  const directory = mkdtempSync(join(tmpdir(), 'audit-exceptions-'));

  try {
    copyFileSync('package.json', join(directory, 'package.json'));
    copyFileSync('pnpm-lock.yaml', join(directory, 'pnpm-lock.yaml'));

    const { advisories, error } = pnpmJSON(['audit', '--prod', '--json'], directory);

    if (!advisories) {
      throw new Error(`pnpm audit gave no advisories: ${JSON.stringify(error)}`);
    }

    return new Set(Object.values(advisories).map(advisory => advisory.github_advisory_id));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const exceptions = pnpmJSON(['config', 'list', '--json'], process.cwd()).audit?.ignore ?? [];
const found = exceptions.length > 0 ? foundAdvisories() : new Set();
const stale = exceptions.filter(id => !found.has(id));

for (const id of stale) {
  console.error(`${id} is no longer found in the production dependencies: remove it from audit.ignore in pnpm-workspace.yaml`);
}

if (stale.length > 0) {
  process.exitCode = 1;
} else {
  console.log(`Audit exceptions still needed: ${exceptions.length}`);
}
