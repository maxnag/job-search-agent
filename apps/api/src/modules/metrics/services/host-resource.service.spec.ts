import { statfs } from 'node:fs/promises';

import { mem } from 'systeminformation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createConfigMock } from '../../../../test/config-service.mock.js';
import { HostResourceService } from './host-resource.service.js';

vi.mock('node:fs/promises', () => ({ statfs: vi.fn() }));
vi.mock('systeminformation', () => ({ mem: vi.fn() }));

describe('HostResourceService (unit)', () => {
  beforeEach(() => {
    vi.mocked(mem).mockResolvedValue({ total: 64, free: 1, available: 20 } as Awaited<ReturnType<typeof mem>>);
    vi.mocked(statfs).mockResolvedValue({ blocks: 100, bavail: 60, bfree: 70, bsize: 10 } as Awaited<ReturnType<typeof statfs>>);
  });

  it('counts the memory an application can get as available, not only the free one', async () => {
    await expect(new HostResourceService(createConfigMock({})).readMemory()).resolves.toEqual({ available: 20, used: 44 });
  });

  it('measures the disk in bytes', async () => {
    await expect(new HostResourceService(createConfigMock({})).readDisk()).resolves.toEqual({ available: 600, used: 400 });
  });

  it.each([
    ['the folder of the databases', '/volumes/data', '/volumes/data'],
    ['the working folder for a relative one', './.data', process.cwd()],
    ['the working folder when none is set', undefined, process.cwd()]
  ])('reads the disk of %s', async (_case, dataDirectory, expected) => {
    await new HostResourceService(createConfigMock({ DOCKER_DATA_DIRECTORY: dataDirectory })).readDisk();

    expect(statfs).toHaveBeenLastCalledWith(expected);
  });
});
