import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Copies the static files of the extension next to its compiled code and completes the manifest: the version of the
 * package, the address of the web UI as `homepage_url` — the panel reads it from there —, and that address as the only
 * one the extension may reach
 */
const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'dist');

/**
 * Read a JSON file of the package
 *
 * @param {string} file Path relative to the package
 *
 * @returns {Record<string, unknown>}
 */
function readJSON(file) {
  return JSON.parse(readFileSync(resolve(root, file), 'utf8'));
}

const webURL = `http://127.0.0.1:${process.env.WEB_PORT || '3001'}`;
const manifest = {
  ...readJSON('static/manifest.json'),
  version: readJSON('package.json').version,
  homepage_url: webURL,
  host_permissions: [`${webURL}/*`],
  content_security_policy: {
    extension_pages: `default-src 'none'; script-src 'self'; style-src 'self'; connect-src ${webURL}; base-uri 'none'; form-action 'none'`
  }
};

cpSync(resolve(root, 'static'), outDir, { recursive: true });
writeFileSync(resolve(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
process.stdout.write(`extension: built in ${outDir}, the web UI at ${webURL}\n`);
