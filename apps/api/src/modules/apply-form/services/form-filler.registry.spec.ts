import { describe, expect, it } from 'vitest';

import { ATSKindEnum } from '@job-agent/shared';

import type { IFormFiller } from '../interfaces/form-filler.interface.js';
import { FormFillerRegistry } from './form-filler.registry.js';

/**
 * A filler of one board that fills nothing
 *
 * @param {ATSKindEnum} kind
 *
 * @returns {IFormFiller}
 */
function filler(kind: ATSKindEnum): IFormFiller {
  return { kind, fill: () => Promise.resolve({ filled: [], missing: [] }) };
}

describe('FormFillerRegistry', () => {
  const lever = filler(ATSKindEnum.LEVER);
  const subjectUnderTest = new FormFillerRegistry([filler(ATSKindEnum.GREENHOUSE), lever]);

  it('should be defined', () => {
    expect(subjectUnderTest).toBeDefined();
  });

  it('finds the filler of a board', () => {
    expect(subjectUnderTest.findOne(ATSKindEnum.LEVER)).toBe(lever);
  });

  it('refuses a board no filler serves, naming the ones it has', () => {
    expect(() => new FormFillerRegistry([filler(ATSKindEnum.GREENHOUSE)]).findOne(ATSKindEnum.COMEET)).toThrow(
      'FORM_FILLER_UNSUPPORTED: "comeet" — supported: greenhouse'
    );
  });

  it('refuses two fillers of one board', () => {
    expect(() => new FormFillerRegistry([filler(ATSKindEnum.LEVER), filler(ATSKindEnum.LEVER)])).toThrow(/^FORM_FILLER_DUPLICATE: lever/);
  });
});
