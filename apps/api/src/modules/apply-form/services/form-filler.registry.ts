import type { ATSKindEnum } from '@job-agent/shared';

import type { IFormFiller } from '../interfaces/form-filler.interface.js';

/**
 * Picks the form filler of an applicant tracking system by its kind
 */
export class FormFillerRegistry {
  /**
   * Filler of every registered system
   *
   * @var {ReadonlyMap<ATSKindEnum, IFormFiller>}
   */
  private readonly fillers: ReadonlyMap<ATSKindEnum, IFormFiller>;

  /**
   * @param {readonly IFormFiller[]} fillers
   *
   * @throws {Error} `FORM_FILLER_DUPLICATE` if two fillers claim one system
   */
  constructor(fillers: readonly IFormFiller[]) {
    const byKind = new Map<ATSKindEnum, IFormFiller>();

    for (const filler of fillers) {
      const owner = byKind.get(filler.kind);

      if (owner) {
        throw new Error(`FORM_FILLER_DUPLICATE: ${filler.kind} is served by both ${owner.constructor.name} and ${filler.constructor.name}`);
      }

      byKind.set(filler.kind, filler);
    }

    this.fillers = byKind;
  }

  /**
   * Filler of a system
   *
   * @param {ATSKindEnum} kind
   *
   * @throws {Error} `FORM_FILLER_UNSUPPORTED` if no filler serves the system
   *
   * @returns {IFormFiller}
   */
  findOne(kind: ATSKindEnum): IFormFiller {
    const filler = this.fillers.get(kind);

    if (!filler) {
      throw new Error(`FORM_FILLER_UNSUPPORTED: "${kind}" — supported: ${[...this.fillers.keys()].join(', ')}`);
    }

    return filler;
  }
}
