import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { storagePath } from './storage-path.helper.js';

const ROOT = resolve('/srv/job-agent/storage');

describe('storagePath', () => {
  it.each([
    ['profiles/1/resumes/a.pdf', resolve(ROOT, 'profiles/1/resumes/a.pdf')],
    ['profiles/1/../2/resumes/a.pdf', resolve(ROOT, 'profiles/2/resumes/a.pdf')],
    ['', ROOT]
  ])('finds "%s" inside the storage', (relativePath, path) => {
    expect(storagePath(ROOT, relativePath)).toBe(path);
  });

  it.each(['../secrets.txt', 'profiles/../../secrets.txt', '/etc/passwd'])('refuses "%s", which leaves the storage', relativePath => {
    expect(storagePath(ROOT, relativePath)).toBeUndefined();
  });
});
