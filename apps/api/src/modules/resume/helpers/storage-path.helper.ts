import { relative, resolve } from 'node:path';

/**
 * The absolute path of a stored file, if it stays inside the storage folder — a path read from the database is never
 * trusted to
 *
 * @param {string} storageDir
 * @param {string} relativePath
 *
 * @returns {string | undefined}
 */
export function storagePath(storageDir: string, relativePath: string): string | undefined {
  const root = resolve(storageDir);
  const path = resolve(root, relativePath);
  const outside = relative(root, path);

  return outside.startsWith('..') ? undefined : path;
}
