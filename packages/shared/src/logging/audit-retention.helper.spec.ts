import { describe, expect, it, vi } from 'vitest';

import { AUDIT_RETENTION_DEFAULTS, purgeAudit } from './audit-retention.helper.js';
import type { IAuditStore } from './interfaces/audit-store.interface.js';

const NOW = new Date('2026-06-30T00:00:00.000Z');

/**
 * A store that reports the given counts
 *
 * @returns {IAuditStore}
 */
function storeMock(): IAuditStore {
  return {
    insert: vi.fn(),
    clearClientIPBefore: vi.fn().mockResolvedValue(4),
    deleteBefore: vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(5)
  };
}

describe('purgeAudit', () => {
  it('clears old addresses, deletes events of their own days, then every other event of the default days', async () => {
    const store = storeMock();
    const result = await purgeAudit(store, { ...AUDIT_RETENTION_DEFAULTS, eventDays: { 'order.paid': 30 } }, NOW);

    expect(store.clearClientIPBefore).toHaveBeenCalledWith(new Date('2026-04-01T00:00:00.000Z'));
    expect(store.deleteBefore).toHaveBeenNthCalledWith(1, new Date('2026-05-31T00:00:00.000Z'), ['order.paid'], false);
    expect(store.deleteBefore).toHaveBeenNthCalledWith(2, new Date('2025-06-30T00:00:00.000Z'), ['order.paid'], true);
    expect(result).toEqual({ clientIPCleared: 4, deleted: 7 });
  });
});
